// ============================================================
// 零部件爬取适配层（CrawlEngine × Spider 风格）
// 职责：把电商搜索页抓取组织成 SpiderConfig（配置即代码）：
//   SpiderConfig（字段规则）→ firecrawl 优先 → Downloader 降级 → Pipeline 清洗
// 与 Scrapy-mcp 的 crawl/search_and_crawl 工具对齐：
//   start_urls 支持 {query} / {q} 占位符，fields 用 selector + transform 声明
// 本模块只负责「抓取 + 抽取」，不负责本地兜底（由 parts-scraper 兜底）。
// ============================================================

import * as cheerio from 'cheerio';
import type { AnyNode } from 'domhandler';
import type { PartSource } from '../../../shared/types.js';
import type { FieldRule, SpiderConfig, SpiderMeta } from './types.js';
import { scrapeHtml } from '../firecrawl.js';
import { fetchPage } from './downloader.js';

// ============================================================
// 分类推断（title + query 关键词 → 零部件分类）
// ============================================================

export function inferCategory(title: string, query?: string): string {
  const lower = (title + ' ' + (query || '')).toLowerCase();

  if (lower.includes('mcu') || lower.includes('microcontroller') || lower.includes('单片机') || lower.includes('arduino') || lower.includes('esp32') || lower.includes('stm32')) return 'microcontroller';
  if (lower.includes('sensor') || lower.includes('传感器') || lower.includes('dht') || lower.includes('bme') || lower.includes('mpu')) return 'sensor';
  if (lower.includes('resistor') || lower.includes('电阻') || lower.includes('capacitor') || lower.includes('电容') || lower.includes('inductor') || lower.includes('电感')) return 'passive';
  if (lower.includes('diode') || lower.includes('二极管') || lower.includes('transistor') || lower.includes('晶体管') || lower.includes('mosfet') || lower.includes('regulator')) return 'semiconductor';
  if (lower.includes('connector') || lower.includes('连接器') || lower.includes('header') || lower.includes('usb') || lower.includes('type-c') || lower.includes('端子')) return 'connector';
  if (lower.includes('screw') || lower.includes('螺丝') || lower.includes('螺钉') || lower.includes('bolt') || lower.includes('nut') || lower.includes('螺母') || lower.includes('washer') || lower.includes('垫圈')) return 'fastener';
  if (lower.includes('standoff') || lower.includes('铜柱') || lower.includes('spacer') || lower.includes('隔柱')) return 'standoff';
  if (lower.includes('battery') || lower.includes('电池') || lower.includes('power') || lower.includes('电源')) return 'power';
  if (lower.includes('led') || lower.includes('lcd') || lower.includes('display') || lower.includes('屏幕') || lower.includes('oled')) return 'display';
  if (lower.includes('motor') || lower.includes('电机') || lower.includes('servo') || lower.includes('stepper') || lower.includes('舵机')) return 'actuator';
  if (lower.includes('pcb') || lower.includes('protoboard') || lower.includes('面包板') || lower.includes('breadboard')) return 'pcb-material';

  return 'component';
}

// ============================================================
// 零部件 Spider 注册表（CrawlEngine 风格，可被 listSpiders / crawl 复用）
// 字段规则声明：selector（'' = 条目容器自身）+ type + transform
// ============================================================

/** Amazon 搜索结果 Spider（选择器与原 parts-scraper 完全一致） */
const AMAZON_SPIDER: SpiderConfig = {
  name: 'amazon_parts_search',
  start_urls: ['https://www.amazon.com/s?k={query}&ref=nb_sb_noss'],
  allowed_domains: ['amazon.com', 'amazon.co.uk', 'amazon.de'],
  item_selector: '[data-component-type="s-search-result"]',
  max_items: 20,
  fields: {
    title: { selector: 'h2 a span, h2 span', type: 'text', transform: 'strip' },
    url: { selector: 'h2 a', type: 'attr', attr: 'href' },
    priceWhole: { selector: '.a-price-whole', type: 'text', regex: '[0-9.]+', transform: 'float' },
    priceFraction: { selector: '.a-price-fraction', type: 'text', regex: '[0-9]+', transform: 'int' },
    imageUrl: { selector: 'img.s-image', type: 'attr', attr: 'src' },
    // 真实 Amazon DOM：评分/评价数是 <a aria-label="4.9 out of 5 stars, rating details"> / <a aria-label="43 ratings">
    // （曾用 span 选择器导致真实页面评分永远为空；span 保留以兼容旧版 DOM）
    rating: { selector: 'a[aria-label*="stars"], span[aria-label*="stars"]', type: 'attr', attr: 'aria-label', regex: '[\\d.]+', transform: 'float' },
    reviews: { selector: 'a[aria-label*="ratings"], span[aria-label*="ratings"]', type: 'attr', attr: 'aria-label', regex: '([\\d,]+)', transform: 'int' },
    asin: { selector: '', type: 'attr', attr: 'data-asin' },
    brand: { selector: '[data-testid="brand"]', type: 'text', transform: 'strip' },
  },
};

/** eBay 搜索结果 Spider（第一个 .s-item 是 "Shop on eBay" 导航项，在清洗阶段跳过） */
const EBAY_SPIDER: SpiderConfig = {
  name: 'ebay_parts_search',
  start_urls: ['https://www.ebay.com/sch/i.html?_nkw={query}&LH_BIN=1&_sop=12'],
  allowed_domains: ['ebay.com', 'ebay.co.uk', 'ebay.de'],
  item_selector: '.s-item',
  max_items: 20,
  fields: {
    title: { selector: '.s-item__title', type: 'text', transform: 'strip' },
    url: { selector: '.s-item__link', type: 'attr', attr: 'href' },
    price: { selector: '.s-item__price', type: 'text', regex: '[0-9.]+', transform: 'float' },
    imageUrl: { selector: '.s-item__image img', type: 'attr', attr: 'src' },
    rating: { selector: '.s-item__reviews-stars', type: 'attr', attr: 'aria-label', regex: '[\\d.]+', transform: 'float' },
    reviews: { selector: '.s-item__reviews-count', type: 'text', regex: '([\\d,]+)', transform: 'int' },
    seller: { selector: '.s-item__seller-info', type: 'text', transform: 'strip' },
    location: { selector: '.s-item__location', type: 'text', transform: 'strip' },
    shipping: { selector: '.s-item__shipping, .s-item__logisticsCost', type: 'text', transform: 'strip' },
    condition: { selector: '.s-item__subtitle .SECONDARY_INFO', type: 'text', transform: 'strip' },
    details: { selector: '.s-item__details .s-item__detail', type: 'list' },
  },
};

/** 平台 → Spider 配置映射 */
const PARTS_SPIDER_REGISTRY: Record<string, SpiderConfig> = {
  amazon: AMAZON_SPIDER,
  ebay: EBAY_SPIDER,
};

/** 蜘蛛注册表元信息（等价 Scrapy-mcp list_spiders 返回） */
export function getPartsSpiders(): SpiderMeta[] {
  return Object.values(PARTS_SPIDER_REGISTRY).map(s => ({
    name: s.name,
    description: s.name.includes('amazon')
      ? 'Amazon 零部件搜索结果（title/price/rating/asin）'
      : 'eBay 零部件搜索结果（title/price/seller/shipping）',
    start_urls: s.start_urls,
    item_selector: s.item_selector,
    fields: Object.keys(s.fields || {}),
  }));
}

/** 按平台获取 Spider 配置并填充真实搜索 URL */
export function buildPartsSpiderConfig(platform: 'amazon' | 'ebay', query: string): SpiderConfig {
  const config = PARTS_SPIDER_REGISTRY[platform];
  if (!config) throw new Error(`不支持的平台: ${platform}`);
  const q = encodeURIComponent(query.trim());
  return {
    ...config,
    start_urls: config.start_urls.map(u => u.replace('{query}', q).replace('{q}', q)),
  };
}

// ============================================================
// 通用抽取器：按 SpiderConfig.fields 驱动 cheerio 提取原始条目
// 等价 Scrapy-mcp 的 Spider（字段提取），返回条目字典数组
// ============================================================

export interface RawExtractedItem {
  [field: string]: unknown;
}

function applyFieldTransform(value: string, rule: { transform?: FieldRule['transform'] }): string | number {
  let out: string | number = value;
  const transforms = Array.isArray(rule.transform) ? rule.transform : rule.transform ? [rule.transform] : [];
  for (const t of transforms) {
    if (out === '') break;
    switch (t) {
      case 'strip': out = String(out).trim(); break;
      case 'lower': out = String(out).toLowerCase(); break;
      case 'upper': out = String(out).toUpperCase(); break;
      case 'float': {
        const m: RegExpMatchArray | null = String(out).match(/[\d.]+/);
        out = m ? parseFloat(m[0]) : NaN;
        break;
      }
      case 'int': {
        const m: RegExpMatchArray | null = String(out).match(/[\d,]+/);
        out = m ? parseInt(m[0].replace(/,/g, ''), 10) : NaN;
        break;
      }
      case 'absolute_url': out = String(out); break;
      case 'trim_lines': out = String(out).replace(/\s+/g, ' ').trim(); break;
    }
  }
  return out;
}

/** 提取单个条目容器内的所有字段 */
function extractItemFields(
  $: cheerio.CheerioAPI,
  $container: cheerio.Cheerio<AnyNode>,
  config: SpiderConfig,
): RawExtractedItem {
  const item: RawExtractedItem = {};
  for (const [name, rule] of Object.entries(config.fields || {})) {
    let value: string | string[] | null = null;

    if (rule.selector === '') {
      // 空选择器 = 取条目容器自身属性
      if (rule.type === 'attr' && rule.attr) value = $container.attr(rule.attr) ?? null;
      else value = $container.text() ?? null;
    } else if (rule.type === 'attr') {
      value = $container.find(rule.selector).first().attr(rule.attr ?? '') ?? null;
    } else if (rule.type === 'html') {
      value = $container.find(rule.selector).first().html() ?? null;
    } else if (rule.type === 'list' || rule.multiple) {
      const list: string[] = [];
      $container.find(rule.selector).each((_, el) => {
        const t = $(el).text().trim();
        if (t) list.push(t);
      });
      value = list;
    } else {
      value = $container.find(rule.selector).first().text() ?? null;
    }

    if (value === null) continue;
    if (typeof value === 'string' && rule.regex) {
      const m = value.match(new RegExp(rule.regex));
      value = m ? (m[1] ?? m[0]) : '';
    }
    if (Array.isArray(value)) {
      // list/multiple 数组值：逐元素 strip 后保留非空项，不做单值 transform
      const cleaned = value.map(v => v.trim()).filter(v => v !== '');
      if (cleaned.length > 0) item[name] = cleaned;
      continue;
    }
    const transformed = applyFieldTransform(value, rule);
    if (transformed !== '' && !(typeof transformed === 'number' && isNaN(transformed))) {
      item[name] = transformed;
    }
  }
  return item;
}

/**
 * 用 Spider 配置抽取 HTML 中的条目（等价 Scrapy-mcp crawl 的 Spider 阶段）
 */
export function extractWithSpider(html: string, config: SpiderConfig): RawExtractedItem[] {
  const $ = cheerio.load(html);
  const max = config.max_items ?? 100;
  const items: RawExtractedItem[] = [];

  const containerSel = config.item_selector || 'body';
  $(containerSel).slice(0, max).each((_, el) => {
    items.push(extractItemFields($, $(el), config));
  });

  return items;
}

// ============================================================
// 原始条目 → PartSource（平台特有后处理 + Pipeline 清洗语义）
// ============================================================

/** Amazon 原始条目 → PartSource */
function toAmazonPart(raw: RawExtractedItem, q: string): PartSource | null {
  const title = String(raw.title || '').trim();
  if (!title) return null;

  const href = String(raw.url || '');
  const url = href.startsWith('http') ? href : href ? `https://www.amazon.com${href}` : '';

  const whole = typeof raw.priceWhole === 'number' ? raw.priceWhole : parseFloat(String(raw.priceWhole || '0'));
  const fraction = typeof raw.priceFraction === 'number' ? raw.priceFraction : parseFloat(String(raw.priceFraction || '0'));
  const price = (isNaN(whole) ? 0 : whole) + (isNaN(fraction) ? 0 : fraction / 100);

  const stockText = String(raw.title || ''); // 搜索卡片上无法可靠判断库存，默认在售
  const inStock = !stockText.includes('currently unavailable') && !stockText.includes('out of stock');

  return {
    platform: 'amazon',
    title,
    price: isNaN(price) ? 0 : price,
    currency: 'USD',
    url,
    imageUrl: raw.imageUrl ? String(raw.imageUrl) : undefined,
    rating: typeof raw.rating === 'number' && raw.rating > 0 ? raw.rating : undefined,
    reviewCount: typeof raw.reviews === 'number' && raw.reviews > 0 ? raw.reviews : undefined,
    inStock,
    category: inferCategory(title, q),
    brand: raw.brand ? String(raw.brand) : undefined,
    sku: raw.asin ? String(raw.asin) : undefined,
    updatedAt: new Date().toISOString(),
  };
}

/** eBay 原始条目 → PartSource */
function toEbayPart(raw: RawExtractedItem, q: string): PartSource | null {
  let title = String(raw.title || '').trim();
  if (!title || title === 'Shop on eBay') return null;

  const rawHref = String(raw.url || '');
  const cleanPath = rawHref.split('?')[0];
  const url = cleanPath.startsWith('http') ? cleanPath : cleanPath ? `https://www.ebay.com${cleanPath}` : '';
  if (!url.includes('/itm/')) return null;

  const price = typeof raw.price === 'number' && !isNaN(raw.price) ? raw.price : 0;

  const itemIdMatch = url.match(/\/itm\/(\d+)/);
  const itemId = itemIdMatch ? itemIdMatch[1] : undefined;

  const details: string[] = Array.isArray(raw.details)
    ? (raw.details as string[])
    : [];

  const specs: Record<string, string> = {};
  if (raw.condition) specs['condition'] = String(raw.condition);
  if (raw.seller) specs['seller'] = String(raw.seller);
  if (raw.location) specs['sellerLocation'] = String(raw.location).replace(/^from\s+/i, '');
  if (raw.shipping) specs['shipping'] = String(raw.shipping);
  if (details.length > 0) specs['details'] = details.join('; ').substring(0, 300);

  return {
    platform: 'ebay',
    title,
    price,
    currency: 'USD',
    url,
    imageUrl: raw.imageUrl ? String(raw.imageUrl) : undefined,
    rating: typeof raw.rating === 'number' && raw.rating > 0 ? raw.rating : undefined,
    reviewCount: typeof raw.reviews === 'number' && raw.reviews > 0 ? raw.reviews : undefined,
    inStock: true,
    category: inferCategory(title, q),
    brand: raw.seller ? String(raw.seller) : undefined,
    sku: itemId,
    specs: Object.keys(specs).length > 0 ? specs : undefined,
    updatedAt: new Date().toISOString(),
  };
}

// ============================================================
// 抓取编排：firecrawl 优先 → Downloader（fetchPage）降级
// 等价原 parts-scraper 的 scrapeAmazon / scrapeEbay，降级语义不变：
//   scrapeHtml 返回 HTML → 直接用；返回 null → 裸 fetch（fetchPage）
// ============================================================

export interface CrawlerSearchOptions {
  q: string;
  platform: 'amazon' | 'ebay';
  limit?: number;
}

export interface CrawlerSearchResult {
  success: boolean;
  source: 'live' | 'fallback';
  results: PartSource[];
  error?: string;
  /** 本次是否走了 firecrawl 通道 */
  usedFirecrawl: boolean;
}

/**
 * 按 Spider 配置抓取单个搜索页（firecrawl → fetchPage 降级）
 * @returns PartSource[]；抓取/解析失败时抛错（由调用方决定兜底）
 */
async function fetchSearchPageWithSpider(
  config: SpiderConfig,
  q: string,
  limit: number,
): Promise<{ results: PartSource[]; usedFirecrawl: boolean }> {
  const searchUrl = config.start_urls[0];
  let usedFirecrawl = false;

  // 1. Firecrawl 优先（JS 渲染，反爬友好）。scrapeHtml 内部自带超时兜底，失败返回 null
  const fcHtml = await scrapeHtml(searchUrl);
  if (fcHtml !== null) {
    usedFirecrawl = true;
    const raw = extractWithSpider(fcHtml, config);
    return { results: normalizeByPlatform(config, raw, q, limit), usedFirecrawl };
  }

  // 2. 降级：Downloader（UA 轮换 + 重试 + 超时）
  const page = await fetchPage(searchUrl, { timeoutMs: 10_000, maxRetries: 1 });
  if (!page.isHtml) return { results: [], usedFirecrawl };
  const raw = extractWithSpider(page.html, config);
  return { results: normalizeByPlatform(config, raw, q, limit), usedFirecrawl };
}

/** 按平台把原始条目转 PartSource（含 Pipeline 的 drop_empty 语义） */
function normalizeByPlatform(
  config: SpiderConfig,
  rawItems: RawExtractedItem[],
  q: string,
  limit: number,
): PartSource[] {
  const isAmazon = config.name.includes('amazon');
  const parts = rawItems
    .map(raw => (isAmazon ? toAmazonPart(raw, q) : toEbayPart(raw, q)))
    .filter((p): p is PartSource => p !== null)
    .slice(0, limit);
  return parts;
}

/**
 * 零部件爬取入口（CrawlEngine 适配层）
 * 抓取成功 → source=live；失败抛错，由调用方（parts-scraper）降级本地兜底
 */
export async function searchPartsWithCrawler(options: CrawlerSearchOptions): Promise<CrawlerSearchResult> {
  const limit = Math.max(1, Math.min(options.limit ?? 20, 50));
  const q = options.q.trim();
  if (!q) throw new Error('Search query "q" is required');

  const config = buildPartsSpiderConfig(options.platform, q);
  const { results, usedFirecrawl } = await fetchSearchPageWithSpider(config, q, limit);

  if (results.length === 0) {
    throw new Error(`平台 ${options.platform} 未抓取到结果`);
  }

  return {
    success: true,
    source: 'live',
    results,
    usedFirecrawl,
  };
}
