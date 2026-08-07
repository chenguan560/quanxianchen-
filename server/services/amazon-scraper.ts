// ============================================================
// Amazon 紧固件（Threaded Fasteners）数据爬取服务
// ============================================================
// 策略：
//   1. 使用 fetch + cheerio 尝试爬取 Amazon 搜索结果
//   2. 若被反爬拦截，返回本地兜底数据
//   3. 数据格式与 BOMItem.priceSources 兼容
// ============================================================

import * as cheerio from 'cheerio';
import type { AmazonThreadResult, AmazonSearchResponse, AlternativePart, BOMItem, InstructionStep } from '../../shared/types.js';
import type { IndustrialMechComponent } from '../../shared/industrial-types.js';
import { scrapeHtml } from './firecrawl.js';

/** 搜索参数 */
export interface AmazonSearchParams {
  /** 搜索关键词，如 "M3 screw", "M4 bolt" */
  q: string;
  /** 可选的分类过滤 */
  category?: string;
  /** 结果数量限制 */
  limit?: number;
}

/**
 * 验证搜索参数是否符合 AmazonSearchParams 的 schema
 * 返回校验结果及清洗后的数据
 */
export interface ValidationResult {
  valid: boolean;
  errors: string[];
  data: AmazonSearchParams | null;
}

export function validateAmazonScraperInput(input: Record<string, unknown>): ValidationResult {
  const errors: string[] = [];

  // q: 必填，必须是非空字符串
  if (input.q === undefined || input.q === null || typeof input.q !== 'string' || (input.q as string).trim().length === 0) {
    errors.push('"q" is required and must be a non-empty search query string (e.g., "M3 screw", "M4 bolt")');
  }

  // category: 可选，但若提供则必须是字符串
  if (input.category !== undefined && input.category !== null) {
    if (typeof input.category !== 'string' || (input.category as string).trim().length === 0) {
      errors.push('"category" if provided must be a non-empty string');
    }
  }

  // limit: 可选，但若提供则必须是正整数
  if (input.limit !== undefined && input.limit !== null) {
    const limitNum = Number(input.limit);
    if (isNaN(limitNum) || !Number.isInteger(limitNum) || limitNum < 1) {
      errors.push('"limit" if provided must be a positive integer');
    }
  }

  if (errors.length > 0) {
    return { valid: false, errors, data: null };
  }

  // 返回清洗后的数据
  return {
    valid: true,
    errors: [],
    data: {
      q: (input.q as string).trim(),
      category: input.category !== undefined ? (input.category as string).trim() : undefined,
      limit: input.limit !== undefined ? Number(input.limit) : undefined,
    },
  };
}


const USER_AGENTS = [
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36',
  'Mozilla/5.0 (Macintosh; Intel Mac OS X 14_6) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/18.0 Safari/605.1.15',
];

function randomUA(): string {
  return USER_AGENTS[Math.floor(Math.random() * USER_AGENTS.length)];
}

/**
 * 用 cheerio 解析 Amazon 搜索结果页 HTML（firecrawl 与裸 fetch 共用，选择器与改造前一致）
 */
function parseAmazonSearchResults($: cheerio.CheerioAPI, limit: number): AmazonThreadResult[] {
  const results: AmazonThreadResult[] = [];

  // Amazon 搜索结果容器选择器（较稳定）
  const items = $('[data-component-type="s-search-result"]').slice(0, limit);

  if (items.length === 0) {
    // 降级：使用更通用的选择器
    $('.s-result-item').slice(0, limit).each((_, el) => {
      const result = parseAmazonItem($, el);
      if (result) results.push(result);
    });
  } else {
    items.each((_, el) => {
      const result = parseAmazonItem($, el);
      if (result) results.push(result);
    });
  }

  return results;
}

/**
 * 尝试通过 Amazon 实时爬取搜索结果
 */
async function scrapeAmazonLive(params: AmazonSearchParams): Promise<AmazonThreadResult[]> {
  const { q, limit = 20 } = params;
  const searchUrl = `https://www.amazon.com/s?k=${encodeURIComponent(q)}&ref=nb_sb_noss`;

  // Firecrawl 优先：启用且抓取成功时直接用其 HTML 走现有解析逻辑。
  // scrapeHtml 内部自带 FIRECRAWL_TIMEOUT_MS（默认 20s）兜底，不套用下方 8s 短超时；
  // 返回 null（未启用/失败）时走原有裸 fetch 路径，现状行为完全保留。
  const fcHtml = await scrapeHtml(searchUrl);
  if (fcHtml !== null) {
    return parseAmazonSearchResults(cheerio.load(fcHtml), limit);
  }

  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 8000);

  try {
    const res = await fetch(searchUrl, {
      signal: controller.signal,
      headers: {
        'User-Agent': randomUA(),
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.5',
        'Accept-Encoding': 'gzip, deflate, br',
        'DNT': '1',
        'Connection': 'keep-alive',
        'Upgrade-Insecure-Requests': '1',
        'Sec-Fetch-Dest': 'document',
        'Sec-Fetch-Mode': 'navigate',
        'Sec-Fetch-Site': 'none',
        'Sec-Fetch-User': '?1',
      },
    });

    if (!res.ok) {
      throw new Error(`Amazon returned status ${res.status}`);
    }

    const html = await res.text();
    return parseAmazonSearchResults(cheerio.load(html), limit);
  } catch (err: any) {
    if (err.name === 'AbortError') {
      throw new Error('Amazon search request timed out');
    }
    throw err;
  } finally {
    clearTimeout(timeout);
  }
}

function parseAmazonItem($: cheerio.CheerioAPI, el: any): AmazonThreadResult | null {
  const $el = $(el);

  // --- Title ---
  // New layout: <a class="a-link-normal s-line-clamp-2 ..."><h2 ...>Title</h2></a>
  const h2El = $el.find('h2').first();
  const title = h2El.text().trim() || h2El.attr('aria-label')?.trim() || '';
  if (!title) return null;

  // --- URL & ASIN ---
  // Product link is the h2's parent <a> (older layout: h2 > a); fall back to any /dp/ link, then ASIN
  const asin = $el.attr('data-asin') || undefined;
  let href = h2El.parent('a').attr('href') || $el.find('a[href*="/dp/"], a[href*="/product/"]').first().attr('href') || '';
  if (!href && asin) href = `/dp/${asin}`;
  const url = href.startsWith('http') ? href : `https://www.amazon.com${href}`;

  // --- Price ---
  const wholePrice = $el.find('.a-price-whole').first().text().replace(/[^0-9.]/g, '');
  const fractionPrice = $el.find('.a-price-fraction').first().text().replace(/[^0-9]/g, '');
  const price = parseFloat(wholePrice) + (fractionPrice ? parseFloat(fractionPrice) / 100 : 0);

  // --- Rating ---
  // Rating element is <a aria-label="4.9 out of 5 stars, rating details">, not limited to span
  const ratingText = $el.find('[aria-label*="stars"]').first().attr('aria-label') || '';
  const rating = parseFloat(ratingText.match(/[\d.]+/)?.[0] || '0');

  // --- Review count ---
  const reviewText = $el.find('[aria-label*="ratings"]').first().attr('aria-label') || '';
  const reviewCount = parseInt(reviewText.replace(/[^0-9]/g, ''), 10) || undefined;

  // --- Image ---
  const imgEl = $el.find('img.s-image').first();
  const imageUrl = imgEl.attr('src') || undefined;

  // --- Stock ---
  const stockText = $el.text().toLowerCase();
  const inStock = !stockText.includes('currently unavailable')
    && !stockText.includes('out of stock');

  // --- Brand ---
  const brand = $el.find('[data-testid="brand"]').first().text().trim() || undefined;
  // --- Category ---
  const category = inferCategory(title);

  return {
    title,
    price: isNaN(price) ? 0 : price,
    currency: 'USD',
    url,
    imageUrl,
    rating: rating > 0 ? rating : undefined,
    reviewCount,
    inStock,
    category,
    brand,
    asin,
  };
}

function extractASIN(url: string): string | undefined {
  const match = url.match(/\/(?:dp|product)\/([A-Z0-9]{10})/);
  return match?.[1];
}

function inferCategory(title: string): string {
  const lower = title.toLowerCase();
  if (lower.includes('bolt')) return 'bolt';
  if (lower.includes('screw') || lower.includes('螺丝') || lower.includes('螺钉')) return 'screw';
  if (lower.includes('nut') || lower.includes('螺母')) return 'nut';
  if (lower.includes('washer') || lower.includes('垫圈') || lower.includes('垫片')) return 'washer';
  if (lower.includes('standoff') || lower.includes('铜柱') || lower.includes('螺柱')) return 'standoff';
  if (lower.includes('spacer') || lower.includes('隔柱')) return 'spacer';
  return 'fastener';
}

// ============================================================
// 本地兜底数据 —— 常用紧固件尺寸与类型全覆盖
// ============================================================

const FALLBACK_FASTENERS: AmazonThreadResult[] = [
  // ---- M2 系列 ----
  { title: 'M2 x 6mm Phillips Pan Head Screw (100-pack)', price: 5.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8K9L', category: 'screw', inStock: true, rating: 4.5, reviewCount: 234 },
  { title: 'M2 x 10mm Phillips Pan Head Screw (100-pack)', price: 6.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8K9M', category: 'screw', inStock: true, rating: 4.4, reviewCount: 189 },
  { title: 'M2 x 12mm Phillips Pan Head Screw (100-pack)', price: 7.49, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8K9N', category: 'screw', inStock: true, rating: 4.3, reviewCount: 156 },
  { title: 'M2 Hex Nut (100-pack)', price: 4.49, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8K9P', category: 'nut', inStock: true, rating: 4.6, reviewCount: 312 },
  { title: 'M2 Flat Washer (100-pack)', price: 3.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8K9Q', category: 'washer', inStock: true, rating: 4.5, reviewCount: 178 },
  { title: 'M2 x 6mm Hex Standoff Female-Female Brass (10-pack)', price: 6.49, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8K9R', category: 'standoff', inStock: true, rating: 4.4, reviewCount: 98 },

  // ---- M2.5 系列 ----
  { title: 'M2.5 x 6mm Phillips Pan Head Screw (100-pack)', price: 6.49, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8K9S', category: 'screw', inStock: true, rating: 4.5, reviewCount: 201 },
  { title: 'M2.5 x 10mm Phillips Pan Head Screw (100-pack)', price: 7.49, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8K9T', category: 'screw', inStock: true, rating: 4.4, reviewCount: 167 },
  { title: 'M2.5 Hex Nut (100-pack)', price: 4.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8K9U', category: 'nut', inStock: true, rating: 4.6, reviewCount: 245 },
  { title: 'M2.5 Flat Washer (100-pack)', price: 4.49, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8K9V', category: 'washer', inStock: true, rating: 4.5, reviewCount: 134 },

  // ---- M3 系列 ----
  { title: 'M3 x 6mm Phillips Pan Head Screw (100-pack)', price: 6.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8K9W', category: 'screw', inStock: true, rating: 4.6, reviewCount: 456 },
  { title: 'M3 x 8mm Phillips Pan Head Screw (100-pack)', price: 7.49, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8K9X', category: 'screw', inStock: true, rating: 4.5, reviewCount: 389 },
  { title: 'M3 x 10mm Phillips Pan Head Screw (100-pack)', price: 7.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8K9Y', category: 'screw', inStock: true, rating: 4.5, reviewCount: 412 },
  { title: 'M3 x 12mm Phillips Pan Head Screw (100-pack)', price: 8.49, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8K9Z', category: 'screw', inStock: true, rating: 4.4, reviewCount: 267 },
  { title: 'M3 x 16mm Phillips Pan Head Screw (100-pack)', price: 9.49, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KA0', category: 'screw', inStock: true, rating: 4.3, reviewCount: 198 },
  { title: 'M3 x 20mm Phillips Pan Head Screw (100-pack)', price: 9.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KA1', category: 'screw', inStock: true, rating: 4.4, reviewCount: 223 },
  { title: 'M3 x 25mm Phillips Pan Head Screw (100-pack)', price: 10.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KA2', category: 'screw', inStock: true, rating: 4.2, reviewCount: 145 },
  { title: 'M3 Hex Nut (100-pack)', price: 4.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KA3', category: 'nut', inStock: true, rating: 4.7, reviewCount: 567 },
  { title: 'M3 Nylon Lock Nut (100-pack)', price: 5.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KA4', category: 'nut', inStock: true, rating: 4.6, reviewCount: 345 },
  { title: 'M3 Flat Washer (100-pack)', price: 4.49, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KA5', category: 'washer', inStock: true, rating: 4.6, reviewCount: 423 },
  { title: 'M3 Spring Washer (100-pack)', price: 4.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KA6', category: 'washer', inStock: true, rating: 4.5, reviewCount: 267 },
  { title: 'M3 x 6mm Hex Standoff Female-Female Brass (10-pack)', price: 6.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KA7', category: 'standoff', inStock: true, rating: 4.5, reviewCount: 334 },
  { title: 'M3 x 10mm Hex Standoff Female-Female Brass (10-pack)', price: 7.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KA8', category: 'standoff', inStock: true, rating: 4.4, reviewCount: 289 },
  { title: 'M3 x 15mm Hex Standoff Female-Female Brass (10-pack)', price: 8.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KA9', category: 'standoff', inStock: true, rating: 4.3, reviewCount: 156 },

  // ---- M4 系列 ----
  { title: 'M4 x 10mm Phillips Pan Head Screw (100-pack)', price: 8.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KB0', category: 'screw', inStock: true, rating: 4.5, reviewCount: 345 },
  { title: 'M4 x 12mm Phillips Pan Head Screw (100-pack)', price: 9.49, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KB1', category: 'screw', inStock: true, rating: 4.4, reviewCount: 278 },
  { title: 'M4 x 16mm Phillips Pan Head Screw (100-pack)', price: 9.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KB2', category: 'screw', inStock: true, rating: 4.5, reviewCount: 312 },
  { title: 'M4 x 20mm Phillips Pan Head Screw (100-pack)', price: 10.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KB3', category: 'screw', inStock: true, rating: 4.4, reviewCount: 256 },
  { title: 'M4 x 30mm Phillips Pan Head Screw (100-pack)', price: 11.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KB4', category: 'screw', inStock: true, rating: 4.3, reviewCount: 178 },
  { title: 'M4 Hex Nut (100-pack)', price: 5.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KB5', category: 'nut', inStock: true, rating: 4.6, reviewCount: 445 },
  { title: 'M4 Flat Washer (100-pack)', price: 4.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KB6', category: 'washer', inStock: true, rating: 4.5, reviewCount: 389 },
  { title: 'M4 Spring Washer (100-pack)', price: 5.49, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KB7', category: 'washer', inStock: true, rating: 4.4, reviewCount: 234 },

  // ---- M5 系列 ----
  { title: 'M5 x 10mm Phillips Pan Head Screw (100-pack)', price: 9.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KB8', category: 'screw', inStock: true, rating: 4.4, reviewCount: 223 },
  { title: 'M5 x 16mm Phillips Pan Head Screw (100-pack)', price: 10.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KB9', category: 'screw', inStock: true, rating: 4.5, reviewCount: 267 },
  { title: 'M5 x 20mm Phillips Pan Head Screw (100-pack)', price: 11.49, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KC0', category: 'screw', inStock: true, rating: 4.3, reviewCount: 189 },
  { title: 'M5 Hex Nut (100-pack)', price: 6.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KC1', category: 'nut', inStock: true, rating: 4.6, reviewCount: 378 },
  { title: 'M5 Flat Washer (100-pack)', price: 5.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KC2', category: 'washer', inStock: true, rating: 4.5, reviewCount: 345 },

  // ---- M6 系列 ----
  { title: 'M6 x 12mm Hex Bolt (50-pack)', price: 11.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KC3', category: 'bolt', inStock: true, rating: 4.5, reviewCount: 456 },
  { title: 'M6 x 20mm Hex Bolt (50-pack)', price: 12.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KC4', category: 'bolt', inStock: true, rating: 4.4, reviewCount: 389 },
  { title: 'M6 x 30mm Hex Bolt (50-pack)', price: 14.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KC5', category: 'bolt', inStock: true, rating: 4.3, reviewCount: 312 },
  { title: 'M6 Hex Nut (100-pack)', price: 7.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KC6', category: 'nut', inStock: true, rating: 4.7, reviewCount: 523 },
  { title: 'M6 Flat Washer (100-pack)', price: 6.49, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KC7', category: 'washer', inStock: true, rating: 4.6, reviewCount: 434 },

  // ---- M8 系列 ----
  { title: 'M8 x 20mm Hex Bolt (50-pack)', price: 14.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KC8', category: 'bolt', inStock: true, rating: 4.4, reviewCount: 267 },
  { title: 'M8 x 30mm Hex Bolt (50-pack)', price: 16.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KC9', category: 'bolt', inStock: true, rating: 4.3, reviewCount: 245 },
  { title: 'M8 x 40mm Hex Bolt (50-pack)', price: 18.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KD0', category: 'bolt', inStock: true, rating: 4.2, reviewCount: 189 },
  { title: 'M8 Hex Nut (100-pack)', price: 8.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KD1', category: 'nut', inStock: true, rating: 4.6, reviewCount: 456 },
  { title: 'M8 Flat Washer (100-pack)', price: 7.49, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KD2', category: 'washer', inStock: true, rating: 4.5, reviewCount: 389 },

  // ---- 通用套件 ----
  { title: 'M3 M4 M5 Hex Standoff Kit Female-Female Brass (120-pack)', price: 14.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KD3', category: 'standoff', inStock: true, rating: 4.6, reviewCount: 678 },
  { title: 'M2 M2.5 M3 Nylon Washer Assortment Kit (300-pack)', price: 9.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KD4', category: 'washer', inStock: true, rating: 4.5, reviewCount: 567 },
  { title: 'M3 M4 M5 Screw Assortment Kit Stainless Steel (580-pack)', price: 19.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KD5', category: 'screw', inStock: true, rating: 4.7, reviewCount: 1234 },
  { title: 'M3 Nylon Hex Standoff Male-Female PCB Spacer (50-pack)', price: 8.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KD6', category: 'standoff', inStock: true, rating: 4.4, reviewCount: 345 },
  { title: 'M2 M2.5 M3 Brass Embedded Insert Nut for 3D Printing (100-pack)', price: 12.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D3Y8KD7', category: 'nut', inStock: true, rating: 4.6, reviewCount: 890 },
];

/**
 * 主入口：搜索 Amazon 紧固件
 * - 先尝试实时爬取
 * - 失败后回退到本地兜底数据
 */
export async function searchAmazonThreads(params: AmazonSearchParams): Promise<AmazonSearchResponse> {
  const { q, limit = 20 } = params;

  // 1. 尝试实时爬取
  try {
    const liveResults = await scrapeAmazonLive(params);
    if (liveResults.length > 0) {
      return {
        success: true,
        query: q,
        results: liveResults.slice(0, limit),
        source: 'live',
      };
    }
  } catch (err: any) {
    console.error(`[AmazonScraper] Live scrape failed for "${q}": ${err.message}. Falling back.`);
  }

  // 2. 回退到兜底数据
  const lowerQ = q.toLowerCase();
  const keywords = lowerQ.split(/\s+/).filter(k => k.length > 0);

  const matched = FALLBACK_FASTENERS.filter(item => {
    const lowerTitle = item.title.toLowerCase();
    // 至少匹配一个关键词
    return keywords.some(k => {
      // 尺寸匹配（如 "m3"）
      if (k.match(/^m\d+(\.\d+)?$/) && lowerTitle.includes(k)) return true;
      // 类型匹配
      if (['screw', 'bolt', 'nut', 'washer', 'standoff', 'spacer'].includes(k) && item.category === k) return true;
      // 通用文本匹配
      return lowerTitle.includes(k);
    });
  });

  // 如果没匹配到，返回前 limit 条
  const matched_or_fallback = matched.length > 0 ? matched : FALLBACK_FASTENERS.slice(0, limit);

  // 注入占位图 —— 兜底数据不包含 imageUrl，为每项生成兼容链接
  const results = matched_or_fallback.slice(0, limit).map(item => ({
    ...item,
    imageUrl: item.imageUrl || getFallbackImageUrl(item),
  }));

  const noRelevantMatch = matched.length === 0;
  return {
    success: true,
    query: q,
    results,
    source: 'fallback',
    ...(noRelevantMatch ? { error: 'No relevant products found for this query' } : {}),
  };
}

/**
 * 生成内联 SVG 占位图（data URI）
 * - 不依赖任何外部图片服务（placehold.co 等外部占位服务稳定性差，离线即挂），100% 可显示
 * - 浅灰底 + 深灰文字，最多两行（每行最多 12 字符，超长加省略号）
 */
export function getSvgPlaceholder(text: string): string {
  const clean = (text || 'No Image')
    .replace(/[<>"&]/g, ' ')   // 去除 XML 特殊字符，防止破坏 SVG 结构
    .trim() || 'No Image';
  // 按 12 字符断行，最多两行
  const lines: string[] = [];
  let remaining = clean;
  while (remaining.length > 0 && lines.length < 2) {
    lines.push(remaining.substring(0, 12));
    remaining = remaining.substring(12);
  }
  if (remaining.length > 0) lines[lines.length - 1] += '…';

  const fontSize = 15;
  const yStart = lines.length === 1 ? 105 : 88;
  const textNodes = lines
    .map((line, i) =>
      `<text x="100" y="${yStart + i * 26}" font-family="Arial, Helvetica, sans-serif" font-size="${fontSize}" fill="#64748b" text-anchor="middle">${line}</text>`,
    )
    .join('');
  const svg =
    `<svg xmlns="http://www.w3.org/2000/svg" width="200" height="200" viewBox="0 0 200 200">` +
    `<rect width="200" height="200" rx="8" fill="#eef2f7"/>` +
    `<rect x="8" y="8" width="184" height="184" rx="6" fill="none" stroke="#dbe3ee" stroke-width="1.5"/>` +
    textNodes +
    `</svg>`;
  return `data:image/svg+xml,${encodeURIComponent(svg)}`;
}

/**
 * 为兜底数据生成占位图（内联 SVG data URI，不依赖外部占位服务）
 */
function getFallbackImageUrl(item: AmazonThreadResult): string {
  // 提取简短有意义的标签（取标题前 4 个有意义片段）
  const label = item.title
    .replace(/\(.*?\)/g, '')          // 去掉括号包装数（如 "(100-pack)"）
    .replace(/\[.*?\]/g, '')          // 去掉方括号
    .trim()
    .split(/\s+/)
    .slice(0, 4)
    .join(' ')
    .substring(0, 28);
  return getSvgPlaceholder(label);
}

/** 获取所有可用的分类 */
export function getCategories(): string[] {
  return ['screw', 'bolt', 'nut', 'washer', 'standoff', 'spacer', 'fastener'];
}

// ============================================================
// 通用产品搜索（不限于紧固件）
// ============================================================

/** 电子元器件/开发板品类兜底数据 */
const FALLBACK_ELECTRONICS: AmazonThreadResult[] = [
  // ---- Development Boards ----
  { title: 'ESP32 Development Board WiFi Bluetooth Dual Core (2-pack)', price: 14.99, currency: 'USD', url: 'https://www.amazon.com/dp/B08D5YDX7G', category: 'dev-board', inStock: true, rating: 4.6, reviewCount: 2341, brand: 'ESP32' },
  { title: 'ESP32-WROOM-32 ESP-32S Development Board (3-pack)', price: 18.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07ZJ5W2LF', category: 'dev-board', inStock: true, rating: 4.5, reviewCount: 1876, brand: 'ESP32' },
  { title: 'ESP32-CAM WiFi Bluetooth Camera Module OV2640', price: 9.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07WJ5LJ2S', category: 'dev-board', inStock: true, rating: 4.3, reviewCount: 1567, brand: 'ESP32' },
  { title: 'ESP8266 NodeMCU CP2102 ESP-12E Development Board (3-pack)', price: 12.99, currency: 'USD', url: 'https://www.amazon.com/dp/B081CSJV2V', category: 'dev-board', inStock: true, rating: 4.5, reviewCount: 3456, brand: 'ESP8266' },
  { title: 'ESP8266 ESP-01S WiFi Module (5-pack)', price: 8.99, currency: 'USD', url: 'https://www.amazon.com/dp/B08R6D7YVX', category: 'dev-board', inStock: true, rating: 4.4, reviewCount: 2890, brand: 'ESP8266' },
  { title: 'Arduino Uno R3 ATmega328P Development Board (with USB Cable)', price: 23.99, currency: 'USD', url: 'https://www.amazon.com/dp/B008GRTSV6', category: 'dev-board', inStock: true, rating: 4.7, reviewCount: 5678, brand: 'Arduino' },
  { title: 'Arduino Nano V3.0 ATmega328P Mini USB Board (3-pack)', price: 15.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07G99NNXL', category: 'dev-board', inStock: true, rating: 4.5, reviewCount: 4321, brand: 'Arduino' },
  { title: 'STM32F103C8T6 ARM STM32 Minimum System Development Board (Blue Pill)', price: 6.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07BNX9T1S', category: 'dev-board', inStock: true, rating: 4.3, reviewCount: 1123, brand: 'STM32' },
  { title: 'STM32F407VET6 ARM Cortex-M4 Development Board', price: 24.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07J5W2LFX', category: 'dev-board', inStock: true, rating: 4.4, reviewCount: 876, brand: 'STM32' },
  { title: 'Raspberry Pi Pico RP2040 Microcontroller Board (2-pack)', price: 9.99, currency: 'USD', url: 'https://www.amazon.com/dp/B09K7K7S3L', category: 'dev-board', inStock: true, rating: 4.6, reviewCount: 1987, brand: 'Raspberry Pi' },
  { title: 'Raspberry Pi 5 8GB Starter Kit with Official Case and Power Supply', price: 89.99, currency: 'USD', url: 'https://www.amazon.com/dp/B0CT7TGY66', category: 'dev-board', inStock: true, rating: 4.7, reviewCount: 3456, brand: 'Raspberry Pi' },
  { title: 'Raspberry Pi 4 Model B 4GB Single Board Computer', price: 55.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07TC2BK1X', category: 'dev-board', inStock: true, rating: 4.7, reviewCount: 6789, brand: 'Raspberry Pi' },
  { title: 'FPGA Altera Cyclone IV EP4CE6E22C8N Development Board with USB Blaster', price: 29.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07K33LXNZ', category: 'dev-board', inStock: true, rating: 4.2, reviewCount: 345, brand: 'FPGA' },
  { title: 'Xilinx Spartan-6 FPGA Development Board LX16 with USB Download Cable', price: 49.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07GRY5LXN', category: 'dev-board', inStock: true, rating: 4.1, reviewCount: 234, brand: 'FPGA' },

  // ---- Programmers / Debuggers ----
  { title: 'ST-Link V2 STM8 STM32 Programmer Emulator Debugger', price: 8.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07BK6Y8Y9', category: 'programmer', inStock: true, rating: 4.4, reviewCount: 2345, brand: 'ST-Link' },
  { title: 'J-Link EDU Mini ARM Debugger Programmer', price: 19.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07J4K4T79', category: 'programmer', inStock: true, rating: 4.5, reviewCount: 567, brand: 'SEGGER' },
  { title: 'FTDI FT232RL USB to TTL Serial Adapter Module (5-pack)', price: 11.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07BBPX8B3', category: 'programmer', inStock: true, rating: 4.5, reviewCount: 3456, brand: 'FTDI' },
  { title: 'ESP-Prog JTAG Programmer Debugger for ESP32', price: 12.99, currency: 'USD', url: 'https://www.amazon.com/dp/B08D5YGS78', category: 'programmer', inStock: true, rating: 4.3, reviewCount: 456, brand: 'Espressif' },
  { title: 'USB UART CP2102 Serial Converter Module (6-pack)', price: 9.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WLL', category: 'programmer', inStock: true, rating: 4.4, reviewCount: 2789, brand: 'CP2102' },
  { title: 'CH340G USB to UART Serial Converter Module (5-pack)', price: 7.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WLZ', category: 'programmer', inStock: true, rating: 4.3, reviewCount: 1987, brand: 'CH340' },
  { title: 'PL2303 USB to TTL Serial Adapter Module (3-pack)', price: 8.49, currency: 'USD', url: 'https://www.amazon.com/dp/B08D5YGT89', category: 'programmer', inStock: true, rating: 4.2, reviewCount: 1234, brand: 'Prolific' },

  // ---- Electronic Components ----
  { title: 'Resistor Kit 1/4W 1% 30 Values 600pcs Assortment', price: 9.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07Q1YGRSJ', category: 'component', inStock: true, rating: 4.6, reviewCount: 4567, brand: 'ElectroCookie' },
  { title: 'Ceramic Capacitor Kit 50V 20pF-100nF 20 Values 400pcs', price: 8.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07T2YHRDK', category: 'component', inStock: true, rating: 4.5, reviewCount: 2345, brand: 'BOJACK' },
  { title: 'Electrolytic Capacitor Kit 10V-50V 24 Values 240pcs', price: 12.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07Q1YGRTL', category: 'component', inStock: true, rating: 4.4, reviewCount: 1876, brand: 'BOJACK' },
  { title: 'LED Assortment Kit 5mm 10 Colors 200pcs with Resistors', price: 11.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07PNT4Y7W', category: 'component', inStock: true, rating: 4.6, reviewCount: 3456, brand: 'Chanzon' },
  { title: 'SMD LED Kit 0805 12 Values 600pcs Assorted', price: 8.99, currency: 'USD', url: 'https://www.amazon.com/dp/B08D5YGS89', category: 'component', inStock: true, rating: 4.4, reviewCount: 1234, brand: 'Chanzon' },
  { title: '2N2222 NPN Transistor Assortment (100-pack)', price: 6.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WLM', category: 'component', inStock: true, rating: 4.5, reviewCount: 2345, brand: 'BOJACK' },
  { title: 'IRF520 MOSFET Driver Module for Arduino (5-pack)', price: 8.49, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WLN', category: 'component', inStock: true, rating: 4.4, reviewCount: 1678, brand: 'HiLetgo' },
  { title: 'IRLZ44N N-Channel MOSFET TO-220 (10-pack)', price: 9.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WLP', category: 'component', inStock: true, rating: 4.5, reviewCount: 1890, brand: 'BOJACK' },
  { title: 'DHT22 Digital Temperature and Humidity Sensor Module', price: 8.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WLQ', category: 'sensor', inStock: true, rating: 4.5, reviewCount: 3456, brand: 'AOSONG' },
  { title: 'HC-SR04 Ultrasonic Distance Sensor Module (5-pack)', price: 9.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WLR', category: 'sensor', inStock: true, rating: 4.5, reviewCount: 5678, brand: 'HiLetgo' },
  { title: 'BMP280 Barometric Pressure Temperature Sensor Module (3-pack)', price: 7.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WLS', category: 'sensor', inStock: true, rating: 4.3, reviewCount: 1234, brand: 'Bosch' },
  { title: 'MPU6050 6-Axis Gyroscope Accelerometer Module (3-pack)', price: 8.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WLT', category: 'sensor', inStock: true, rating: 4.4, reviewCount: 2345, brand: 'InvenSense' },
  { title: 'HC-SR501 PIR Infrared Motion Sensor Module (5-pack)', price: 7.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WLU', category: 'sensor', inStock: true, rating: 4.3, reviewCount: 3456, brand: 'HiLetgo' },
  { title: 'BME280 Temperature Humidity Pressure Sensor Module', price: 9.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WLV', category: 'sensor', inStock: true, rating: 4.5, reviewCount: 1678, brand: 'Bosch' },
  { title: 'DS18B20 Temperature Sensor Stainless Steel Probe (5-pack)', price: 8.49, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WLW', category: 'sensor', inStock: true, rating: 4.6, reviewCount: 4567, brand: 'Dallas' },

  // ---- IoT Hardware ----
  { title: '2-Channel Relay Module Optocoupler 5V (5-pack)', price: 9.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WLX', category: 'iot', inStock: true, rating: 4.5, reviewCount: 4567, brand: 'HiLetgo' },
  { title: '4-Channel Relay Module 5V with Optocoupler (3-pack)', price: 12.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WLY', category: 'iot', inStock: true, rating: 4.4, reviewCount: 3456, brand: 'SainSmart' },
  { title: '8-Channel Relay Module 5V Optocoupler', price: 14.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WLZ', category: 'iot', inStock: true, rating: 4.4, reviewCount: 2345, brand: 'SainSmart' },
  { title: 'ESP32-CAM WiFi Bluetooth Camera Module OV2640 with FTDI Adapter', price: 13.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07WJ5LJ2T', category: 'iot', inStock: true, rating: 4.3, reviewCount: 1876, brand: 'ESP32' },
  { title: 'LoRa SX1278 433MHz Wireless Module (3-pack)', price: 12.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WM0', category: 'iot', inStock: true, rating: 4.3, reviewCount: 1456, brand: 'Ai-Thinker' },
  { title: 'LoRa SX1276 868MHz RF Module for Arduino', price: 11.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WM1', category: 'iot', inStock: true, rating: 4.2, reviewCount: 987, brand: 'HopeRF' },
  { title: '0.96 Inch OLED Display 128x64 I2C SSD1306 (5-pack)', price: 11.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WM2', category: 'display', inStock: true, rating: 4.6, reviewCount: 4567, brand: 'HiLetgo' },
  { title: '1.3 Inch OLED Display 128x64 SH1106 I2C (3-pack)', price: 13.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WM3', category: 'display', inStock: true, rating: 4.5, reviewCount: 2345, brand: 'Waveshare' },
  { title: '2.8 Inch TFT LCD Touch Screen Display SPI 240x320 for Arduino', price: 14.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WM4', category: 'display', inStock: true, rating: 4.3, reviewCount: 1567, brand: 'MCU Friend' },
  { title: 'Breadboard 830 Tie Points Solderless Test PCB (5-pack)', price: 12.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WM5', category: 'prototyping', inStock: true, rating: 4.7, reviewCount: 6789, brand: 'Elenco' },
  { title: 'Breadboard 400 Tie Points Half Size (10-pack)', price: 14.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WM6', category: 'prototyping', inStock: true, rating: 4.6, reviewCount: 5678, brand: 'Elenco' },
  { title: 'Jumper Wire Kit Male-to-Male Male-to-Female Female-to-Female 120pcs', price: 7.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WM7', category: 'prototyping', inStock: true, rating: 4.6, reviewCount: 7890, brand: 'HiLetgo' },
  { title: 'Dupont Jumper Wire 40-pin Ribbon Cable Male-Female (10-pack)', price: 6.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WM8', category: 'prototyping', inStock: true, rating: 4.5, reviewCount: 4567, brand: 'KOOKYE' },
  { title: 'NRF24L01 2.4GHz Wireless Transceiver Module (5-pack)', price: 8.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WM9', category: 'iot', inStock: true, rating: 4.4, reviewCount: 3456, brand: 'HiLetgo' },
  { title: 'RFID RC522 Card Reader Module with S50 Key Card (5-pack)', price: 8.49, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WMA', category: 'iot', inStock: true, rating: 4.4, reviewCount: 2345, brand: 'SunFounder' },

  // ---- PCBA Tools ----
  { title: 'Soldering Iron Kit 60W Adjustable Temperature with Stand', price: 29.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WMB', category: 'tool', inStock: true, rating: 4.5, reviewCount: 6789, brand: 'Weller' },
  { title: 'TS100 Soldering Iron USB-C Portable 65W', price: 59.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WMC', category: 'tool', inStock: true, rating: 4.6, reviewCount: 3456, brand: 'Miniware' },
  { title: 'Digital Multimeter Auto-Ranging TRMS 6000 Counts', price: 34.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WMD', category: 'tool', inStock: true, rating: 4.6, reviewCount: 4567, brand: 'Fluke' },
  { title: 'ANENG Digital Multimeter DT9205A 2000 Counts', price: 14.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WME', category: 'tool', inStock: true, rating: 4.4, reviewCount: 5678, brand: 'ANENG' },
  { title: 'DSO150 Digital Storage Oscilloscope Mini Portable 1MHz', price: 39.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WMF', category: 'tool', inStock: true, rating: 4.2, reviewCount: 1234, brand: 'FNIRSI' },
  { title: 'DSO138 Digital Oscilloscope Kit 1MHz DIY Oscilloscope', price: 27.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WMG', category: 'tool', inStock: true, rating: 4.1, reviewCount: 987, brand: 'JYE Tech' },
  { title: 'Adjustable DC Power Supply 30V 10A 300W Lab Bench', price: 89.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WMH', category: 'tool', inStock: true, rating: 4.5, reviewCount: 2345, brand: 'KORAD' },
  { title: 'Mini Adjustable DC Power Supply 30V 5A 150W', price: 54.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WMI', category: 'tool', inStock: true, rating: 4.4, reviewCount: 1876, brand: 'KORAD' },
  { title: 'Hot Air Rework Station 858D 700W Digital SMD Soldering', price: 49.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WMJ', category: 'tool', inStock: true, rating: 4.4, reviewCount: 3456, brand: 'YIHUA' },
  { title: 'Soldering Station 937D 60W Adjustable Digital', price: 39.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WMK', category: 'tool', inStock: true, rating: 4.5, reviewCount: 4567, brand: 'YIHUA' },
  { title: 'Desoldering Pump Solder Sucker Vacuum (2-pack)', price: 6.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WML', category: 'tool', inStock: true, rating: 4.4, reviewCount: 3456, brand: 'WGGE' },
  { title: 'Soldering Wire 63/37 Rosin Core 0.8mm 100g', price: 12.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WMM', category: 'tool', inStock: true, rating: 4.6, reviewCount: 5678, brand: 'Kester' },

  // ---- Networking / Edge ----
  { title: 'Raspberry Pi 5 8GB Starter Kit with Official Case 27W PSU', price: 99.99, currency: 'USD', url: 'https://www.amazon.com/dp/B0CT7TGY77', category: 'edge', inStock: true, rating: 4.7, reviewCount: 2345, brand: 'Raspberry Pi' },
  { title: 'Raspberry Pi 4 Model B 8GB Single Board Computer', price: 65.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07TC2BK1Y', category: 'edge', inStock: true, rating: 4.7, reviewCount: 5678, brand: 'Raspberry Pi' },
  { title: 'NVIDIA Jetson Nano Developer Kit B01 4GB', price: 199.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07P6H8ZNY', category: 'edge', inStock: true, rating: 4.5, reviewCount: 1234, brand: 'NVIDIA' },
  { title: 'Intel NUC 11 NUC11ATKC4 Mini PC Atom x6413E', price: 299.99, currency: 'USD', url: 'https://www.amazon.com/dp/B09K7K7S4L', category: 'edge', inStock: true, rating: 4.4, reviewCount: 567, brand: 'Intel' },
  { title: 'TP-Link AC1200 WiFi Router Archer A6 Dual Band', price: 39.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WMN', category: 'networking', inStock: true, rating: 4.5, reviewCount: 6789, brand: 'TP-Link' },
  { title: 'USB WiFi Adapter AC1200 Dual Band for Raspberry Pi', price: 14.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WMO', category: 'networking', inStock: true, rating: 4.4, reviewCount: 3456, brand: 'TP-Link' },
  { title: 'Ethernet Shield W5100 for Arduino Uno/Mega', price: 12.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WMP', category: 'networking', inStock: true, rating: 4.3, reviewCount: 2345, brand: 'WIZnet' },
  { title: 'SIM800L GSM GPRS Module Quad-band with Antenna (3-pack)', price: 12.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WMQ', category: 'iot', inStock: true, rating: 4.2, reviewCount: 1890, brand: 'SIMCom' },
  { title: 'SIM7000E NB-IoT/LTE/GPRS Module for IoT Edge', price: 19.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WMR', category: 'iot', inStock: true, rating: 4.1, reviewCount: 678, brand: 'SIMCom' },

  // ---- Power / Voltage Regulators ----
  { title: 'LM2596 DC-DC Buck Converter Adjustable Step-Down Module (5-pack)', price: 9.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WMS', category: 'power', inStock: true, rating: 4.5, reviewCount: 5678, brand: 'HiLetgo' },
  { title: 'AMS1117-3.3V Voltage Regulator Module (10-pack)', price: 6.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WMT', category: 'power', inStock: true, rating: 4.4, reviewCount: 3456, brand: 'BOJACK' },
  { title: 'MT3608 DC-DC Boost Converter Step-Up Module (5-pack)', price: 8.49, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WMU', category: 'power', inStock: true, rating: 4.4, reviewCount: 2345, brand: 'HiLetgo' },
  { title: 'MB102 Breadboard Power Supply Module 3.3V 5V USB (5-pack)', price: 7.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WMV', category: 'power', inStock: true, rating: 4.5, reviewCount: 4567, brand: 'HiLetgo' },
  { title: 'TP4056 1A Li-Ion Battery Charging Module with Protection (5-pack)', price: 6.99, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WMW', category: 'power', inStock: true, rating: 4.5, reviewCount: 5678, brand: 'HiLetgo' },
  { title: '18650 Battery Holder 3.7V with Wire Leads (5-pack)', price: 7.49, currency: 'USD', url: 'https://www.amazon.com/dp/B07D6X9WMX', category: 'power', inStock: true, rating: 4.5, reviewCount: 3456, brand: 'HiLetgo' },
];

/**
 * 关键词组 -> 匹配规则
 * 每个条目定义了一组关键词和对应的分类/品牌/标题关键字过滤器
 */
interface FallbackMatchRule {
  /** 触发关键词（小写） */
  keywords: string[];
  /** 若命中，限制匹配的分类（可选） */
  category?: string;
  /** 若命中，限制匹配的品牌（小写，可选） */
  brand?: string;
  /** 额外的标题包含词（小写） */
  titleIncludes?: string[];
  /** 额外分数加成使更相关的排在前面 */
  priority?: number;
}

const FALLBACK_MATCH_RULES: FallbackMatchRule[] = [
  // Development Boards
  { keywords: ['esp32', 'esp-32'], brand: 'esp32', priority: 10 },
  { keywords: ['esp8266', 'esp-8266', 'nodemcu'], brand: 'esp8266', priority: 10 },
  { keywords: ['arduino uno'], titleIncludes: ['uno r3', 'arduino uno'], priority: 10 },
  { keywords: ['arduino nano'], titleIncludes: ['nano v3', 'arduino nano'], priority: 10 },
  { keywords: ['arduino'], brand: 'arduino', priority: 5 },
  { keywords: ['stm32', 'stm32f1'], brand: 'stm32', priority: 10 },
  { keywords: ['stm32f4'], brand: 'stm32', priority: 10, titleIncludes: ['f407', 'stm32f4'] },
  { keywords: ['raspberry pi pico', 'pico'], titleIncludes: ['pico', 'rp2040'], priority: 10 },
  { keywords: ['raspberry pi', 'raspberry', 'rpi'], brand: 'raspberry pi', priority: 5 },
  { keywords: ['fpga', 'altera', 'xilinx', 'spartan', 'cyclone'], brand: 'fpga', priority: 10 },

  // Programmers
  { keywords: ['st-link', 'stlink', 'st link'], brand: 'st-link', priority: 10 },
  { keywords: ['j-link', 'jlink', 'j link', 'segger'], brand: 'segger', priority: 10 },
  { keywords: ['ftdi', 'ft232'], brand: 'ftdi', priority: 10 },
  { keywords: ['esp-prog', 'espprog'], brand: 'espressif', priority: 10 },
  { keywords: ['ch340', 'ch340g'], brand: 'ch340', priority: 10 },
  { keywords: ['cp2102'], brand: 'cp2102', priority: 10 },
  { keywords: ['pl2303'], brand: 'prolific', priority: 10 },
  { keywords: ['uart', 'usb-uart', 'serial adapter', 'usb to ttl', 'usb to serial'], category: 'programmer', priority: 3 },
  { keywords: ['programmer', 'debugger'], category: 'programmer', priority: 2 },

  // Sensors
  { keywords: ['dht22', 'dht11', 'am2302'], titleIncludes: ['dht22', 'dht11'], priority: 10 },
  { keywords: ['hc-sr04', 'ultrasonic'], titleIncludes: ['hc-sr04', 'ultrasonic'], priority: 10 },
  { keywords: ['bmp280'], brand: 'bosch', priority: 10, titleIncludes: ['bmp280'] },
  { keywords: ['bme280'], brand: 'bosch', priority: 10, titleIncludes: ['bme280'] },
  { keywords: ['mpu6050', 'mpu-6050', 'gyroscope'], titleIncludes: ['mpu6050'], priority: 10 },
  { keywords: ['hc-sr501', 'pir', 'motion sensor'], titleIncludes: ['pir', 'hc-sr501'], priority: 10 },
  { keywords: ['ds18b20', 'temperature sensor'], titleIncludes: ['ds18b20'], priority: 10 },
  { keywords: ['sensor'], category: 'sensor', priority: 1 },

  // Components
  { keywords: ['resistor', 'resistor kit'], titleIncludes: ['resistor'], priority: 5 },
  { keywords: ['capacitor', 'capacitor kit'], titleIncludes: ['capacitor'], priority: 5 },
  { keywords: ['led', 'led kit'], titleIncludes: ['led'], priority: 5 },
  { keywords: ['transistor', '2n2222'], titleIncludes: ['transistor', '2n2222'], priority: 5 },
  { keywords: ['mosfet', 'irf520', 'irlz44n'], titleIncludes: ['mosfet', 'irf', 'irl'], priority: 5 },
  { keywords: ['diode', 'rectifier'], titleIncludes: ['diode'], priority: 5 },

  // IoT / Wireless
  { keywords: ['relay', 'relay module'], titleIncludes: ['relay'], priority: 5 },
  { keywords: ['esp32-cam', 'esp32 cam'], titleIncludes: ['esp32-cam', 'camera'], priority: 10 },
  { keywords: ['lora', 'sx1278', 'sx1276'], titleIncludes: ['lora', 'sx127'], priority: 10 },
  { keywords: ['oled', 'display', 'ssd1306', 'sh1106'], category: 'display', priority: 5 },
  { keywords: ['tft', 'lcd'], category: 'display', priority: 5, titleIncludes: ['tft', 'lcd'] },
  { keywords: ['nrf24l01', 'nrf24'], titleIncludes: ['nrf24'], priority: 10 },
  { keywords: ['rfid', 'rc522'], titleIncludes: ['rc522', 'rfid'], priority: 10 },
  { keywords: ['sim800', 'sim7000', 'gsm', 'gprs', 'nb-iot'], titleIncludes: ['sim800', 'sim7000', 'gsm', 'gprs'], priority: 10 },

  // Prototyping
  { keywords: ['breadboard'], category: 'prototyping', priority: 5 },
  { keywords: ['jumper wire', 'dupont', 'jumper cable'], category: 'prototyping', priority: 5 },

  // Tools
  { keywords: ['soldering iron', 'soldering station'], category: 'tool', priority: 5, titleIncludes: ['soldering'] },
  { keywords: ['multimeter', 'dmm', 'fluke'], titleIncludes: ['multimeter'], priority: 5 },
  { keywords: ['oscilloscope', 'dso'], titleIncludes: ['oscilloscope', 'dso'], priority: 5 },
  { keywords: ['power supply', 'dc power'], titleIncludes: ['power supply'], priority: 5 },
  { keywords: ['hot air', 'rework station'], titleIncludes: ['hot air', 'rework'], priority: 5 },
  { keywords: ['solder wire', 'soldering wire', 'rosin'], titleIncludes: ['solder', 'soldering'], priority: 3 },
  { keywords: ['desoldering', 'solder sucker'], titleIncludes: ['desoldering', 'sucker'], priority: 5 },
  { keywords: ['tool', 'soldering'], category: 'tool', priority: 1 },

  // Edge / Networking
  { keywords: ['jetson', 'nvidia'], titleIncludes: ['jetson', 'nvidia'], priority: 10 },
  { keywords: ['nuc', 'intel nuc', 'mini pc'], titleIncludes: ['nuc', 'mini pc'], priority: 5 },
  { keywords: ['router', 'wifi router', 'ap router'], titleIncludes: ['router', 'ap'], priority: 5 },
  { keywords: ['wifi adapter', 'usb wifi'], category: 'networking', priority: 5 },
  { keywords: ['ethernet', 'w5100', 'w5500'], titleIncludes: ['ethernet', 'w5100'], priority: 5 },

  // Power
  { keywords: ['buck converter', 'lm2596', 'step-down'], titleIncludes: ['buck', 'lm2596', 'step-down'], priority: 5 },
  { keywords: ['boost converter', 'mt3608', 'step-up'], titleIncludes: ['boost', 'mt3608', 'step-up'], priority: 5 },
  { keywords: ['voltage regulator', 'ams1117', 'ldo'], titleIncludes: ['regulator', 'ams1117'], priority: 5 },
  { keywords: ['battery charger', 'tp4056', 'li-ion'], titleIncludes: ['tp4056', 'charger', 'li-ion'], priority: 5 },
  { keywords: ['battery holder', '18650'], titleIncludes: ['18650', 'battery holder'], priority: 5 },
  { keywords: ['breadboard power', 'mb102'], titleIncludes: ['mb102', 'breadboard power'], priority: 5 },
  { keywords: ['power module', 'dc-dc'], category: 'power', priority: 3 },
];

/**
 * 通用 Amazon 产品搜索（不限于紧固件）
 * 策略：先尝试实时爬取，被反爬则降级到类目兜底数据
 */
export async function searchAmazonProducts(
  query: string,
  limit?: number,
): Promise<AmazonSearchResponse> {
  const q = query.trim();
  const maxResults = Math.min(limit || 20, 50);

  // 1. 尝试实时爬取
  try {
    const liveResults = await scrapeAmazonLive({ q, limit: maxResults });
    if (liveResults.length > 0) {
      return {
        success: true,
        query: q,
        results: liveResults.slice(0, maxResults),
        source: 'live',
      };
    }
  } catch (err: any) {
    console.error(`[AmazonScraper] Live scrape failed for general query "${q}": ${err.message}. Falling back.`);
  }

  // 2. 回退到电子产品兜底数据
  const lowerQ = q.toLowerCase();
  const queryKeywords = lowerQ.split(/\s+/).filter(k => k.length > 0);

  // 计算每个兜底商品的匹配得分
  const scored = FALLBACK_ELECTRONICS.map(item => {
    const lowerTitle = item.title.toLowerCase();
    let score = 0;
    let matchedRule: FallbackMatchRule | null = null;

    for (const rule of FALLBACK_MATCH_RULES) {
      // 检查是否有任何触发关键词命中
      const keywordHit = rule.keywords.some(kw => lowerQ.includes(kw));
      if (!keywordHit) continue;

      let ruleScore = 0;

      // 分类匹配
      if (rule.category) {
        if (item.category === rule.category) {
          ruleScore += 10;
        } else {
          continue; // 分类规则要求精确匹配
        }
      }

      // 品牌匹配
      if (rule.brand) {
        const brandLower = (item.brand || '').toLowerCase();
        if (brandLower.includes(rule.brand)) {
          ruleScore += 15;
        } else {
          continue; // 品牌规则要求精确匹配
        }
      }

      // 标题包含词匹配
      if (rule.titleIncludes && rule.titleIncludes.length > 0) {
        const titleMatch = rule.titleIncludes.some(ti => lowerTitle.includes(ti));
        if (!titleMatch) continue;
        ruleScore += 5;
      }

      // 基础分 + 优先级加成
      ruleScore += (rule.priority || 0);

      if (ruleScore > score) {
        score = ruleScore;
        matchedRule = rule;
      }
    }

    // 如果没有任何规则命中，尝试标题关键词匹配（宽松匹配）
    if (score === 0) {
      const titleWords = lowerTitle.split(/\s+/);
      let keywordMatches = 0;
      for (const qk of queryKeywords) {
        if (qk.length < 2) continue;
        if (lowerTitle.includes(qk)) keywordMatches++;
      }
      if (keywordMatches > 0) {
        score = keywordMatches; // 每个匹配得 1 分
      }
    }

    return { item, score, matchedRule };
  });

  // 按分数降序排列，取分数 > 0 的前 N 个
  const matched = scored
    .filter(s => s.score > 0)
    .sort((a, b) => b.score - a.score)
    .slice(0, maxResults)
    .map(s => s.item);

  // 如果没有匹配到任何兜底数据，返回前 limit 条通用电子产品
  const results = matched.length > 0 ? matched : FALLBACK_ELECTRONICS.slice(0, maxResults);

  // 注入占位图
  const enriched = results.map(item => ({
    ...item,
    imageUrl: item.imageUrl || getFallbackImageUrl(item),
  }));

  const noRelevantMatch = matched.length === 0;
  return {
    success: true,
    query: q,
    results: enriched,
    source: 'fallback',
    ...(noRelevantMatch ? { error: 'No relevant products found for this query' } : {}),
  };
}

/**
 * 为 BOM 中缺少 imageUrl 的 items 自动补充商品图片。
 * 对每个缺失图片的 item，用其 name + category 构造搜索关键词，
 * 调用 searchAmazonThreads 实时/兜底获取结果，取第一个结果的 imageUrl 填充。
 * 整体返回填充后的新数组（不修改入参）。
 */
/**
 * 批量并发执行异步函数（分片并发，避免瞬间全量请求）
 */
export async function concurrentBatch<T, R>(
  items: T[],
  concurrency: number,
  fn: (item: T, index: number) => Promise<R>,
): Promise<R[]> {
  const results: R[] = [];
  for (let i = 0; i < items.length; i += concurrency) {
    const batch = items.slice(i, i + concurrency);
    const batchResults = await Promise.all(batch.map((item, j) => fn(item, i + j)));
    results.push(...batchResults);
  }
  return results;
}

/**
 * 为 BOM 中缺少 imageUrl 的 items 自动补充商品图片。
 * 对每个缺失图片的 item，用其 name + category 构造搜索关键词，
 * 调用 searchAmazonThreads 实时/兜底获取结果，取第一个结果的 imageUrl 填充。
 * 整体返回填充后的新数组（不修改入参）。
 * 并发上限 5，避免 generate 接口因大量串/并行请求超时。
 */
export interface EnrichBomOptions {
  /** 超时毫秒数，超过此时间未完成则返回原 items（不做镜像填充） */
  timeoutMs?: number;
  /** AbortSignal，可用于外部取消 */
  signal?: AbortSignal;
  /** 无网络模式：跳过实时 Amazon 搜索，缺失图片直接走内联 SVG 占位（读取链路专用，避免网络延迟） */
  noNetwork?: boolean;
}

export async function enrichBomWithImages(items: BOMItem[], options?: EnrichBomOptions): Promise<BOMItem[]> {
  const CONCURRENCY = 5;
  const enriched = [...items];

  const processItem = async (item: BOMItem, index: number): Promise<void> => {
    // 已有真实图片，跳过（example.com / placehold.co 等假链接视为缺失）
    if (item.imageUrl && !isFakeImageUrl(item.imageUrl)) return;
    if (options?.signal?.aborted) return;

    // 无网络模式：不发起实时搜索，直接走内联 SVG 占位（读取链路专用）
    if (options?.noNetwork) {
      enriched[index] = { ...item, imageUrl: getSvgPlaceholder(item.name) };
      return;
    }

    // 构造搜索关键词：name + category
    const keywords = [item.name];
    if (item.category && !item.name.toLowerCase().includes(item.category.toLowerCase())) {
      keywords.push(item.category);
    }
    const query = keywords.join(' ');

    try {
      const response = await searchAmazonThreads({ q: query, limit: 1 });
      if (response.results.length > 0 && response.results[0].imageUrl) {
        enriched[index] = { ...item, imageUrl: response.results[0].imageUrl };
      } else {
        enriched[index] = { ...item, imageUrl: getSvgPlaceholder(item.name) };
      }
    } catch {
      enriched[index] = { ...item, imageUrl: getSvgPlaceholder(item.name) };
    }
  };

  const batchPromise = concurrentBatch(enriched, CONCURRENCY, (item, index) =>
    processItem(item, index),
  );

  if (options?.timeoutMs && options.timeoutMs > 0) {
    const timeoutPromise = new Promise<void>((_, reject) =>
      setTimeout(() => reject(new Error('timeout')), options.timeoutMs!),
    );
    try {
      await Promise.race([batchPromise, timeoutPromise]);
    } catch {
      // 超时直接返回当前已填充的部分（不做完整填充）
    }
  } else {
    await batchPromise;
  }

  return enriched;
}

// ============================================================
// Mech 组件图片兜底填充
// ============================================================

/**
 * 为工业机械的 mech 组件填充图片 URL，按优先级：
 *   1. 已有 imageUrl → 跳过
 *   2. 按名称模糊匹配 BOM 项（BOM 项已通过 enrichBomWithImages 拥有图片）
 *   3. 按组件名实时搜索 Amazon
 *   4. placehold.co 占位图（编码组件名前 20 字符）
 *
 * @param components 机械组件列表
 * @param bomItems 已富化的 BOM 项（含图片）
 * @param options 超时等选项（与 enrichBomWithImages 同结构）
 * @returns 填充 imageUrl 后的新列表
 */
export async function enrichMechWithImages(
  components: IndustrialMechComponent[],
  bomItems: BOMItem[],
  options?: EnrichBomOptions,
): Promise<IndustrialMechComponent[]> {
  // 1. 构建 BOM 名称→图片 索引（全小写，便于不精确匹配；过滤假图链接）
  const bomImageIndex: { name: string; imageUrl: string }[] = [];
  for (const item of bomItems) {
    if (item.imageUrl && !isFakeImageUrl(item.imageUrl)) {
      bomImageIndex.push({ name: item.name.toLowerCase(), imageUrl: item.imageUrl });
    }
  }

  const enriched: IndustrialMechComponent[] = components.map((c) => ({ ...c }));
  const CONCURRENCY = 5;

  const processItem = async (comp: IndustrialMechComponent, index: number): Promise<void> => {
    // 已有真实图片则不处理（example.com / placehold.co 等假链接视为缺失）
    if (comp.imageUrl && !isFakeImageUrl(comp.imageUrl)) return;

    // 2. BOM 名称模糊匹配
    const nameLower = comp.name.toLowerCase();
    for (const entry of bomImageIndex) {
      if (nameLower.includes(entry.name) || entry.name.includes(nameLower)) {
        enriched[index] = { ...enriched[index], imageUrl: entry.imageUrl };
        return;
      }
    }

    // 3. 实时 Amazon 搜索（无网络模式跳过，直接走占位图兜底）
    if (!options?.noNetwork) {
      try {
        const response = await searchAmazonThreads({ q: comp.name, limit: 1 });
        if (response.results.length > 0 && response.results[0].imageUrl) {
          enriched[index] = { ...enriched[index], imageUrl: response.results[0].imageUrl };
          return;
        }
      } catch {
        // 搜索失败 → 走占位图兜底
      }
    }

    // 4. 占位图（内联 SVG，不依赖外部服务）
    enriched[index] = {
      ...enriched[index],
      imageUrl: getSvgPlaceholder(comp.name),
    };
  };

  const batchPromise = concurrentBatch(components, CONCURRENCY, (comp, idx) => processItem(comp, idx));

  if (options?.timeoutMs && options.timeoutMs > 0) {
    const timeoutPromise = new Promise<void>((_, reject) =>
      setTimeout(() => reject(new Error('timeout')), options.timeoutMs!),
    );
    try {
      await Promise.race([batchPromise, timeoutPromise]);
    } catch {
      // 超时返回当前已填充的部分
    }
  } else {
    await batchPromise;
  }

  return enriched;
}

// ============================================================
// 组装步骤（instructions.steps）图片兜底填充（纯内存，无网络）
// ============================================================

/**
 * 为组装步骤填充图片：
 * - 已有真实图片（非 example.com / placehold.co 假链接）的步骤跳过；
 * - 步骤标题/描述包含某个已富化 BOM 项名称时，复用该 BOM 项的图片；
 * - 匹配不到时用内联 SVG 占位图兜底。
 *
 * 注意：本函数为同步纯内存操作，不发起任何网络请求，适合在读取链路中安全调用。
 *
 * @param steps 组装步骤列表
 * @param bomItems 已富化的 BOM 项（含图片）
 * @returns 填充 imageUrl 后的新步骤列表
 */
export function enrichInstructionsWithImages(
  steps: InstructionStep[],
  bomItems: BOMItem[],
): InstructionStep[] {
  // BOM 名称→图片 索引（全小写，过滤假图链接）
  const bomImageIndex: { name: string; imageUrl: string }[] = [];
  for (const item of bomItems) {
    if (item.imageUrl && !isFakeImageUrl(item.imageUrl)) {
      bomImageIndex.push({ name: item.name.toLowerCase(), imageUrl: item.imageUrl });
    }
  }

  return steps.map((step) => {
    // 已有真实图片，跳过
    if (step.imageUrl && !isFakeImageUrl(step.imageUrl)) return step;

    // BOM 名称模糊匹配：标题或描述包含该 BOM 项名称 → 复用其图片
    const titleLower = (step.title || '').toLowerCase();
    const descLower = (step.description || '').toLowerCase();
    for (const entry of bomImageIndex) {
      if (titleLower.includes(entry.name) || descLower.includes(entry.name)) {
        return { ...step, imageUrl: entry.imageUrl };
      }
    }

    // 匹配不到 → 内联 SVG 占位图兜底
    return { ...step, imageUrl: getSvgPlaceholder(step.title) };
  });
}

// ============================================================
// 替代零件（alternativeComponents）图片兜底填充
// ============================================================

/** 判定图片 URL 是否为明显无效的占位/假链接（LLM 编造常见于 example.com；placehold.co 为外部位图占位服务，视为假占位） */
export function isFakeImageUrl(url: string | undefined | null): boolean {
  if (!url) return true;
  try {
    const host = new URL(url).hostname.toLowerCase();
    return (
      host === 'example.com' || host === 'example.org' || host === 'example.net' ||
      host.endsWith('.example.com') || host === 'placehold.co'
    );
  } catch {
    return true; // 非法 URL 视为无效
  }
}

/**
 * 为 Part.alternativeComponents 填充图片 URL，按优先级：
 *   1. 已有真实 imageUrl → 跳过（example.com 等编造的假链接视为缺失）
 *   2. 按名称模糊匹配 BOM 项（BOM 项已通过 enrichBomWithImages 拥有图片）
 *   3. 按零件名实时搜索 Amazon
 *   4. placehold.co 占位图（编码零件名前 20 字符）
 *
 * 整体返回填充后的新数组（不修改入参）。任一项失败不影响其他项。
 * @param alternatives 替代零件分组列表
 * @param bomItems 已富化的 BOM 项（含图片）
 * @param options 超时等选项（与 enrichBomWithImages 同结构）
 */
export async function enrichAlternativesWithImages(
  alternatives: AlternativePart[],
  bomItems: BOMItem[],
  options?: EnrichBomOptions,
): Promise<AlternativePart[]> {
  // 1. 构建 BOM 名称→图片 索引（全小写，便于不精确匹配）
  const bomImageIndex: { name: string; imageUrl: string }[] = [];
  for (const item of bomItems) {
    if (item.imageUrl && !isFakeImageUrl(item.imageUrl)) {
      bomImageIndex.push({ name: item.name.toLowerCase(), imageUrl: item.imageUrl });
    }
  }

  const enriched: AlternativePart[] = alternatives.map((group) => ({
    ...group,
    alternatives: group.alternatives.map((alt) => ({ ...alt })),
  }));
  const CONCURRENCY = 5;

  const processItem = async (group: AlternativePart, groupIndex: number): Promise<void> => {
    const altList = enriched[groupIndex].alternatives;
    for (let i = 0; i < altList.length; i++) {
      const alt = altList[i];
      // 已有真实图片则不处理
      if (alt.imageUrl && !isFakeImageUrl(alt.imageUrl)) continue;

      // 2. BOM 名称模糊匹配（优先按零件名，其次按所属组件名）
      const candidates = [alt.name.toLowerCase(), group.forComponent.toLowerCase()];
      let matched = false;
      for (const nameLower of candidates) {
        if (!nameLower) continue;
        for (const entry of bomImageIndex) {
          if (nameLower.includes(entry.name) || entry.name.includes(nameLower)) {
            altList[i] = { ...alt, imageUrl: entry.imageUrl };
            matched = true;
            break;
          }
        }
        if (matched) break;
      }
      if (matched) continue;

      // 3. 实时 Amazon 搜索（按零件名搜索）
      try {
        const response = await searchAmazonThreads({ q: alt.name, limit: 1 });
        if (response.results.length > 0 && response.results[0].imageUrl && !isFakeImageUrl(response.results[0].imageUrl)) {
          altList[i] = { ...alt, imageUrl: response.results[0].imageUrl };
          continue;
        }
      } catch {
        // 搜索失败 → 走占位图兜底
      }

      // 4. 占位图（内联 SVG，不依赖外部服务）
      altList[i] = {
        ...alt,
        imageUrl: getSvgPlaceholder(alt.name),
      };
    }
  };

  const batchPromise = concurrentBatch(alternatives, CONCURRENCY, (group, idx) => processItem(group, idx));

  if (options?.timeoutMs && options.timeoutMs > 0) {
    const timeoutPromise = new Promise<void>((_, reject) =>
      setTimeout(() => reject(new Error('timeout')), options.timeoutMs!),
    );
    try {
      await Promise.race([batchPromise, timeoutPromise]);
    } catch {
      // 超时返回当前已填充的部分
    }
  } else {
    await batchPromise;
  }

  return enriched;
}
