import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { fetchPage, pickUserAgent, sleep, USER_AGENTS, DEFAULT_TIMEOUT_MS, MAX_RESPONSE_BYTES } from './downloader.js';

const HTML = '<html><head><title>Test</title></head><body><h1>Hello</h1></body></html>';

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn());
  vi.useFakeTimers();
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
  vi.restoreAllMocks();
});

describe('pickUserAgent', () => {
  it('返回 USER_AGENTS 池内的值', () => {
    for (let i = 0; i < 20; i++) {
      const ua = pickUserAgent(`https://example.com/page/${i}`);
      expect(USER_AGENTS).toContain(ua);
    }
  });

  it('同一 URL 稳定返回同一 UA', () => {
    const url = 'https://example.com/products/123';
    expect(pickUserAgent(url)).toBe(pickUserAgent(url));
    expect(pickUserAgent(url)).toBe(pickUserAgent(`${url}#fragment`));
  });

  it('不同 URL 有机会轮换到不同 UA（池大于 1 时不必全部相同）', () => {
    const set = new Set(Array.from({ length: 50 }, (_, i) => pickUserAgent(`https://site${i}.com/p/${i}`)));
    // 池有 5 个 UA；50 个不同 URL 若全部相同则说明 hash 实现有严重问题
    expect(set.size).toBeGreaterThan(1);
  });
});

describe('fetchPage 成功路径', () => {
  it('HTML 页面返回 {url, status, html, isHtml:true}', async () => {
    const fetchFn = vi.fn().mockResolvedValue(new Response(HTML, { status: 200, headers: { 'content-type': 'text/html' } }));
    vi.stubGlobal('fetch', fetchFn);

    const p = fetchPage('https://example.com/');
    await vi.advanceTimersByTimeAsync(0);
    const page = await p;

    expect(page.url).toBe('https://example.com/');
    expect(page.status).toBe(200);
    expect(page.html).toContain('<h1>Hello</h1>');
    expect(page.isHtml).toBe(true);
    expect(fetchFn).toHaveBeenCalledTimes(1);
    // 请求头应带轮换后的 UA
    const [reqUrl, init] = fetchFn.mock.calls[0];
    expect(String(reqUrl)).toBe('https://example.com/');
    expect((init as RequestInit).headers).toMatchObject({ 'User-Agent': pickUserAgent('https://example.com/') });
  });

  it('application/xhtml+xml 也判定为 HTML', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('<html></html>', { status: 200, headers: { 'content-type': 'application/xhtml+xml' } })));
    const p = fetchPage('https://example.com/xhtml');
    await vi.advanceTimersByTimeAsync(0);
    expect((await p).isHtml).toBe(true);
  });

  it('无 content-type 时 isHtml:true 且读取 body（部分服务器不返回该头）', async () => {
    // undici 的 Response 构造会自动补 text/plain，需显式删除才能模拟真实的无 content-type 响应
    const res = new Response(HTML, { status: 200 });
    res.headers.delete('content-type');
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(res));
    const p = fetchPage('https://example.com/no-content-type');
    await vi.advanceTimersByTimeAsync(0);
    const page = await p;
    expect(page.isHtml).toBe(true);
    expect(page.html).toContain('<h1>Hello</h1>');
  });

  it('非 HTML content-type（application/json）isHtml:false 且仍返回 body', async () => {
    const body = JSON.stringify({ a: 1, b: 2 });
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response(body, { status: 200, headers: { 'content-type': 'application/json' } })));
    const p = fetchPage('https://example.com/api');
    await vi.advanceTimersByTimeAsync(0);
    const page = await p;
    expect(page.isHtml).toBe(false);
    expect(page.html).toBe(body);
  });

  it('其他 content-type（image/png）不读取 body，isHtml:false', async () => {
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue(new Response('PNG-DATA', { status: 200, headers: { 'content-type': 'image/png' } })));
    const p = fetchPage('https://example.com/a.png');
    await vi.advanceTimersByTimeAsync(0);
    const page = await p;
    expect(page.isHtml).toBe(false);
    expect(page.html).toBe('');
  });
});

describe('fetchPage 失败与重试', () => {
  it('4xx（404）直接抛错且不重试', async () => {
    const fetchFn = vi.fn().mockResolvedValue(new Response('Not Found', { status: 404, statusText: 'Not Found' }));
    vi.stubGlobal('fetch', fetchFn);

    const p = fetchPage('https://example.com/missing', { maxRetries: 2 });
    const assertion = expect(p).rejects.toThrow(/404/);
    await vi.advanceTimersByTimeAsync(100);
    await assertion;

    expect(fetchFn).toHaveBeenCalledTimes(1);
    // 错误应带 statusCode
    const err = await fetchPage('https://example.com/missing2', { maxRetries: 1 }).catch(e => e);
    await vi.advanceTimersByTimeAsync(100);
    expect(err.statusCode).toBe(404);
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it('429 属于可重试状态（不会被当作不可重试 4xx）', async () => {
    const fetchFn = vi.fn()
      .mockResolvedValueOnce(new Response('rate limited', { status: 429 }))
      .mockResolvedValueOnce(new Response(HTML, { status: 200, headers: { 'content-type': 'text/html' } }));
    vi.stubGlobal('fetch', fetchFn);

    const p = fetchPage('https://example.com/limited', { maxRetries: 2 });
    await vi.advanceTimersByTimeAsync(2000);
    const page = await p;
    expect(page.status).toBe(200);
    expect(fetchFn).toHaveBeenCalledTimes(2);
  });

  it('网络失败：前两次 reject、第三次成功（maxRetries=2）', async () => {
    const fetchFn = vi.fn()
      .mockRejectedValueOnce(new TypeError('fetch failed'))
      .mockRejectedValueOnce(new TypeError('fetch failed'))
      .mockResolvedValueOnce(new Response(HTML, { status: 200, headers: { 'content-type': 'text/html' } }));
    vi.stubGlobal('fetch', fetchFn);

    const p = fetchPage('https://example.com/flaky');
    // 推进 1s + 2s 两次退避
    await vi.advanceTimersByTimeAsync(5000);
    const page = await p;

    expect(page.html).toContain('Hello');
    expect(fetchFn).toHaveBeenCalledTimes(3);
  });

  it('重试耗尽后抛出最后一次错误', async () => {
    const fetchFn = vi.fn().mockRejectedValue(new TypeError('network down'));
    vi.stubGlobal('fetch', fetchFn);

    const p = fetchPage('https://example.com/down');
    const assertion = expect(p).rejects.toThrow('network down');
    await vi.advanceTimersByTimeAsync(5000);
    await assertion;
    expect(fetchFn).toHaveBeenCalledTimes(3); // 首次 + 2 次重试
  });

  it('maxRetries=0 时只请求一次', async () => {
    const fetchFn = vi.fn().mockRejectedValue(new TypeError('boom'));
    vi.stubGlobal('fetch', fetchFn);
    const p = fetchPage('https://example.com/no-retry', { maxRetries: 0 });
    const assertion = expect(p).rejects.toThrow('boom');
    await vi.advanceTimersByTimeAsync(100);
    await assertion;
    expect(fetchFn).toHaveBeenCalledTimes(1);
  });
});

describe('fetchPage 超时', () => {
  it(`超过 ${DEFAULT_TIMEOUT_MS}ms 无响应时抛含"超时"的错误`, async () => {
    // fetch 永不 resolve（也不 reject），只能靠 AbortController 超时中止
    vi.stubGlobal('fetch', vi.fn().mockImplementation((_url: unknown, init: RequestInit) => {
      return new Promise((_resolve, reject) => {
        init.signal?.addEventListener('abort', () => reject(new DOMException('aborted', 'AbortError')));
      });
    }));

    const p = fetchPage('https://example.com/slow', { timeoutMs: 15_000 });
    const assertion = expect(p).rejects.toThrow(/超时/);
    // 每次尝试 15s 超时 + 退避 1s/2s：3 次尝试共需约 48s
    await vi.advanceTimersByTimeAsync(60_000);
    await assertion;
  });
});

describe('fetchPage 响应体限制', () => {
  it(`超过 ${MAX_RESPONSE_BYTES / 1024 / 1024}MB 抛错`, async () => {
    const big = new Uint8Array(MAX_RESPONSE_BYTES + 1024);
    // 不用真实 Response(stream)：Node 构造时会锁定 stream；每次尝试都返回超限数据
    vi.stubGlobal('fetch', vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      url: 'https://example.com/big',
      headers: { get: () => 'text/html' },
      body: {
        getReader: () => ({
          read: vi.fn()
            .mockResolvedValueOnce({ done: false, value: big })
            .mockResolvedValueOnce({ done: true }),
          cancel: vi.fn().mockResolvedValue(undefined),
        }),
      },
    }));
    const p = fetchPage('https://example.com/big');
    const assertion = expect(p).rejects.toThrow(/5MB/);
    // 三次尝试间的退避（1s + 2s）
    await vi.advanceTimersByTimeAsync(4000);
    await assertion;
  });
});

describe('sleep', () => {
  it('按毫秒延迟（fake timers）', async () => {
    const s = sleep(1000);
    const spy = vi.fn();
    s.then(spy);
    await vi.advanceTimersByTimeAsync(999);
    expect(spy).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(1);
    expect(spy).toHaveBeenCalled();
  });
});
