// ============================================================
// /api/parts 路由集成测试
// 策略：mock service 层（parts-scraper / project-helpers / audit-logger），
//       使用真实 Express + HTTP server + fetch 走完整 HTTP 栈，
//       验证 live/fallback 降级链的 source 透传、审计与错误处理。
// ============================================================

import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from "vitest";
import http from "http";
import express, { Router } from "express";
import { signToken } from "../utils/auth.js";
import partsRouter from "./parts.js";
import { searchParts, enrichBomWithParts } from "../services/parts-scraper.js";
import { readProject, saveProject } from "../utils/project-helpers.js";
import { auditLog } from "../utils/audit-logger.js";
import type { PartSearchResponse, PartSource } from "../../shared/types.js";

vi.mock("../services/parts-scraper.js", () => ({
  searchParts: vi.fn(),
  enrichBomWithParts: vi.fn(),
}));

vi.mock("../utils/project-helpers.js", () => ({
  readProject: vi.fn(),
  saveProject: vi.fn(),
}));

vi.mock("../utils/audit-logger.js", () => ({
  auditLog: vi.fn(),
}));

const AUTH_HEADER = {
  Authorization: `Bearer ${signToken("test-user", "test@example.com")}`,
};

const m3Part: PartSource = {
  platform: "amazon",
  title: "M3 Screw 100pcs A2 Stainless",
  price: 9.99,
  currency: "USD",
  url: "https://example.com/m3-screw",
  inStock: true,
  category: "Fasteners",
};

const fallbackResponse: PartSearchResponse = {
  success: true,
  query: "M3",
  results: [m3Part],
  source: "fallback",
};

let server: http.Server;
let baseUrl: string;

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json());
  app.use('/api/parts', partsRouter);
  server = http.createServer(app);
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const addr = server.address();
  const port = typeof addr === "object" && addr !== null ? addr.port : 0;
  baseUrl = `http://127.0.0.1:${port}`;
}

beforeAll(startServer);
afterAll(() => new Promise<void>((resolve) => server.close(() => resolve())));
beforeEach(() => {
  vi.clearAllMocks();
});

describe("GET /api/parts/search", () => {
  it("未登录时返回 401 且不调用 service", async () => {
    const res = await fetch(`${baseUrl}/api/parts/search?q=M3`);
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.success).toBe(false);
    expect(searchParts).not.toHaveBeenCalled();
  });

  it("缺少 q 时返回 400", async () => {
    const res = await fetch(`${baseUrl}/api/parts/search`, { headers: AUTH_HEADER });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.success).toBe(false);
    expect(searchParts).not.toHaveBeenCalled();
  });

  it("service 走本地兜底（fallback）时，source 原样透传给客户端", async () => {
    vi.mocked(searchParts).mockResolvedValue(fallbackResponse);

    const res = await fetch(`${baseUrl}/api/parts/search?q=M3`, { headers: AUTH_HEADER });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.source).toBe("fallback");
    expect(body.results).toHaveLength(1);
    expect(body.results[0].title).toBe("M3 Screw 100pcs A2 Stainless");

    expect(searchParts).toHaveBeenCalledWith({ q: "M3", platform: "all", limit: 20 });
    expect(auditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: "PARTS_SEARCH", result: "SUCCESS" })
    );
  });

  it("实时抓取（live）时 source 透传为 live", async () => {
    vi.mocked(searchParts).mockResolvedValue({ ...fallbackResponse, source: "live" });

    const res = await fetch(`${baseUrl}/api/parts/search?q=M3`, { headers: AUTH_HEADER });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.source).toBe("live");
  });

  it("service 抛错时返回 500 与错误信息", async () => {
    vi.mocked(searchParts).mockRejectedValue(new Error("upstream down"));

    const res = await fetch(`${baseUrl}/api/parts/search?q=M3`, { headers: AUTH_HEADER });
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.success).toBe(false);
    expect(body.error).toBe("upstream down");
    expect(auditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: "PARTS_SEARCH", result: "FAILURE" })
    );
  });

  it("platform 参数与 limit 上限会传给 service", async () => {
    vi.mocked(searchParts).mockResolvedValue(fallbackResponse);

    const res = await fetch(
      `${baseUrl}/api/parts/search?q=M4&platform=lcsc&limit=999`,
      { headers: AUTH_HEADER }
    );
    expect(res.status).toBe(200);
    expect(searchParts).toHaveBeenCalledWith({ q: "M4", platform: "lcsc", limit: 50 });
  });
});

describe("GET /api/parts/search/:category", () => {
  it("按平台分类搜索时透传 fallback source 并记录审计", async () => {
    vi.mocked(searchParts).mockResolvedValue({ ...fallbackResponse, query: "M3 amazon" });

    const res = await fetch(`${baseUrl}/api/parts/search/amazon?q=M3`, { headers: AUTH_HEADER });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.source).toBe("fallback");
    expect(searchParts).toHaveBeenCalledWith({ q: "M3", platform: "amazon", limit: 20 });
    expect(auditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: "PARTS_SEARCH_BY_CATEGORY" })
    );
  });

  it("非平台分类名会作为搜索上下文前缀拼接", async () => {
    vi.mocked(searchParts).mockResolvedValue({ ...fallbackResponse, query: "mosfet M3" });

    const res = await fetch(`${baseUrl}/api/parts/search/mosfet?q=M3`, { headers: AUTH_HEADER });
    expect(res.status).toBe(200);
    expect(searchParts).toHaveBeenCalledWith({ q: "mosfet M3", platform: "all", limit: 20 });
  });
});

describe("POST /api/parts/:id/enrich", () => {
  it("BOM 匹配成功后将来源写回项目并保存", async () => {
    const project = {
      id: "p1",
      currentVersionIndex: 0,
      versions: [
        {
          bom: { items: [{ id: "i1", name: "M3 Screw", category: "Fastener" }] },
          part: { sources: [] },
        },
      ],
    };
    vi.mocked(readProject).mockReturnValue(project as any);
    vi.mocked(enrichBomWithParts).mockResolvedValue({ i1: [m3Part] } as any);

    const res = await fetch(`${baseUrl}/api/parts/p1/enrich`, {
      method: "POST",
      headers: { ...AUTH_HEADER, "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.enriched).toBe(1);
    expect(body.sources).toEqual([m3Part]);
    expect(project.versions[0].part.sources).toEqual([m3Part]);
    expect(saveProject).toHaveBeenCalledWith(project);
    expect(auditLog).toHaveBeenCalledWith(
      expect.objectContaining({ action: "PARTS_ENRICH", resourceId: "p1" })
    );
  });

  it("项目不存在时返回 404", async () => {
    vi.mocked(readProject).mockReturnValue(null as any);

    const res = await fetch(`${baseUrl}/api/parts/nope/enrich`, {
      method: "POST",
      headers: { ...AUTH_HEADER, "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(404);
  });
});

describe("GET /api/parts/images", () => {
  it("只返回带图片的结果并透传平台信息", async () => {
    const withImage: PartSource = { ...m3Part, imageUrl: "https://example.com/m3.jpg" };
    vi.mocked(searchParts).mockResolvedValue({
      ...fallbackResponse,
      results: [withImage, m3Part],
    });

    const res = await fetch(`${baseUrl}/api/parts/images?q=M3`, { headers: AUTH_HEADER });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.total).toBe(1);
    expect(body.images[0]).toEqual({
      title: withImage.title,
      imageUrl: withImage.imageUrl,
      platform: "amazon",
      price: 9.99,
      currency: "USD",
      url: "https://example.com/m3-screw",
    });
  });
});
