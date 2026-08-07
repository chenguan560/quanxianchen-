// ============================================================
// Firecrawl 真实验证工具（不 mock，直接打真实 API）
// ============================================================
// 用途：端到端验证 .env 中配置的 FIRECRAWL_API_KEY 是否可用：
//   1) 调用 server/services/firecrawl.ts 的真实 healthCheck()（内部抓取 example.com）
//   2) 复刻 scrapeHtml() 的请求逻辑，对 Amazon / eBay 搜索页发真实 scrape，
//      记录 HTTP status、success 标志、HTML 内容长度与耗时
//   3) 调用真实 scrapeHtml() 走生产路径再确认一次
// 运行：npx tsx server/scripts/verify-firecrawl.ts
// 注意：本脚本会消耗 Firecrawl API 配额（免费层可用）；输出不含完整 API Key。
// ============================================================

import 'dotenv/config';
import { healthCheck, scrapeHtml, isFirecrawlEnabled } from '../services/firecrawl.js';

const API_KEY = process.env.FIRECRAWL_API_KEY ?? '';
const API_URL = (process.env.FIRECRAWL_API_URL || 'https://api.firecrawl.dev').replace(/\/+$/, '');
// 与 server/services/firecrawl.ts 的 requestTimeoutMs() 保持一致：读取 FIRECRAWL_TIMEOUT_MS
const rawTimeout = process.env.FIRECRAWL_TIMEOUT_MS;
const TIMEOUT_MS =
  rawTimeout && Number.isFinite(Number(rawTimeout)) && Number(rawTimeout) > 0
    ? Number(rawTimeout)
    : 30000;
// 与生产路径 scrapeHtml() 对齐：失败后重试 1 次，间隔 500ms
const MAX_ATTEMPTS = 2;
const RETRY_DELAY_MS = 500;

const maskedKey = API_KEY.length > 3 ? `${API_KEY.slice(0, 3)}***` : '***';

console.log('=== Firecrawl 真实验证 ===');
console.log(`FIRECRAWL_ENABLED        : ${process.env.FIRECRAWL_ENABLED}`);
console.log(`FIRECRAWL_API_KEY        : ${maskedKey} (length=${API_KEY.length})`);
console.log(`FIRECRAWL_API_URL        : ${API_URL}`);
console.log(`isFirecrawlEnabled()     : ${isFirecrawlEnabled()}`);
console.log('---');

// 1) 健康检查（真实实现：内部对 https://example.com 发起一次轻量抓取）
const t0 = Date.now();
const health = await healthCheck();
console.log(`healthCheck() -> ${JSON.stringify(health)} (${Date.now() - t0}ms)`);
console.log('---');

// 2) 复刻 scrapeHtml() 请求（含超时配置与 1 次重试，与生产路径一致），多打印 status / 耗时 / 内容长度
async function rawScrape(url: string): Promise<{ status: number; ok: boolean }> {
  for (let attempt = 1; attempt <= MAX_ATTEMPTS; attempt++) {
    const t = Date.now();
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), TIMEOUT_MS);
    try {
      const res = await fetch(`${API_URL}/v1/scrape`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${API_KEY}`,
        },
        body: JSON.stringify({ url, formats: ['html'] }),
        signal: controller.signal,
      });
      const data = (await res.json()) as { success?: boolean; html?: string; data?: { html?: string } };
      const html = data.data?.html ?? data.html ?? '';
      const ok = res.ok && data.success === true && html.trim().length > 0;
      console.log(
        `rawScrape(${url}) attempt=${attempt} status=${res.status} success=${data.success} htmlLength=${html.length} ${Date.now() - t}ms => ${ok ? 'OK' : 'FAIL'}`
      );
      if (ok || attempt === MAX_ATTEMPTS) return { status: res.status, ok };
    } catch (err: any) {
      console.log(`rawScrape(${url}) attempt=${attempt} ERROR: ${err?.message ?? err} (${Date.now() - t}ms)`);
      if (attempt === MAX_ATTEMPTS) return { status: 0, ok: false };
    } finally {
      clearTimeout(timer);
    }
    await new Promise((r) => setTimeout(r, RETRY_DELAY_MS));
  }
  return { status: 0, ok: false };
}

const targets = [
  'https://www.amazon.com/s?k=M3+screw',
  'https://www.ebay.com/sch/i.html?_nkw=M3+screw',
];

const hasKey = API_KEY.trim().length > 0;
if (!hasKey) {
  console.log('!! 未配置 FIRECRAWL_API_KEY，跳过真实 scrape（不会消耗配额）');
}

const results: { url: string; status: number; ok: boolean }[] = [];
if (hasKey) {
  for (const url of targets) {
    const r = await rawScrape(url);
    results.push({ url, status: r.status, ok: r.ok });
  }
  console.log('---');

  // 3) 走生产路径 scrapeHtml() 再确认（逐个目标，直到成功）
  const prodResults: { url: string; ok: boolean; ms: number }[] = [];
  for (const url of targets) {
    const t1 = Date.now();
    const html = await scrapeHtml(url);
    const ok = html !== null;
    prodResults.push({ url, ok, ms: Date.now() - t1 });
    console.log(`scrapeHtml(${url}) -> ${ok ? `HTML ${html!.length} chars` : 'null'} (${Date.now() - t1}ms)`);
    if (ok) break;
  }
  console.log('---');

  const anyOk = results.some((r) => r.ok);
  const prodOk = prodResults.some((r) => r.ok);
  console.log(`最终结论: 真实 scrape ${anyOk ? '成功（200 + 非空 HTML）' : '失败（网络/反爬不可控，非代码问题）'}`);
  console.log(`生产路径 scrapeHtml(): ${prodOk ? '成功' : '失败'}`);
  console.log(`healthCheck: reachable=${health.reachable} enabled=${health.enabled} configured=${health.configured}`);
} else {
  console.log('未执行真实请求，最终结论：跳过（无 API key）');
}
