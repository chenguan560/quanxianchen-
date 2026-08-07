// ============================================================
// 下载器：fetch + UA 轮换 + 重试（指数退避）+ 超时 + 响应大小限制
// 对应 Scrapy-mcp 的 downloader.py / middlewares.py
// ============================================================

import type { CrawledPage } from './types.js';

/** 浏览器 UA 池（轮换使用，降低被反爬拦截概率） */
export const USER_AGENTS: string[] = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36 Edg/125.0.0.0',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Safari/605.1.15',
  'Mozilla/5.0 (X11; Linux x86_64; rv:127.0) Gecko/20100101 Firefox/127.0',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64; rv:126.0) Gecko/20100101 Firefox/126.0',
];

/** 默认超时（毫秒） */
export const DEFAULT_TIMEOUT_MS = 15_000;
/** 单次请求最大响应体（5MB），防内存爆炸 */
export const MAX_RESPONSE_BYTES = 5 * 1024 * 1024;
/** 最大重试次数（不含首次） */
export const DEFAULT_MAX_RETRIES = 2;

export interface DownloadOptions {
  headers?: Record<string, string>;
  timeoutMs?: number;
  maxRetries?: number;
  signal?: AbortSignal;
}

/** 下载错误：带 HTTP 状态码（便于调用方区分 4xx/5xx/网络错误） */
export class DownloadError extends Error {
  readonly statusCode?: number;

  constructor(message: string, statusCode?: number) {
    super(message);
    this.name = 'DownloadError';
    this.statusCode = statusCode;
  }
}

/** 简单延迟 */
export function sleep(ms: number): Promise<void> {
  return new Promise(resolve => setTimeout(resolve, ms));
}

/** 从 content-type 头解析字符集（默认 utf-8；仅识别常见中文编码） */
function charsetFromContentType(contentType: string): string {
  const m = /charset\s*=\s*["']?([\w-]+)/i.exec(contentType);
  if (!m) return 'utf-8';
  const cs = m[1].toLowerCase();
  // 常见中文站点编码；TextDecoder 支持 gbk/gb2312/big5（Node 18+ 内置 full-icu）
  if (cs === 'gbk' || cs === 'gb2312' || cs === 'gb18030' || cs === 'big5') return cs;
  if (cs === 'utf-8' || cs === 'utf8' || cs === 'iso-8859-1' || cs === 'latin1') return 'utf-8';
  return 'utf-8';
}

/** 轮换 UA（按 URL hash 取模，同域请求尽量稳定；fragment 不影响资源，忽略） */
export function pickUserAgent(url: string): string {
  const base = url.split('#')[0];
  let h = 0;
  for (let i = 0; i < base.length; i++) h = (h * 31 + base.charCodeAt(i)) >>> 0;
  return USER_AGENTS[h % USER_AGENTS.length];
}

/**
 * 抓取单个页面。
 * @returns 解析后的页面对象；HTTP 错误抛 DownloadError（含状态码）
 */
export async function fetchPage(url: string, options: DownloadOptions = {}): Promise<CrawledPage> {
  const timeoutMs = options.timeoutMs ?? DEFAULT_TIMEOUT_MS;
  const maxRetries = options.maxRetries ?? DEFAULT_MAX_RETRIES;

  let lastErr: Error | undefined;
  for (let attempt = 0; attempt <= maxRetries; attempt++) {
    if (attempt > 0) {
      // 指数退避：1s, 2s ...
      await sleep(1000 * 2 ** (attempt - 1));
    }

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    // 外部 signal 与超时合并：任一触发即中止
    const onOuterAbort = () => controller.abort();
    options.signal?.addEventListener('abort', onOuterAbort);

    try {
      const res = await fetch(url, {
        redirect: 'follow',
        signal: controller.signal,
        headers: {
          'User-Agent': pickUserAgent(url),
          'Accept': 'text/html,application/xhtml+xml,application/json;q=0.9,*/*;q=0.8',
          'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
          'Cache-Control': 'no-cache',
          ...options.headers,
        },
      });

      if (!res.ok) {
        throw new DownloadError(`HTTP ${res.status} ${res.statusText}`, res.status);
      }

      const contentType = res.headers.get('content-type') || '';
      // 空 content-type 也视为 HTML（部分服务器不返回该头，与下方 body 读取条件保持一致）
      const isHtml = !contentType || /text\/html|application\/xhtml\+xml/i.test(contentType);

      let body = '';
      // 空 content-type 也按可读文本处理（部分服务器不返回该头）
      if (isHtml || /json|text\//i.test(contentType) || !contentType) {
        const reader = res.body?.getReader();
        if (reader) {
          const chunks: Uint8Array[] = [];
          let total = 0;
          for (;;) {
            const { done, value } = await reader.read();
            if (done) break;
            total += value?.byteLength ?? 0;
            if (total > MAX_RESPONSE_BYTES) {
              await reader.cancel();
              throw new Error(`响应超过 ${MAX_RESPONSE_BYTES / 1024 / 1024}MB 限制`);
            }
            if (value) chunks.push(value);
          }
          body = new TextDecoder(charsetFromContentType(contentType), { fatal: false }).decode(
            Buffer.concat(chunks.map(c => Buffer.from(c))),
          );
        } else {
          body = await res.text();
        }
      }

      return {
        url,
        finalUrl: res.url || url,
        status: res.status,
        html: body,
        isHtml,
      };
    } catch (err) {
      lastErr = err instanceof Error ? err : new Error(String(err));
      // 外部 signal 主动取消：保留原始 AbortError，避免误报为“请求超时”
      if (lastErr.name === 'AbortError' && options.signal?.aborted) {
        throw lastErr;
      }
      if (lastErr.name === 'AbortError') {
        lastErr = new Error(`请求超时（${timeoutMs}ms）: ${url}`);
      }
      const status = lastErr instanceof DownloadError ? lastErr.statusCode : undefined;
      if (status && status >= 400 && status < 500 && status !== 429) {
        // 4xx（非限流）重试无意义，直接抛
        throw lastErr;
      }
      if (options.signal?.aborted) throw lastErr;
      // 最后一次尝试仍失败才抛出
      if (attempt === maxRetries) throw lastErr;
    } finally {
      clearTimeout(timer);
      options.signal?.removeEventListener('abort', onOuterAbort);
    }
  }

  throw lastErr ?? new Error(`请求失败: ${url}`);
}
