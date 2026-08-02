import { describe, it, expect, vi, beforeEach } from 'vitest';

// ---- mock 外部依赖（firecrawl 优先通道 + Downloader 降级通道） ----
const scrapeHtmlMock = vi.fn();
const fetchPageMock = vi.fn();

vi.mock('../firecrawl.js', () => ({
  scrapeHtml: (...args: any[]) => scrapeHtmlMock(...args),
}));

vi.mock('./downloader.js', () => ({
  fetchPage: (...args: any[]) => fetchPageMock(...args),
}));

import {
  inferCategory,
  getPartsSpiders,
  buildPartsSpiderConfig,
  extractWithSpider,
  searchPartsWithCrawler,
} from './crawler-adapter.js';

beforeEach(() => {
  scrapeHtmlMock.mockReset();
  fetchPageMock.mockReset();
});

// ============================================================
// inferCategory：title + query → 零部件分类
// ============================================================
describe('inferCategory', () => {
  it.each([
    ['ESP32 开发板', 'microcontroller'],
    ['STM32F103 MCU', 'microcontroller'],
    ['Arduino Uno', 'microcontroller'],
    ['DHT22 温湿度传感器', 'sensor'],
    ['BME280 sensor module', 'sensor'],
    ['1k 电阻 100 只', 'passive'],
    ['100uF 电容', 'passive'],
    ['M3 螺丝', 'fastener'],
    ['M2 螺母', 'fastener'],
    ['Type-C 连接器', 'connector'],
    ['USB 公头', 'connector'],
    ['M3 铜柱', 'standoff'],
    ['18650 电池', 'power'],
    ['5V 电源模块', 'power'],
    ['OLED 屏幕 0.96寸', 'display'],
    ['LCD1602', 'display'],
    ['减速电机', 'actuator'],
    ['SG90 舵机', 'actuator'],
    ['面包板 400 孔', 'pcb-material'],
    ['PCB 洞洞板', 'pcb-material'],
    ['transistor 三极管 2N2222', 'semiconductor'],
    ['亚克力外壳', 'component'],
  ])('%s → %s', (title, expected) => {
    expect(inferCategory(title)).toBe(expected);
  });

  it('query 关键词也参与分类', () => {
    expect(inferCategory('XX 模块', 'esp32 开发板')).toBe('microcontroller');
  });
});

// ============================================================
// getPartsSpiders：蜘蛛注册表元信息
// ============================================================
describe('getPartsSpiders', () => {
  it('返回 amazon / ebay 两只蜘蛛的元信息', () => {
    const spiders = getPartsSpiders();
    expect(spiders.map(s => s.name).sort()).toEqual(['amazon_parts_search', 'ebay_parts_search']);
    const amazon = spiders.find(s => s.name.includes('amazon'))!;
    expect(amazon.start_urls[0]).toContain('{query}');
    expect(amazon.fields).toContain('title');
    expect(amazon.fields).toContain('priceWhole');
    expect(amazon.fields).toContain('asin');
    const ebay = spiders.find(s => s.name.includes('ebay'))!;
    expect(ebay.fields).toContain('seller');
    expect(ebay.fields).toContain('shipping');
  });
});

// ============================================================
// buildPartsSpiderConfig：占位符填充 + 平台校验
// ============================================================
describe('buildPartsSpiderConfig', () => {
  it('把 {query} 占位符替换为 URL 编码后的关键词', () => {
    const cfg = buildPartsSpiderConfig('amazon', 'esp32 dev kit');
    expect(cfg.start_urls[0]).toBe('https://www.amazon.com/s?k=esp32%20dev%20kit&ref=nb_sb_noss');
  });

  it('ebay 蜘蛛同样填充查询', () => {
    const cfg = buildPartsSpiderConfig('ebay', 'M3 螺丝');
    expect(cfg.start_urls[0]).toContain('_nkw=M3%20%E8%9E%BA%E4%B8%9D');
  });

  it('非法平台抛错', () => {
    expect(() => buildPartsSpiderConfig('taobao' as any, 'x')).toThrow('不支持的平台');
  });
});

// ============================================================
// extractWithSpider：按 SpiderConfig.fields 驱动 cheerio 抽取
// ============================================================
describe('extractWithSpider', () => {
  const AMAZON_HTML = [
    '<div data-component-type="s-search-result" data-asin="B0TEST123">',
    '  <h2><a href="/dp/B0TEST123/ref=sr_1_1"><span>ESP32 DevKit V1 开发板</span></a></h2>',
    '  <span class="a-price-whole">12</span><span class="a-price-fraction">99</span>',
    '  <img class="s-image" src="https://img.example.com/esp32.jpg">',
    '  <a aria-label="4.6 out of 5 stars, rating details">★</a>',
    '  <a aria-label="1,234 ratings">1,234</a>',
    '</div>',
    '<div data-component-type="s-search-result" data-asin="B0TEST456">',
    '  <h2><a href="https://www.amazon.com/dp/B0TEST456"><span>ESP32 扩展板</span></a></h2>',
    '  <span class="a-price-whole">8</span><span class="a-price-fraction">50</span>',
    '  <img class="s-image" src="https://img.example.com/board.jpg">',
    '</div>',
    '<div data-component-type="s-search-result" data-asin="B0TEST789">',
    '  <h2><a href="/dp/B0TEST789"><span>currently unavailable 商品</span></a></h2>',
    '  <span class="a-price-whole">3</span>',
    '</div>',
  ].join('\n');

  it('Amazon 搜索页抽取 title/price/rating/asin/图片', () => {
    const cfg = buildPartsSpiderConfig('amazon', 'esp32');
    const raw = extractWithSpider(AMAZON_HTML, cfg);
    expect(raw).toHaveLength(3);
    expect(raw[0]).toMatchObject({
      title: 'ESP32 DevKit V1 开发板',
      priceWhole: 12,
      priceFraction: 99,
      rating: 4.6,
      reviews: 1234,
      asin: 'B0TEST123',
    });
    expect(raw[0].imageUrl).toContain('img.example.com');
    expect(raw[0].url).toBe('/dp/B0TEST123/ref=sr_1_1');
  });

  it('缺价格/评分的条目只保留存在字段', () => {
    const cfg = buildPartsSpiderConfig('amazon', 'esp32');
    const raw = extractWithSpider(AMAZON_HTML, cfg);
    expect(raw[1]).toMatchObject({ title: 'ESP32 扩展板', priceWhole: 8, priceFraction: 50 });
    expect(raw[1].rating).toBeUndefined();
    expect(raw[1].reviews).toBeUndefined();
  });

  it('max_items 限制条目数', () => {
    const cfg = { ...buildPartsSpiderConfig('amazon', 'esp32'), max_items: 2 };
    expect(extractWithSpider(AMAZON_HTML, cfg)).toHaveLength(2);
  });

  const EBAY_HTML = [
    '<ul class="srp-results">',
    '  <li class="s-item">',
    '    <h3 class="s-item__title"><a class="s-item__link" href="https://www.ebay.com/itm/111111?itmmeta=x">Shop on eBay</a></h3>',
    '  </li>',
    '  <li class="s-item">',
    '    <h3 class="s-item__title"><a class="s-item__link" href="https://www.ebay.com/itm/222222?itmmeta=y">M3 不锈钢螺丝 100 只</a></h3>',
    '    <span class="s-item__price">US $6.99</span>',
    '    <div class="s-item__image"><img src="https://i.ebayimg.com/screw.jpg"></div>',
    '    <span class="s-item__reviews-stars" aria-label="4.8 out of 5 stars"></span>',
    '    <span class="s-item__reviews-count">(321)</span>',
    '    <span class="s-item__seller-info">fasteners_shop</span>',
    '    <span class="s-item__location">from China</span>',
    '    <span class="s-item__shipping">Free shipping</span>',
    '    <div class="s-item__subtitle"><span class="SECONDARY_INFO">Brand New</span></div>',
    '    <div class="s-item__details"><span class="s-item__detail">100 pcs</span><span class="s-item__detail">M3</span></div>',
    '  </li>',
    '  <li class="s-item">',
    '    <h3 class="s-item__title"><a class="s-item__link" href="https://www.ebay.com/str/store1">店铺链接</a></h3>',
    '    <span class="s-item__price">US $9.99</span>',
    '  </li>',
    '</ul>',
  ].join('\n');

  it('eBay 搜索页抽取列表字段 details', () => {
    const cfg = buildPartsSpiderConfig('ebay', 'screw');
    const raw = extractWithSpider(EBAY_HTML, cfg);
    expect(raw).toHaveLength(3);
    expect(raw[1]).toMatchObject({
      title: 'M3 不锈钢螺丝 100 只',
      price: 6.99,
      rating: 4.8,
      reviews: 321,
      seller: 'fasteners_shop',
      location: 'from China',
      shipping: 'Free shipping',
      condition: 'Brand New',
    });
    expect(raw[1].details).toEqual(['100 pcs', 'M3']);
  });
});

// ============================================================
// searchPartsWithCrawler：firecrawl 优先 → Downloader 降级 → 空结果兜底抛错
// ============================================================
describe('searchPartsWithCrawler', () => {
  const AMAZON_HTML = [
    '<div data-component-type="s-search-result" data-asin="B0TEST123">',
    '  <h2><a href="/dp/B0TEST123"><span>ESP32 开发板</span></a></h2>',
    '  <span class="a-price-whole">12</span><span class="a-price-fraction">99</span>',
    '  <img class="s-image" src="https://img.example.com/esp32.jpg">',
    '  <a aria-label="4.6 out of 5 stars, rating details">★</a>',
    '</div>',
  ].join('\n');

  it('firecrawl 成功：source=live 且 usedFirecrawl=true', async () => {
    scrapeHtmlMock.mockResolvedValue(AMAZON_HTML);
    const res = await searchPartsWithCrawler({ q: 'esp32', platform: 'amazon', limit: 10 });
    expect(res.success).toBe(true);
    expect(res.source).toBe('live');
    expect(res.usedFirecrawl).toBe(true);
    expect(res.results).toHaveLength(1);
    expect(res.results[0]).toMatchObject({
      platform: 'amazon',
      title: 'ESP32 开发板',
      price: 12.99,
      sku: 'B0TEST123',
      category: 'microcontroller',
    });
    expect(res.results[0].url).toBe('https://www.amazon.com/dp/B0TEST123');
    expect(fetchPageMock).not.toHaveBeenCalled();
  });

  it('firecrawl 不可用时降级 Downloader：usedFirecrawl=false', async () => {
    scrapeHtmlMock.mockResolvedValue(null);
    fetchPageMock.mockResolvedValue({
      url: 'https://www.amazon.com/s?k=esp32',
      finalUrl: 'https://www.amazon.com/s?k=esp32',
      status: 200,
      html: AMAZON_HTML,
      isHtml: true,
    });
    const res = await searchPartsWithCrawler({ q: 'esp32', platform: 'amazon', limit: 5 });
    expect(res.usedFirecrawl).toBe(false);
    expect(res.results).toHaveLength(1);
    expect(fetchPageMock).toHaveBeenCalledTimes(1);
    expect(fetchPageMock.mock.calls[0][0]).toContain('k=esp32');
  });

  it('Downloader 返回非 HTML 内容 → 空结果 → 抛错（由调用方兜底）', async () => {
    scrapeHtmlMock.mockResolvedValue(null);
    fetchPageMock.mockResolvedValue({
      url: 'u', finalUrl: 'u', status: 200, html: '', isHtml: false,
    });
    await expect(searchPartsWithCrawler({ q: 'esp32', platform: 'amazon' }))
      .rejects.toThrow('未抓取到结果');
  });

  it('firecrawl 与 Downloader 都失败 → 抛错（调用方兜底）', async () => {
    scrapeHtmlMock.mockResolvedValue(null);
    fetchPageMock.mockRejectedValue(new Error('请求超时（10000ms）'));
    await expect(searchPartsWithCrawler({ q: 'esp32', platform: 'amazon' }))
      .rejects.toThrow('请求超时');
  });

  it('firecrawl 返回 HTML 但抽取为空 → 抛错', async () => {
    scrapeHtmlMock.mockResolvedValue('<html><body>反爬验证页</body></html>');
    await expect(searchPartsWithCrawler({ q: 'esp32', platform: 'amazon' }))
      .rejects.toThrow('未抓取到结果');
  });

  it('空查询抛错', async () => {
    await expect(searchPartsWithCrawler({ q: '   ', platform: 'amazon' }))
      .rejects.toThrow('Search query "q" is required');
  });

  it('limit 钳制：上限 50、下限 1', async () => {
    scrapeHtmlMock.mockResolvedValue(AMAZON_HTML);
    const res = await searchPartsWithCrawler({ q: 'esp32', platform: 'amazon', limit: 999 });
    expect(res.results.length).toBeLessThanOrEqual(50);
    expect(res.results.length).toBeGreaterThanOrEqual(1);
  });

  it('eBay 链路：过滤 Shop on eBay 与非 /itm/ 条目，URL 去掉跟踪参数', async () => {
    const EBAY_HTML = [
      '<li class="s-item">',
      '  <h3 class="s-item__title"><a class="s-item__link" href="https://www.ebay.com/itm/111111?itmmeta=x">Shop on eBay</a></h3>',
      '</li>',
      '<li class="s-item">',
      '  <h3 class="s-item__title"><a class="s-item__link" href="https://www.ebay.com/itm/222222?itmmeta=y">M3 螺丝 100只</a></h3>',
      '  <span class="s-item__price">US $6.99</span>',
      '</li>',
      '<li class="s-item">',
      '  <h3 class="s-item__title"><a class="s-item__link" href="https://www.ebay.com/str/store">店铺</a></h3>',
      '</li>',
    ].join('\n');
    scrapeHtmlMock.mockResolvedValue(EBAY_HTML);
    const res = await searchPartsWithCrawler({ q: 'M3 screw', platform: 'ebay' });
    expect(res.results).toHaveLength(1);
    expect(res.results[0].url).toBe('https://www.ebay.com/itm/222222');
    expect(res.results[0].sku).toBe('222222');
    expect(res.results[0].price).toBe(6.99);
  });
});
