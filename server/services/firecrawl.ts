// ============================================================
// Firecrawl 网页抓取适配层
// ============================================================
// 统一接口契约（与 server/services/firecrawl.test.ts 对齐）：
//   isFirecrawlEnabled(): boolean
//   scrapeHtml(url: string): Promise<string | null>
//   healthCheck(): Promise<{ enabled; configured; reachable; detail? }>
// 配置项（均在调用时读取，便于运行时变更与测试注入）：
//   FIRECRAWL_ENABLED    是否启用（仅当 === 'true' 视为启用，默认 false）
//   FIRECRAWL_API_KEY    API key（缺失时视为未配置，scrape 直接返回 null）
//   FIRECRAWL_API_URL    自定义 API 地址（默认 https://api.firecrawl.dev）
//   FIRECRAWL_TIMEOUT_MS 超时毫秒数（默认 30000；eBay 首次抓取偶发 >20s，超时后自动重试 1 次）
// 注意：本文件由「先写代码骨架」阶段按契约落盘的最小实现，
//       供测试先行验证；后续实现子代理如需调整，须保持上述契约不变。
// ============================================================

const DEFAULT_API_URL = 'https://api.firecrawl.dev';
const DEFAULT_TIMEOUT_MS = 30000;
const MAX_ATTEMPTS = 2;
const RETRY_DELAY_MS = 500;

function env(name: string): string | undefined {
  return process.env[name];
}

/** 是否启用 Firecrawl：必须有 API key 且 FIRECRAWL_ENABLED === 'true' */
export function isFirecrawlEnabled(): boolean {
  const key = env('FIRECRAWL_API_KEY');
  return Boolean(key && key.trim().length > 0) && env('FIRECRAWL_ENABLED') === 'true';
}

function apiBaseUrl(): string {
  return (env('FIRECRAWL_API_URL') || DEFAULT_API_URL).replace(/\/+$/, '');
}

function requestTimeoutMs(): number {
  const raw = env('FIRECRAWL_TIMEOUT_MS');
  const n = raw ? Number(raw) : NaN;
  return Number.isFinite(n) && n > 0 ? n : DEFAULT_TIMEOUT_MS;
}

/**
 * 单次抓取尝试。返回 null 表示本次失败（网络错误 / 超时 / 非 2xx / 上游 success=false / 空内容）。
 * 失败会记录上下文（URL、状态码、原因）到 stderr，便于排查 Firecrawl 配置/网络问题。
 */
async function scrapeAttempt(url: string): Promise<string | null> {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), requestTimeoutMs());
  try {
    const res = await fetch(`${apiBaseUrl()}/v1/scrape`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${env('FIRECRAWL_API_KEY') ?? ''}`,
      },
      body: JSON.stringify({ url, formats: ['html'] }),
      signal: controller.signal,
    });
    if (!res.ok) {
      console.error(`[firecrawl] scrape failed: ${url} → HTTP ${res.status} ${res.statusText}`);
      return null;
    }
    const data = (await res.json()) as {
      success?: boolean;
      html?: string; // 旧版：内容在顶层
      data?: { html?: string }; // 新版：内容包在 data 内
    };
    if (!data.success) {
      console.error(`[firecrawl] scrape failed: ${url} → 上游返回 success=false`);
      return null;
    }
    const html = data.data?.html ?? data.html ?? '';
    if (html.trim().length === 0) {
      console.error(`[firecrawl] scrape failed: ${url} → 返回内容为空`);
      return null;
    }
    return html;
  } catch (err) {
    const reason = err instanceof Error ? `${err.name}: ${err.message}` : String(err);
    console.error(`[firecrawl] scrape failed: ${url} → ${reason}`);
    return null;
  } finally {
    clearTimeout(timer);
  }
}

/**
 * 抓取指定 URL 的 HTML 内容。
 * 失败（网络错误 / 超时 / 非 2xx / 空内容）时自动重试 1 次——
 * Firecrawl 对已抓过的 URL 有结果缓存，重试通常快速成功，
 * 可显著缓解 eBay 等重 JS 页面首次抓取偶发超时的问题。
 * 返回 null 表示最终不可用，任何情况下都不抛出异常。
 */
export async function scrapeHtml(url: string): Promise<string | null> {
  if (!isFirecrawlEnabled()) return null;

  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const html = await scrapeAttempt(url);
    if (html !== null) return html;
    if (attempt < MAX_ATTEMPTS) {
      await new Promise(r => setTimeout(r, RETRY_DELAY_MS));
    }
  }
  return null;
}

export interface FirecrawlHealth {
  enabled: boolean;
  configured: boolean;
  reachable: boolean;
  detail?: string;
}

/**
 * 健康检查：
 * - 未配置（无 API key）：直接返回三项 false，不发起任何网络请求
 * - 已配置：发一次轻量抓取验证连通性，成功则 reachable: true
 */
export async function healthCheck(): Promise<FirecrawlHealth> {
  const key = env('FIRECRAWL_API_KEY');
  const configured = Boolean(key && key.trim().length > 0);
  const enabled = isFirecrawlEnabled();
  if (!configured) {
    return { enabled: false, configured: false, reachable: false };
  }
  try {
    const html = await scrapeHtml('https://example.com');
    return { enabled, configured, reachable: html !== null };
  } catch {
    return { enabled, configured, reachable: false };
  }
}
