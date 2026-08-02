// ============================================================
// Firecrawl × scraper 集成测试
// 目的：验证降级链「firecrawl（JS 渲染）→ 裸 fetch → 本地兜底」中，
//       scraper 确实优先消费 firecrawl 的 scrapeHtml 结果。
// 方法：vi.mock('./firecrawl.js') 注入可控的 scrapeHtml，
//       用全局 fetch 探针断言裸 fetch 是否被调用。
// 前置：amazon-scraper.ts / parts-scraper.ts 均已 import scrapeHtml（已接入）。
// ============================================================

import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { searchAmazonThreads } from './amazon-scraper.js';
import { searchParts } from './parts-scraper.js';

// vi.hoisted：mock factory 在 hoist 阶段执行，不能直接引用外部变量
const { scrapeHtmlMock } = vi.hoisted(() => ({ scrapeHtmlMock: vi.fn() }));

vi.mock('./firecrawl.js', () => ({
  scrapeHtml: scrapeHtmlMock,
  isFirecrawlEnabled: () => true,
  healthCheck: async () => ({ enabled: true, configured: true, reachable: true }),
}));

// 假 Amazon 搜索结果 HTML（与真实解析器选择器对齐）
const AMAZON_HTML = `
<html><body>
  <div data-component-type="s-search-result" data-asin="B0FCTEST1">
    <h2><a href="/dp/B0FCTEST1"><span>M3 x 6mm Firecrawl Screw</span></a></h2>
    <span class="a-price-whole">6.99</span><span class="a-price-fraction">00</span>
    <img class="s-image" src="https://img.example.com/m3.jpg" alt=""/>
    <a aria-label="4.5 out of 5 stars, rating details"></a>
    <a aria-label="120 ratings"></a>
  </div>
  <div data-component-type="s-search-result" data-asin="B0FCTEST2">
    <h2><a href="/dp/B0FCTEST2"><span>M4 x 10mm Firecrawl Bolt</span></a></h2>
    <span class="a-price-whole">9.99</span><span class="a-price-fraction">00</span>
    <img class="s-image" src="https://img.example.com/m4.jpg" alt=""/>
    <a aria-label="4.8 out of 5 stars, rating details"></a>
    <a aria-label="320 ratings"></a>
  </div>
</body></html>`;

// 假 eBay 搜索结果 HTML（第一个 .s-item 是 "Shop on eBay" 导航项，会被解析器跳过）
const EBAY_HTML = `
<html><body>
  <ul class="srp-results">
    <li class="s-item"><div class="s-item__title">Shop on eBay</div></li>
    <li class="s-item">
      <div class="s-item__title"><span role="heading">M3 x 10mm Firecrawl eBay Screw</span></div>
      <a class="s-item__link" href="https://www.ebay.com/itm/1234567890"></a>
      <span class="s-item__price">$7.49</span>
      <div class="s-item__image"><img src="https://img.example.com/ebay.jpg" alt=""/></div>
      <span class="s-item__reviews-stars" aria-label="4.2 out of 5 stars"></span>
      <span class="s-item__reviews-count">(89)</span>
    </li>
  </ul>
</body></html>`;

beforeEach(() => {
  scrapeHtmlMock.mockReset();
  // 兜底：默认把全局 fetch 换成探针，杜绝任何真实网络请求
  vi.stubGlobal('fetch', vi.fn());
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

// ============================================================
// amazon-scraper：searchAmazonThreads
// ============================================================
describe('集成：amazon-scraper 优先消费 firecrawl', () => {
  it('firecrawl 返回 HTML → 结果来自 firecrawl，裸 fetch 未被调用', async () => {
    scrapeHtmlMock.mockResolvedValue(AMAZON_HTML);

    const res = await searchAmazonThreads({ q: 'M3 screw', limit: 5 });

    expect(res.success).toBe(true);
    expect(res.source).toBe('live');
    expect(res.results.length).toBeGreaterThan(0);
    expect(res.results[0].title).toContain('Firecrawl Screw');
    expect(res.results[0].asin).toBe('B0FCTEST1');
    expect(res.results[0].price).toBe(6.99);
    expect(res.results[0].rating).toBe(4.5);
    expect(res.results[0].category).toBe('screw');
    expect(scrapeHtmlMock).toHaveBeenCalledTimes(1);
    // 关键断言：firecrawl 已给出 HTML，裸 fetch 不应被触发
    expect(fetch).not.toHaveBeenCalled();
  });

  it('firecrawl 返回 null → 降级裸 fetch，结果来自裸 fetch HTML', async () => {
    scrapeHtmlMock.mockResolvedValue(null);
    // 显式标注 text/html：undici 的 Response 构造默认补 text/plain，会导致 isHtml 判定为 false
    const fetchFn = vi.fn().mockResolvedValue(new Response(AMAZON_HTML, { status: 200, headers: { 'content-type': 'text/html' } }));
    vi.stubGlobal('fetch', fetchFn);

    const res = await searchAmazonThreads({ q: 'M3 screw', limit: 5 });

    expect(res.success).toBe(true);
    expect(res.source).toBe('live');
    expect(res.results[0].title).toContain('Firecrawl Screw');
    expect(fetchFn).toHaveBeenCalledTimes(1);
    expect(String(fetchFn.mock.calls[0][0])).toContain('www.amazon.com');
  });

  it('firecrawl 与裸 fetch 都失败 → 本地兜底 source=fallback，不抛异常', async () => {
    scrapeHtmlMock.mockResolvedValue(null);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')));

    const res = await searchAmazonThreads({ q: 'M3 screw', limit: 5 });

    expect(res.success).toBe(true);
    expect(res.source).toBe('fallback');
    expect(res.results.length).toBeGreaterThan(0);
  });
});

// ============================================================
// parts-scraper：searchParts
// ============================================================
describe('集成：parts-scraper 优先消费 firecrawl', () => {
  it('amazon 平台：firecrawl HTML 优先，裸 fetch 未被调用', async () => {
    scrapeHtmlMock.mockResolvedValue(AMAZON_HTML);

    const res = await searchParts({ q: 'M3 screw', platform: 'amazon', limit: 5 });

    expect(res.success).toBe(true);
    expect(res.source).toBe('live');
    expect(res.results.length).toBeGreaterThan(0);
    expect(res.results[0].title).toContain('Firecrawl Screw');
    expect(res.results[0].platform).toBe('amazon');
    expect(res.results[0].sku).toBe('B0FCTEST1');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('ebay 平台：firecrawl HTML 优先，裸 fetch 未被调用', async () => {
    scrapeHtmlMock.mockResolvedValue(EBAY_HTML);

    const res = await searchParts({ q: 'M3 screw', platform: 'ebay', limit: 5 });

    expect(res.success).toBe(true);
    expect(res.source).toBe('live');
    expect(res.results.length).toBeGreaterThan(0);
    expect(res.results[0].title).toContain('Firecrawl eBay Screw');
    expect(res.results[0].platform).toBe('ebay');
    expect(res.results[0].sku).toBe('1234567890');
    expect(fetch).not.toHaveBeenCalled();
  });

  it('firecrawl 返回 null → amazon 降级裸 fetch 成功，结果来自裸 fetch', async () => {
    scrapeHtmlMock.mockResolvedValue(null);
    // 显式标注 text/html：undici 的 Response 构造默认补 text/plain，会导致 isHtml 判定为 false
    const fetchFn = vi.fn().mockResolvedValue(new Response(AMAZON_HTML, { status: 200, headers: { 'content-type': 'text/html' } }));
    vi.stubGlobal('fetch', fetchFn);

    const res = await searchParts({ q: 'M3 screw', platform: 'amazon', limit: 5 });

    expect(res.success).toBe(true);
    expect(res.source).toBe('live');
    expect(res.results[0].title).toContain('Firecrawl Screw');
    expect(fetchFn).toHaveBeenCalled();
  });

  it('firecrawl 返回 null 且裸 fetch 失败 → 本地兜底，不抛异常', async () => {
    scrapeHtmlMock.mockResolvedValue(null);
    vi.stubGlobal('fetch', vi.fn().mockRejectedValue(new TypeError('fetch failed')));

    const res = await searchParts({ q: 'M3 screw', platform: 'amazon', limit: 5 });

    expect(res.success).toBe(true);
    expect(res.source).toBe('fallback');
    expect(res.results.length).toBeGreaterThan(0);
  });
});
