// ============================================================
// Firecrawl 适配层测试
// 契约对象：server/services/firecrawl.ts
//   导出：isFirecrawlEnabled() / scrapeHtml(url) / healthCheck()
//   配置项：FIRECRAWL_ENABLED（默认 false）
//            FIRECRAWL_API_KEY（必填，缺失则视为未配置）
//            FIRECRAWL_API_URL（默认 https://api.firecrawl.dev）
//            FIRECRAWL_TIMEOUT_MS（默认 20000）
// 说明：本测试假设实现为「调用时读取 process.env」，
//       因此可通过 vi.stubEnv 逐用例注入配置、测完恢复。
// ============================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import {
  isFirecrawlEnabled,
  scrapeHtml,
  healthCheck,
} from './firecrawl.js';

const API_KEY = 'test-firecrawl-key';
const TEST_HTML = '<html><body><h1>M3 screw</h1></body></html>';

/** 注入「已配置」的完整环境（key + enabled + url + timeout） */
function stubConfigured(opts?: { url?: string; enabled?: string; timeoutMs?: string }) {
  vi.stubEnv('FIRECRAWL_API_KEY', API_KEY);
  vi.stubEnv('FIRECRAWL_ENABLED', opts?.enabled ?? 'true');
  vi.stubEnv('FIRECRAWL_API_URL', opts?.url ?? 'https://api.firecrawl.dev');
  vi.stubEnv('FIRECRAWL_TIMEOUT_MS', opts?.timeoutMs ?? '20000');
}

/** 让 fetch 返回指定 JSON payload 与状态码，返回 mock 函数供断言 */
function mockFetchOk(payload: unknown, status = 200) {
  const fn = vi.fn().mockResolvedValue(
    new Response(JSON.stringify(payload), {
      status,
      headers: { 'Content-Type': 'application/json' },
    }),
  );
  vi.stubGlobal('fetch', fn);
  return fn;
}

beforeEach(() => {
  // 兜底：每个用例都先把 fetch 换成 mock，杜绝真实网络请求
  vi.stubGlobal('fetch', vi.fn());
});

afterEach(() => {
  vi.unstubAllEnvs();
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

// ============================================================
// isFirecrawlEnabled
// ============================================================
describe('isFirecrawlEnabled', () => {
  it('无 FIRECRAWL_API_KEY 时返回 false（即使 FIRECRAWL_ENABLED=true）', () => {
    vi.stubEnv('FIRECRAWL_API_KEY', undefined);
    vi.stubEnv('FIRECRAWL_ENABLED', 'true');
    expect(isFirecrawlEnabled()).toBe(false);
  });

  it('有 key 但 FIRECRAWL_ENABLED 非 "true" 时返回 false', () => {
    for (const val of ['false', '1', 'TRUE', 'yes', undefined]) {
      vi.stubEnv('FIRECRAWL_API_KEY', API_KEY);
      vi.stubEnv('FIRECRAWL_ENABLED', val);
      expect(isFirecrawlEnabled(), `FIRECRAWL_ENABLED=${String(val)}`).toBe(false);
    }
  });

  it('有 key 且 FIRECRAWL_ENABLED="true" 时返回 true', () => {
    vi.stubEnv('FIRECRAWL_API_KEY', API_KEY);
    vi.stubEnv('FIRECRAWL_ENABLED', 'true');
    expect(isFirecrawlEnabled()).toBe(true);
  });
});

// ============================================================
// scrapeHtml
// ============================================================
describe('scrapeHtml 成功路径', () => {
  it('200 且 success:true 时返回 html 字符串', async () => {
    stubConfigured();
    const fetchFn = mockFetchOk({ success: true, html: TEST_HTML });

    const html = await scrapeHtml('https://example.com/part/m3-screw');

    expect(html).toBe(TEST_HTML);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    const [url, init] = fetchFn.mock.calls[0] as [string, RequestInit];
    expect(url).toContain('https://api.firecrawl.dev');
    expect(url).toContain('/v1/scrape');
    const body = JSON.parse(String(init.body));
    expect(body.formats).toContain('html');
  });

  it('兼容新版响应格式（success:true + data.html 包裹）', async () => {
    stubConfigured();
    mockFetchOk({ success: true, data: { html: TEST_HTML, metadata: {} } });

    const html = await scrapeHtml('https://example.com/part/m3-screw');

    expect(html).toBe(TEST_HTML);
  });

  it('尊重自定义 FIRECRAWL_API_URL', async () => {
    stubConfigured({ url: 'https://custom.firecrawl.example' });
    const fetchFn = mockFetchOk({ success: true, html: TEST_HTML });

    await scrapeHtml('https://example.com/part');

    const url = String(fetchFn.mock.calls[0][0]);
    expect(url).toContain('https://custom.firecrawl.example');
    expect(url).not.toContain('api.firecrawl.dev');
  });
});

describe('scrapeHtml 失败降级', () => {
  it('网络错误（fetch reject）→ 返回 null 且不抛出异常', async () => {
    stubConfigured();
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')));

    await expect(scrapeHtml('https://example.com/part')).resolves.toBeNull();
  });

  it('401（未授权）→ 返回 null', async () => {
    stubConfigured();
    mockFetchOk({ success: false, error: 'unauthorized' }, 401);

    await expect(scrapeHtml('https://example.com/part')).resolves.toBeNull();
  });

  it('429（限流）→ 返回 null', async () => {
    stubConfigured();
    mockFetchOk({ success: false, error: 'rate limited' }, 429);

    await expect(scrapeHtml('https://example.com/part')).resolves.toBeNull();
  });

  it('超时（超过 FIRECRAWL_TIMEOUT_MS）→ 返回 null', async () => {
    stubConfigured({ timeoutMs: '50' });
    vi.useFakeTimers();

    // fetch 永不完成，但响应 abort 信号（实现超时后调用 controller.abort()）
    const fetchFn = vi.fn().mockImplementation(
      (_url: string, init: RequestInit) =>
        new Promise((_resolve, reject) => {
          init.signal?.addEventListener('abort', () =>
            reject(new DOMException('The operation was aborted', 'AbortError')),
          );
        }),
    );
    vi.stubGlobal('fetch', fetchFn);

    const p = scrapeHtml('https://example.com/slow');
    // 推进时间越过「首次超时(50ms) + 重试延迟(500ms) + 二次超时(50ms)」后重试也结束
    await vi.advanceTimersByTimeAsync(1000);

    await expect(p).resolves.toBeNull();
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it('首次超时后自动重试 1 次，重试成功则返回 HTML', async () => {
    stubConfigured({ timeoutMs: '50' });
    vi.useFakeTimers();

    let call = 0;
    const fetchFn = vi.fn().mockImplementation(
      (_url: string, init: RequestInit) => {
        call++;
        if (call === 1) {
          // 第一次：永不完成，等待超时 abort
          return new Promise((_resolve, reject) => {
            init.signal?.addEventListener('abort', () =>
              reject(new DOMException('The operation was aborted', 'AbortError')),
            );
          });
        }
        // 第二次：立即成功（模拟 Firecrawl 命中已抓取缓存）
        return Promise.resolve(
          new Response(JSON.stringify({ success: true, html: TEST_HTML }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          }),
        );
      },
    );
    vi.stubGlobal('fetch', fetchFn);

    const p = scrapeHtml('https://example.com/slow');
    await vi.advanceTimersByTimeAsync(1000);

    await expect(p).resolves.toBe(TEST_HTML);
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it('空内容（200 但 html 为空字符串）→ 返回 null', async () => {
    stubConfigured();
    mockFetchOk({ success: true, html: '' });

    await expect(scrapeHtml('https://example.com/empty')).resolves.toBeNull();
  });
});

// ============================================================
// healthCheck
// ============================================================
describe('healthCheck', () => {
  it('未配置（无 key）→ 三项全 false 且不发起任何 fetch', async () => {
    vi.stubEnv('FIRECRAWL_API_KEY', undefined);
    vi.stubEnv('FIRECRAWL_ENABLED', undefined);
    const fetchFn = vi.fn();
    vi.stubGlobal('fetch', fetchFn);

    const result = await healthCheck();

    expect(result.enabled).toBe(false);
    expect(result.configured).toBe(false);
    expect(result.reachable).toBe(false);
    expect(fetchFn).not.toHaveBeenCalled();
  });

  it('配置后上游 200 → reachable: true', async () => {
    stubConfigured();
    mockFetchOk({ success: true, html: TEST_HTML });

    const result = await healthCheck();

    expect(result.enabled).toBe(true);
    expect(result.configured).toBe(true);
    expect(result.reachable).toBe(true);
  });
});

// ============================================================
// 集成级用例
// ============================================================
// 已迁移至 server/services/firecrawl.integration.test.ts：
//   amazon-scraper 与 parts-scraper 均已接入 scrapeHtml（import 已存在），
//   集成测试通过 vi.mock('./firecrawl.js') 注入假 HTML，
//   断言「firecrawl 优先、裸 fetch 降级、本地兜底」三级降级链。
