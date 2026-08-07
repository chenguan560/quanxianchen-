// ============================================================
// 多平台零部件数据爬取服务
// 支持 Amazon + eBay（经 crawler/crawler-adapter.ts Spider 适配层）
// + 中国电商平台（百事通/淘宝/1688 等）
// 策略：先尝试实时爬取 → 失败降级到本地兜底数据
// ============================================================

import * as cheerio from 'cheerio';
import type { PartSource, PartSearchResponse } from '../../shared/types.js';
import { scrapeHtml } from './firecrawl.js';
import { inferCategory, searchPartsWithCrawler } from './crawler/crawler-adapter.js';

// ============================================================
// 通用爬取配置（仅供中国电商平台模拟真实用户请求；
// Amazon/eBay 抓取已迁移至 crawler/crawler-adapter.ts 的 Spider 适配层）
// ============================================================

const USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_6) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
  'Mozilla/5.0 (X11; Linux x86_64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
];

function randomUA(): string {
  return USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];
}

function randomDelay(): Promise<void> {
  const ms = 500 + Math.random() * 1500;
  return new Promise(r => setTimeout(r, ms));
}

// ============================================================
// 中国电商平台零部件搜索（淘宝/1688/百事通通用解析）
// 由于反爬严格，主要提供兜底数据 + 模拟真实用户请求
// ============================================================

/**
 * 用 cheerio 解析中国电商平台搜索结果页 HTML（firecrawl 与裸 fetch 共用）
 */
function parseChinaResults($: cheerio.CheerioAPI, platform: string, q: string): PartSource[] {
  const results: PartSource[] = [];

  // 尝试多种通用选择器
  const items = $('.item, .product-item, .offer-card, .card, .search-result-item').slice(0, 10);
  items.each((_, el) => {
    const $el = $(el);
    const title = $el.find('.title, .name, .product-title, h3, a').first().text().trim();
    if (!title || title.length < 3) return;

    const link = $el.find('a').first().attr('href') || '';
    const fullUrl = link.startsWith('http') ? link : `https://${link}`;

    const priceText = $el.find('.price, .product-price, .s-price').first().text().replace(/[^0-9.]/g, '');
    const price = parseFloat(priceText) || 0;

    const img = $el.find('img').first().attr('src') || $el.find('img').first().attr('data-src') || undefined;

    results.push({
      platform: platform as PartSource['platform'],
      title,
      price,
      currency: 'CNY',
      url: fullUrl,
      imageUrl: img ? (img.startsWith('//') ? 'https:' + img : img.startsWith('http') ? img : undefined) : undefined,
      inStock: true,
      category: inferCategory(title, q),
      updatedAt: new Date().toISOString(),
    });
  });

  return results;
}

async function scrapeChinaPlatform(q: string, platform: string, _limit = 20): Promise<PartSource[]> {
  // 由于中国主流电商平台（淘宝/1688/京东）反爬非常严格，
  // 这里先返回本地数据 + 构造真实的搜索URL供用户手动参考
  // 未来可集成第三方API服务（如阿里云API市场）来获取实时数据

  const platformUrls: Record<string, string> = {
    baishitong: `https://www.baishitong.com/item?q=${encodeURIComponent(q)}`,
    taobao: `https://world.taobao.com/search?q=${encodeURIComponent(q)}`,
    '1688': `https://www.1688.com/chanpin/-${encodeURIComponent(q)}.html`,
    lcsc: `https://www.lcsc.com/search?q=${encodeURIComponent(q)}`,
  };

  const searchUrl = platformUrls[platform] || platformUrls.taobao;

  // Firecrawl 优先：taobao/1688 反爬严格，firecrawl 失败时返回 null 走原裸 fetch 降级路径。
  // scrapeHtml 内部自带 FIRECRAWL_TIMEOUT_MS 兜底。
  const fcHtml = await scrapeHtml(searchUrl);
  if (fcHtml !== null) {
    return parseChinaResults(cheerio.load(fcHtml), platform, q);
  }

  let liveResults: PartSource[] = [];

  // 尝试实时抓取（使用更友好的UA和延迟）
  try {
    await randomDelay();
    const controller = new AbortController();
    const timeout = setTimeout(() => controller.abort(), 8000);

    try {
      const res = await fetch(searchUrl, {
        signal: controller.signal,
        headers: {
          'User-Agent': randomUA(),
          'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,*/*;q=0.8',
          'Accept-Language': 'zh-CN,zh;q=0.9,en;q=0.8',
        },
      });

      // 响应体读取也在超时计时器内完成：clearTimeout 放在 finally，
      // 避免 body 读取不受 8 秒超时约束导致整体耗时失控
      if (res.ok) {
        const html = await res.text();
        liveResults = parseChinaResults(cheerio.load(html), platform, q);
      }
    } finally {
      clearTimeout(timeout);
    }
  } catch {
    // 实时抓取失败 → 使用兜底数据
  }

  return liveResults;
}

// ============================================================
// 兜底数据 — 常用电子元器件（含图片占位）
// ============================================================

const FALLBACK_PARTS: PartSource[] = [
  // ---- MCU / 控制器 ----
  { platform: 'lcsc', title: 'ESP32-WROOM-32 开发板', price: 18.50, currency: 'CNY', url: 'https://www.lcsc.com/product-detail/ESP32-WROOM-32_C111444.html', imageUrl: 'https://m.media-amazon.com/images/I/81U-6owyioL._AC_UY218_.jpg', inStock: true, category: 'microcontroller', brand: 'Espressif', sku: 'C111444', specs: { 'Flash': '4MB', 'SRAM': '520KB', 'WiFi': '802.11 b/g/n', 'Bluetooth': 'BLE 4.2' }, updatedAt: new Date().toISOString() },
  { platform: 'lcsc', title: 'STM32F103C8T6 最小系统板', price: 12.00, currency: 'CNY', url: 'https://www.lcsc.com/product-detail/STM32F103C8T6_C8329.html', inStock: true, category: 'microcontroller', brand: 'STMicroelectronics', sku: 'C8329', specs: { 'Core': 'ARM Cortex-M3', 'Flash': '64KB', 'RAM': '20KB', 'Frequency': '72MHz' }, updatedAt: new Date().toISOString() },
  { platform: 'amazon', title: 'Arduino Uno R3 (Clone)', price: 13.99, currency: 'USD', url: 'https://www.amazon.com/dp/B01EWOE0UU', rating: 4.5, reviewCount: 1256, inStock: true, category: 'microcontroller', brand: 'Arduino', sku: 'B01EWOE0UU', updatedAt: new Date().toISOString() },
  { platform: 'ebay', title: 'ESP32 Development Board WiFi Bluetooth Dual Core 240MHz', price: 9.99, currency: 'USD', url: 'https://www.ebay.com/itm/324567890123', imageUrl: 'https://m.media-amazon.com/images/I/81U-6owyioL._AC_UY218_.jpg', rating: 4.8, reviewCount: 2341, inStock: true, category: 'microcontroller', brand: 'Espressif', sku: '324567890123', specs: { 'Flash': '4MB', 'SRAM': '520KB', 'WiFi': '802.11 b/g/n', 'Bluetooth': 'BLE 4.2', 'sellerLocation': 'Shenzhen, China' }, updatedAt: new Date().toISOString() },
  { platform: 'ebay', title: 'BME280 Temperature Humidity Barometric Pressure Sensor Module 3.3V 5V', price: 8.50, currency: 'USD', url: 'https://www.ebay.com/itm/285678901234', imageUrl: 'https://m.media-amazon.com/images/I/718CjEzdCbL._AC_UY218_.jpg', rating: 4.6, reviewCount: 876, inStock: true, category: 'sensor', brand: 'Bosch', sku: '285678901234', specs: { 'sellerLocation': 'Hong Kong', 'shipping': 'Free shipping' }, updatedAt: new Date().toISOString() },

  // ---- 传感器 ----
  { platform: 'lcsc', title: 'DHT22 温湿度传感器模块', price: 8.50, currency: 'CNY', url: 'https://www.lcsc.com/product-detail/DHT22_C41398.html', inStock: true, category: 'sensor', brand: 'Aosong', specs: { 'Range': '0-100%RH, -40~80°C', 'Accuracy': '±0.5°C, ±2%RH' }, updatedAt: new Date().toISOString() },
  { platform: 'amazon', title: 'BME280 Temperature Humidity Pressure Sensor', price: 9.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8K9L', imageUrl: 'https://m.media-amazon.com/images/I/718CjEzdCbL._AC_UY218_.jpg', rating: 4.6, reviewCount: 342, inStock: true, category: 'sensor', brand: 'Bosch', updatedAt: new Date().toISOString() },
  { platform: 'lcsc', title: 'MPU6050 六轴陀螺仪加速度计模块', price: 6.50, currency: 'CNY', url: 'https://www.lcsc.com/product-detail/MPU6050_C8310.html', inStock: true, category: 'sensor', brand: 'InvenSense', updatedAt: new Date().toISOString() },

  // ---- 显示 ----
  { platform: 'amazon', title: '0.96" OLED Display 128x64 I2C', price: 12.99, currency: 'USD', url: 'https://www.amazon.com/dp/B09T7R9N5M', imageUrl: 'https://m.media-amazon.com/images/I/61nCbEzVk6L._AC_UY218_.jpg', rating: 4.7, reviewCount: 567, inStock: true, category: 'display', brand: 'Waveshare', updatedAt: new Date().toISOString() },
  { platform: 'amazon', title: '16x2 LCD Display with I2C Backpack', price: 8.99, currency: 'USD', url: 'https://www.amazon.com/dp/B06XK9V8ZQ', rating: 4.4, reviewCount: 289, inStock: true, category: 'display', updatedAt: new Date().toISOString() },

  // ---- 连接器 ----
  { platform: 'amazon', title: 'USB-C Female Breakout Board (5-pack)', price: 7.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3YBLAB', rating: 4.3, reviewCount: 178, inStock: true, category: 'connector', brand: 'Adafruit', updatedAt: new Date().toISOString() },
  { platform: 'amazon', title: '40-pin Female-to-Female Jumper Wires (120-pack)', price: 6.99, currency: 'USD', url: 'https://www.amazon.com/dp/B01L5ZL7CQ', rating: 4.6, reviewCount: 3456, inStock: true, category: 'connector', updatedAt: new Date().toISOString() },
  { platform: 'amazon', title: 'Breadboard 830-point Solderless', price: 5.99, currency: 'USD', url: 'https://www.amazon.com/dp/B0040Z4QN8', rating: 4.7, reviewCount: 8923, inStock: true, category: 'pcb-material', updatedAt: new Date().toISOString() },

  // ---- 电源 ----
  { platform: 'amazon', title: 'AMS1117-3.3V Voltage Regulator (10-pack)', price: 6.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3YREG', rating: 4.5, reviewCount: 234, inStock: true, category: 'power', brand: 'AMS', updatedAt: new Date().toISOString() },
  { platform: 'amazon', title: 'TP4056 1A Li-ion Charging Module (5-pack)', price: 8.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3YCHRG', rating: 4.4, reviewCount: 456, inStock: true, category: 'power', updatedAt: new Date().toISOString() },
];

// ============================================================
// 紧固件兜底数据（复用自 amazon-scraper + 增强）
// ============================================================

const FALLBACK_FASTENERS: PartSource[] = [
  { platform: 'amazon', title: 'M2 x 6mm Phillips Pan Head Screw (100-pack)', price: 5.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8K9L', rating: 4.5, reviewCount: 234, inStock: true, category: 'fastener', specs: { 'Thread': 'M2', 'Length': '6mm', 'Type': 'Pan Head' }, updatedAt: new Date().toISOString() },
  { platform: 'amazon', title: 'M2.5 x 6mm Phillips Pan Head Screw (100-pack)', price: 6.49, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8K9S', rating: 4.5, reviewCount: 201, inStock: true, category: 'fastener', specs: { 'Thread': 'M2.5', 'Length': '6mm' }, updatedAt: new Date().toISOString() },
  { platform: 'amazon', title: 'M3 x 6mm Phillips Pan Head Screw (100-pack)', price: 6.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8K9W', imageUrl: 'https://m.media-amazon.com/images/I/71cbnvMJFHS._AC_UY218_.jpg', rating: 4.6, reviewCount: 456, inStock: true, category: 'fastener', specs: { 'Thread': 'M3', 'Length': '6mm', 'Material': 'Stainless Steel' }, updatedAt: new Date().toISOString() },
  { platform: 'amazon', title: 'M3 x 10mm Phillips Pan Head Screw (100-pack)', price: 7.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8K9Y', rating: 4.5, reviewCount: 412, inStock: true, category: 'fastener', specs: { 'Thread': 'M3', 'Length': '10mm' }, updatedAt: new Date().toISOString() },
  { platform: 'amazon', title: 'M3 x 16mm Phillips Pan Head Screw (100-pack)', price: 9.49, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KA0', rating: 4.3, reviewCount: 198, inStock: true, category: 'fastener', specs: { 'Thread': 'M3', 'Length': '16mm' }, updatedAt: new Date().toISOString() },
  { platform: 'amazon', title: 'M3 Hex Nut (100-pack)', price: 4.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KA3', rating: 4.7, reviewCount: 567, inStock: true, category: 'fastener', specs: { 'Thread': 'M3', 'Type': 'Hex Nut' }, updatedAt: new Date().toISOString() },
  { platform: 'amazon', title: 'M3 Nylon Lock Nut (100-pack)', price: 5.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KA4', rating: 4.6, reviewCount: 345, inStock: true, category: 'fastener', specs: { 'Thread': 'M3', 'Type': 'Nylon Lock Nut' }, updatedAt: new Date().toISOString() },
  { platform: 'amazon', title: 'M3 Flat Washer (100-pack)', price: 4.49, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KA5', rating: 4.6, reviewCount: 423, inStock: true, category: 'fastener', specs: { 'Thread': 'M3', 'Type': 'Flat Washer' }, updatedAt: new Date().toISOString() },
  { platform: 'amazon', title: 'M3 x 6mm Hex Standoff Female-Female Brass (10-pack)', price: 6.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KA7', rating: 4.5, reviewCount: 334, inStock: true, category: 'standoff', specs: { 'Thread': 'M3', 'Length': '6mm', 'Material': 'Brass' }, updatedAt: new Date().toISOString() },
  { platform: 'amazon', title: 'M3 x 10mm Hex Standoff Female-Female Brass (10-pack)', price: 7.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KA8', rating: 4.4, reviewCount: 289, inStock: true, category: 'standoff', specs: { 'Thread': 'M3', 'Length': '10mm', 'Material': 'Brass' }, updatedAt: new Date().toISOString() },
  { platform: 'amazon', title: 'M4 x 10mm Phillips Pan Head Screw (100-pack)', price: 8.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KB0', rating: 4.5, reviewCount: 345, inStock: true, category: 'fastener', specs: { 'Thread': 'M4', 'Length': '10mm' }, updatedAt: new Date().toISOString() },
  { platform: 'amazon', title: 'M4 Hex Nut (100-pack)', price: 5.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KB5', rating: 4.6, reviewCount: 445, inStock: true, category: 'fastener', specs: { 'Thread': 'M4', 'Type': 'Hex Nut' }, updatedAt: new Date().toISOString() },
  { platform: 'amazon', title: 'M5 x 10mm Phillips Pan Head Screw (100-pack)', price: 9.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KB8', rating: 4.4, reviewCount: 223, inStock: true, category: 'fastener', specs: { 'Thread': 'M5', 'Length': '10mm' }, updatedAt: new Date().toISOString() },
  { platform: 'amazon', title: 'M6 x 12mm Hex Bolt (50-pack)', price: 11.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KC3', rating: 4.5, reviewCount: 456, inStock: true, category: 'fastener', specs: { 'Thread': 'M6', 'Length': '12mm', 'Type': 'Hex Bolt' }, updatedAt: new Date().toISOString() },
  { platform: 'amazon', title: 'M6 Hex Nut (100-pack)', price: 7.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KC6', rating: 4.7, reviewCount: 523, inStock: true, category: 'fastener', specs: { 'Thread': 'M6', 'Type': 'Hex Nut' }, updatedAt: new Date().toISOString() },
  { platform: 'ebay', title: 'M3 x 6mm Phillips Pan Head Machine Screw Stainless Steel 100pcs', price: 6.49, currency: 'USD', url: 'https://www.ebay.com/itm/335678901234', imageUrl: 'https://m.media-amazon.com/images/I/71cbnvMJFHS._AC_UY218_.jpg', rating: 4.7, reviewCount: 1245, inStock: true, category: 'fastener', specs: { 'Thread': 'M3', 'Length': '6mm', 'Material': 'Stainless Steel', 'sellerLocation': 'Guangdong, China', 'shipping': 'Free shipping' }, updatedAt: new Date().toISOString() },
  { platform: 'ebay', title: 'M3 Hex Standoff Female-Female Brass 6mm 10pcs', price: 5.99, currency: 'USD', url: 'https://www.ebay.com/itm/345678901235', rating: 4.5, reviewCount: 678, inStock: true, category: 'standoff', specs: { 'Thread': 'M3', 'Length': '6mm', 'Material': 'Brass', 'sellerLocation': 'Zhejiang, China' }, updatedAt: new Date().toISOString() },
];

// ============================================================
// 统一搜索入口
// ============================================================

export interface PartSearchOptions {
  q: string;
  platform?: 'amazon' | 'ebay' | 'baishitong' | 'taobao' | '1688' | 'lcsc' | 'all';
  limit?: number;
  /** 强制使用本地数据（跳过实时抓取） */
  useFallback?: boolean;
}

/**
 * 查询分词（中英文混合）：把每个 token 拆成 ASCII 词块 + 连续中文字符串。
 * 例：`M3螺丝` → ['m3', '螺丝']；`ESP32开发板` → ['esp32', '开发板']。
 * 避免混合写法被当作单一 token 而永远匹配不上兜底数据。
 */
function tokenizeQuery(query: string): string[] {
  const tokens: string[] = [];
  // 按空格/逗号先粗切，再按中英文边界细拆
  for (const raw of query.toLowerCase().split(/[\s,，]+/)) {
    if (!raw) continue;
    const parts = raw.match(/[a-z0-9][a-z0-9.\-]*|[\u4e00-\u9fff]+/g);
    if (parts) tokens.push(...parts);
  }
  return tokens;
}

/**
 * 搜索零部件，支持多平台。
 * 策略：Amazon 实时抓取 → 中国平台尝试抓取 → 本地兜底
 */
export async function searchParts(options: PartSearchOptions): Promise<PartSearchResponse> {
  const { q, platform = 'all', limit = 20, useFallback = false } = options;
  const trimmedQuery = q.trim();

  if (!trimmedQuery) {
    return { success: false, query: q, results: [], source: 'fallback', error: 'Query is required' };
  }

  let allResults: PartSource[] = [];
  let usedFallback = useFallback;

  // 1. 实时抓取 Amazon（CrawlEngine Spider 适配层：firecrawl 优先 → Downloader 裸 fetch 降级）
  if (!useFallback && (platform === 'all' || platform === 'amazon')) {
    try {
      const crawlerRes = await searchPartsWithCrawler({
        q: trimmedQuery,
        platform: 'amazon',
        limit: Math.min(limit, 30),
      });
      allResults.push(...crawlerRes.results);
    } catch (err: any) {
      console.error(`[PartsScraper] Amazon scrape failed: ${err.message}`);
    }
  }

  // 1.5 实时抓取 eBay（跟在 Amazon 后面，一样是英文市场平台）
  if (!useFallback && (platform === 'all' || platform === 'ebay')) {
    try {
      const crawlerRes = await searchPartsWithCrawler({
        q: trimmedQuery,
        platform: 'ebay',
        limit: Math.min(limit, 20),
      });
      allResults.push(...crawlerRes.results);
    } catch (err: any) {
      console.error(`[PartsScraper] eBay scrape failed: ${err.message}`);
    }
  }

  // 2. 实时抓取中国平台
  if (!useFallback && (platform === 'all' || platform === 'baishitong' || platform === 'taobao' || platform === '1688' || platform === 'lcsc')) {
    const chinaPlatforms = platform === 'all'
      ? ['baishitong', 'lcsc']
      : [platform];

    for (const pf of chinaPlatforms) {
      try {
        const chinaResults = await scrapeChinaPlatform(trimmedQuery, pf, Math.min(limit, 10));
        allResults.push(...chinaResults);
      } catch {
        // 静默失败，使用兜底
      }
    }
  }

  // 3. 本地兜底 — 按查询关键词匹配
  if (allResults.length === 0 || useFallback) {
    usedFallback = true;
    const isFastenerQuery = /m[0-9]|screw|bolt|nut|washer|standoff|螺丝|螺栓|螺母|垫圈/.test(trimmedQuery);
    const fallbackPool = isFastenerQuery ? FALLBACK_FASTENERS : [...FALLBACK_PARTS, ...FALLBACK_FASTENERS];

    const queryWords = tokenizeQuery(trimmedQuery);

    const matched = fallbackPool.filter(part => {
      const title = part.title.toLowerCase();
      const specs = part.specs ? Object.values(part.specs).join(' ').toLowerCase() : '';
      const category = part.category.toLowerCase();
      const searchText = `${title} ${specs} ${category}`;
      // 所有关键词都匹配（AND 逻辑），保证搜索结果更精确
      return queryWords.length > 0 && queryWords.every(w => searchText.includes(w));
    });

    // 如果没匹配到，返回一部分兜底数据
    allResults = matched.length > 0
      ? matched.slice(0, limit)
      : fallbackPool.slice(0, limit);
  }

  // 去重（按 title + price 近似去重）
  const seen = new Set<string>();
  const deduped = allResults.filter(r => {
    const key = `${r.title}|${r.price}|${r.platform}`;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });

  return {
    success: true,
    query: trimmedQuery,
    results: deduped.slice(0, limit),
    source: usedFallback ? 'fallback' : 'live',
  };
}

/**
 * 根据 BOM 项批量获取零部件数据（并发限制 4，按入参顺序返回）
 */
export async function enrichBomWithParts(
  bomItems: Array<{ id: string; name: string; category?: string }>
): Promise<Record<string, PartSource[]>> {
  const result: Record<string, PartSource[]> = {};
  const CONCURRENCY = 4;

  const worker = async (item: { id: string; name: string; category?: string }) => {
    try {
      const searchRes = await searchParts({
        q: item.name,
        platform: 'all',
        limit: 5,
        useFallback: true, // BOM 增强用兜底就够了，避免拖慢
      });
      if (searchRes.results.length > 0) {
        result[item.id] = searchRes.results;
      }
    } catch {
      // 单个项失败不影响其他
    }
  };

  // 分批并发执行（每批 CONCURRENCY 个），保持处理顺序与入参一致
  for (let i = 0; i < bomItems.length; i += CONCURRENCY) {
    const batch = bomItems.slice(i, i + CONCURRENCY);
    await Promise.all(batch.map(worker));
  }

  return result;
}
