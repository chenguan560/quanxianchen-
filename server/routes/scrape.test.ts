// ============================================================
// /api/scrape 路由集成测试
// 策略：mock service 层（amazon-scraper / deploy-scraper / firecrawl / crawler tools），
//       使用真实 Express + HTTP server + fetch 走完整 HTTP 栈，
//       验证校验 → 降级链（live/fallback）→ 响应的完整链路。
// ============================================================

import { describe, it, expect, vi, beforeAll, afterAll, beforeEach } from "vitest";
import http from "http";
import express, { Router } from "express";
import { signToken } from "../utils/auth.js";
import scrapeRouter from "./scrape.js";
import {
  validateAmazonScraperInput,
  searchAmazonThreads,
  getCategories,
} from "../services/amazon-scraper.js";
import {
  searchManufacturingParts,
  searchFirmwareParts,
  searchDevOpsParts,
} from "../services/deploy-scraper.js";
import { healthCheck } from "../services/firecrawl.js";
import { MCP_HANDLERS } from "../services/crawler/tools.js";

vi.mock("../services/amazon-scraper.js", () => ({
  validateAmazonScraperInput: vi.fn(),
  searchAmazonThreads: vi.fn(),
  getCategories: vi.fn(),
}));

vi.mock("../services/deploy-scraper.js", () => ({
  searchManufacturingParts: vi.fn(),
  searchFirmwareParts: vi.fn(),
  searchDevOpsParts: vi.fn(),
}));

vi.mock("../services/firecrawl.js", () => ({
  healthCheck: vi.fn(),
}));

vi.mock("../services/crawler/tools.js", () => ({
  MCP_HANDLERS: {
    crawl: vi.fn(),
    list_spiders: vi.fn(),
  },
}));

const AUTH_HEADER = {
  Authorization: `Bearer ${signToken("test-user", "test@example.com")}`,
};

const amazonResult = {
  title: "M3 Screw 100pcs A2 Stainless",
  price: 9.99,
  currency: "USD",
  url: "https://example.com/m3-screw",
  inStock: true,
  category: "Fasteners",
};

const fallbackThreads = {
  success: true,
  query: "M3 screw",
  results: [amazonResult],
  source: "fallback",
};

let server: http.Server;
let baseUrl: string;

async function startServer(): Promise<void> {
  const app = express();
  app.use(express.json());
  app.use('/api/scrape', scrapeRouter);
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
  vi.mocked(validateAmazonScraperInput).mockReturnValue({
    valid: true,
    errors: [],
    data: { q: "M3 screw", limit: 20 },
  });
});

describe("GET /api/scrape/amazon-threads", () => {
  it("未登录时返回 401", async () => {
    const res = await fetch(`${baseUrl}/api/scrape/amazon-threads?q=M3%20screw`);
    expect(res.status).toBe(401);
    const body = await res.json();
    expect(body.success).toBe(false);
    expect(searchAmazonThreads).not.toHaveBeenCalled();
  });

  it("校验失败时返回 400 并携带错误详情", async () => {
    vi.mocked(validateAmazonScraperInput).mockReturnValue({
      valid: false,
      errors: ["q is required", "limit must be positive"],
      data: null,
    });

    const res = await fetch(`${baseUrl}/api/scrape/amazon-threads`, { headers: AUTH_HEADER });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.success).toBe(false);
    expect(body.error).toBe("q is required; limit must be positive");
    expect(body.details).toEqual(["q is required", "limit must be positive"]);
    expect(searchAmazonThreads).not.toHaveBeenCalled();
  });

  it("service 走本地兜底（fallback）时原样透传", async () => {
    vi.mocked(searchAmazonThreads).mockResolvedValue(fallbackThreads as any);

    const res = await fetch(`${baseUrl}/api/scrape/amazon-threads?q=M3%20screw`, {
      headers: AUTH_HEADER,
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body).toEqual(fallbackThreads);
    expect(vi.mocked(searchAmazonThreads)).toHaveBeenCalledWith({ q: "M3 screw", limit: 20 });
  });

  it("实时抓取（live）时 source 透传为 live", async () => {
    vi.mocked(searchAmazonThreads).mockResolvedValue({
      ...fallbackThreads,
      source: "live",
    } as any);

    const res = await fetch(`${baseUrl}/api/scrape/amazon-threads?q=M3%20screw`, {
      headers: AUTH_HEADER,
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.source).toBe("live");
  });

  it("service 抛错时返回 500", async () => {
    vi.mocked(searchAmazonThreads).mockRejectedValue(new Error("network timeout"));

    const res = await fetch(`${baseUrl}/api/scrape/amazon-threads?q=M3%20screw`, {
      headers: AUTH_HEADER,
    });
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.success).toBe(false);
    expect(body.error).toBe("network timeout");
  });
});


describe("GET /api/scrape/amazon-threads/categories", () => {
  it("未登录时返回 401", async () => {
    const res = await fetch(`${baseUrl}/api/scrape/amazon-threads/categories`);
    expect(res.status).toBe(401);
  });

  it("登录后获取分类列表", async () => {
    vi.mocked(getCategories).mockReturnValue(["M3 Screws", "M4 Screws"]);

    const res = await fetch(`${baseUrl}/api/scrape/amazon-threads/categories`, {
      headers: AUTH_HEADER,
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.categories).toEqual(["M3 Screws", "M4 Screws"]);
  });
});

describe("GET /api/scrape/deploy/*", () => {
  it("manufacturing 走本地兜底时 source 透传为 fallback", async () => {
    vi.mocked(searchManufacturingParts).mockResolvedValue({
      success: true,
      source: "fallback",
      results: [amazonResult],
      error: undefined,
    } as any);

    const res = await fetch(`${baseUrl}/api/scrape/deploy/manufacturing?q=pcba`, {
      headers: AUTH_HEADER,
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.success).toBe(true);
    expect(body.source).toBe("fallback");
    expect(body.results[0].title).toBe("M3 Screw 100pcs A2 Stainless");
    expect(vi.mocked(searchManufacturingParts)).toHaveBeenCalledWith("pcba");
  });

  it("firmware 实时抓取时 source 透传为 live", async () => {
    vi.mocked(searchFirmwareParts).mockResolvedValue({
      success: true,
      source: "live",
      results: [amazonResult],
      error: undefined,
    } as any);

    const res = await fetch(`${baseUrl}/api/scrape/deploy/firmware?q=esp32`, {
      headers: AUTH_HEADER,
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.source).toBe("live");
  });

  it("devops service 抛错时返回 500", async () => {
    vi.mocked(searchDevOpsParts).mockRejectedValue(new Error("spider crashed"));

    const res = await fetch(`${baseUrl}/api/scrape/deploy/devops?q=gateway`, {
      headers: AUTH_HEADER,
    });
    expect(res.status).toBe(500);
    const body = await res.json();
    expect(body.error).toBe("spider crashed");
  });

  it("缺少 q 时返回 400", async () => {
    const res = await fetch(`${baseUrl}/api/scrape/deploy/manufacturing`, {
      headers: AUTH_HEADER,
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.success).toBe(false);
  });
});


describe("POST /api/scrape/crawler/tools/:name", () => {
  it("调用已注册工具成功时返回 200 并透传结果", async () => {
    vi.mocked(MCP_HANDLERS.crawl).mockResolvedValue({
      ok: true,
      url: "https://example.com",
      title: "Example",
    } as any);

    const res = await fetch(`${baseUrl}/api/scrape/crawler/tools/crawl`, {
      method: "POST",
      headers: { ...AUTH_HEADER, "Content-Type": "application/json" },
      body: JSON.stringify({ url: "https://example.com" }),
    });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.ok).toBe(true);
    expect(body.title).toBe("Example");
    expect(vi.mocked(MCP_HANDLERS.crawl)).toHaveBeenCalledWith({ url: "https://example.com" });
  });

  it("工具返回 ok:false 时返回 400", async () => {
    vi.mocked(MCP_HANDLERS.crawl).mockResolvedValue({
      ok: false,
      error: "URL is required",
    } as any);

    const res = await fetch(`${baseUrl}/api/scrape/crawler/tools/crawl`, {
      method: "POST",
      headers: { ...AUTH_HEADER, "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(400);
    const body = await res.json();
    expect(body.ok).toBe(false);
    expect(body.error).toBe("URL is required");
  });

  it("未注册的工具返回 404 并列出可用工具", async () => {
    const res = await fetch(`${baseUrl}/api/scrape/crawler/tools/unknown_tool`, {
      method: "POST",
      headers: { ...AUTH_HEADER, "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(404);
    const body = await res.json();
    expect(body.success).toBe(false);
    expect(body.error).toContain("unknown_tool");
    expect(body.error).toContain("crawl");
  });

  it("未登录时返回 401", async () => {
    const res = await fetch(`${baseUrl}/api/scrape/crawler/tools/crawl`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({}),
    });
    expect(res.status).toBe(401);
  });
});

describe("GET /api/scrape/health", () => {
  it("返回 Firecrawl 健康检查结果", async () => {
    vi.mocked(healthCheck).mockResolvedValue({
      enabled: true,
      configured: true,
      reachable: false,
      detail: "api key invalid",
    } as any);

    const res = await fetch(`${baseUrl}/api/scrape/health`, { headers: AUTH_HEADER });
    expect(res.status).toBe(200);
    const body = await res.json();
    expect(body.enabled).toBe(true);
    expect(body.reachable).toBe(false);
  });
});

