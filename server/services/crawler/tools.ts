// ============================================================
// MCP 工具层：crawl / scrape_page / search_and_crawl / extract_schema / list_spiders
// 对齐 Scrapy-mcp（Python 版）的工具命名与参数
// 每个工具 = TOOL_DEF（JSON Schema）+ handle(args)
// ============================================================

import * as cheerio from 'cheerio';
import { fetchPage } from './downloader.js';
import { absoluteUrl, extractLinks, extractImages, extractSchema, htmlToMarkdown, htmlToText } from './extractors.js';
import { Scheduler } from './scheduler.js';
import { processPipeline } from './pipeline.js';
import { exportData } from './exporters.js';
import { isXPath, xpathToCss } from './xpath.js';

export interface McpToolDef {
  name: string;
  description: string;
  inputSchema: Record<string, unknown>;
}

export interface McpToolResult {
  ok: boolean;
  content: string;
  data?: unknown;
}

// ── 工具 1: crawl ────────────────────────────────────────────────

const crawlDef: McpToolDef = {
  name: 'crawl',
  description: '抓取一个或多个 URL，按 CSS/XPath 选择器提取字段并支持导出（json/csv/jsonl）',
  inputSchema: {
    type: 'object',
    properties: {
      urls: { type: 'array', items: { type: 'string' }, description: '起始 URL 列表' },
      selectors: {
        type: 'object',
        additionalProperties: {
          type: 'string',
          description: '字段选择器，支持 CSS 或 XPath（如 h1 / //h1）',
        },
        description: '字段名 → 选择器映射',
      },
      allowed_domains: { type: 'array', items: { type: 'string' }, description: '域名白名单（可选）' },
      concurrency: { type: 'number', description: '并发数（默认 4）' },
      format: { type: 'string', enum: ['json', 'csv', 'jsonl'], description: '导出格式（默认 json）' },
    },
    required: ['urls'],
  },
};

async function handleCrawl(args: Record<string, unknown>): Promise<McpToolResult> {
  const urls = (args.urls as string[] | undefined) ?? [];
  if (urls.length === 0) {
    return { ok: false, content: '参数错误：urls 不能为空' };
  }
  const selectors = (args.selectors as Record<string, string> | undefined) ?? {};
  const format = (args.format as string | undefined) ?? 'json';
  const allowed = (args.allowed_domains as string[] | undefined) ?? [];

  const sched = new Scheduler({ concurrency: (args.concurrency as number | undefined) ?? 4, allowedDomains: allowed });
  for (const u of urls) sched.push(u);

  const results = await sched.run(async url => {
    const page = await fetchPage(url);
    const $ = cheerio.load(page.html);
    const item: Record<string, unknown> = { url };
    for (const [field, selector] of Object.entries(selectors)) {
      const css = isXPath(selector) ? xpathToCss(selector) : selector;
      item[field] = $(css).first().text().trim();
    }
    return item;
  });

  const okItems = results.filter(r => r.ok && r.data).map(r => r.data as Record<string, unknown>);
  const cleaned = processPipeline(okItems);
  const failed = results.filter(r => !r.ok);

  const lines = [
    `完成：成功 ${okItems.length} / 失败 ${failed.length} / 去重后 ${cleaned.length}`,
  ];
  for (const f of failed) lines.push(`- 失败 ${f.url}: ${f.error}`);
  lines.push(exportData(cleaned, format as 'json' | 'csv' | 'jsonl', true));

  return { ok: failed.length === 0, content: lines.join('\n'), data: cleaned };
}

// ── 工具 2: scrape_page ──────────────────────────────────────────

const scrapePageDef: McpToolDef = {
  name: 'scrape_page',
  description: '抓取单个页面并结构化提取：标题、正文、链接、图片、表格、Markdown',
  inputSchema: {
    type: 'object',
    properties: {
      url: { type: 'string', description: '目标页面 URL' },
      full: { type: 'boolean', description: '是否返回完整结构化结果（默认 false，只返回摘要）' },
    },
    required: ['url'],
  },
};

async function handleScrapePage(args: Record<string, unknown>): Promise<McpToolResult> {
  const url = args.url as string;
  if (!url) return { ok: false, content: '参数错误：url 不能为空' };

  let page;
  try {
    page = await fetchPage(url);
  } catch (err) {
    return { ok: false, content: `抓取失败 ${url}: ${err instanceof Error ? err.message : String(err)}` };
  }
  const $ = cheerio.load(page.html);
  const schema = extractSchema($, url);
  const links = extractLinks($, url);
  const images = extractImages($, url);
  const markdown = htmlToMarkdown(page.html);
  const text = htmlToText(page.html);

  // 表格数量与内容（markdown 表格行数近似）
  const tables = (markdown.match(/^\|/gm) ?? []).length;

  const data = {
    url,
    title: schema.title ?? '',
    description: schema.meta.description ?? schema.og['og:description'] ?? '',
    text,
    markdown,
    links,
    images,
    tables,
    jsonLd: schema.jsonLd,
    og: schema.og,
  };

  if (args.full) {
    return { ok: true, content: JSON.stringify(data, null, 2), data };
  }
  return {
    ok: true,
    content: [
      `标题: ${data.title}`,
      `URL: ${url}`,
      `正文(字符): ${data.text.length}`,
      `链接: ${data.links.length}  图片: ${data.images.length}  表格: ${data.tables}`,
      `正文预览: ${data.text.slice(0, 500)}`,
    ].join('\n'),
    data,
  };
}

// ── 工具 3: search_and_crawl ─────────────────────────────────────

const searchDef: McpToolDef = {
  name: 'search_and_crawl',
  description: '先用 DuckDuckGo 搜索关键词，再抓取前 N 个结果页并提取字段',
  inputSchema: {
    type: 'object',
    properties: {
      query: { type: 'string', description: '搜索关键词' },
      max_results: { type: 'number', description: '抓取的结果数上限（默认 5）' },
      selectors: {
        type: 'object',
        additionalProperties: { type: 'string' },
        description: '字段名 → CSS/XPath 选择器',
      },
      format: { type: 'string', enum: ['json', 'csv', 'jsonl'], description: '导出格式（默认 json）' },
    },
    required: ['query'],
  },
};

/** DuckDuckGo HTML 搜索结果解析（无需 API key）；失败抛错由调用方转为友好提示 */
async function searchDuckDuckGo(query: string, limit: number): Promise<{ title: string; url: string }[]> {
  const page = await fetchPage(`https://duckduckgo.com/html/?q=${encodeURIComponent(query)}`, {
    headers: { 'User-Agent': 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36' },
  });
  const $ = cheerio.load(page.html);
  const out: { title: string; url: string }[] = [];
  $('a.result__a').each((_, el) => {
    const href = $(el).attr('href') ?? '';
    const title = $(el).text().trim();
    if (!href || !title) return;
    const u = absoluteUrl(href, 'https://duckduckgo.com/');
    if (u && out.length < limit) out.push({ title, url: u });
  });
  return out;
}

async function handleSearch(args: Record<string, unknown>): Promise<McpToolResult> {
  const query = args.query as string;
  if (!query) return { ok: false, content: '参数错误：query 不能为空' };
  const limit = Math.max(1, Math.min(20, (args.max_results as number | undefined) ?? 5));
  const selectors = (args.selectors as Record<string, string> | undefined) ?? {};
  const format = (args.format as string | undefined) ?? 'json';

  let hits;
  try {
    hits = await searchDuckDuckGo(query, limit);
  } catch (err) {
    return { ok: false, content: `搜索失败（DuckDuckGo 可能拒绝访问）: ${err instanceof Error ? err.message : String(err)}` };
  }
  if (hits.length === 0) return { ok: false, content: '搜索无结果（DuckDuckGo 可能拒绝访问，请稍后重试）' };

  const sched = new Scheduler({ concurrency: 3 });
  for (const h of hits) sched.push(h.url);

  const results = await sched.run(async url => {
    const page = await fetchPage(url);
    const $ = cheerio.load(page.html);
    const item: Record<string, unknown> = { url, title_from_search: hits.find(h => h.url === url)?.title ?? '' };
    for (const [field, selector] of Object.entries(selectors)) {
      const css = isXPath(selector) ? xpathToCss(selector) : selector;
      item[field] = $(css).first().text().trim();
    }
    return item;
  });

  const okItems = results.filter(r => r.ok && r.data).map(r => r.data as Record<string, unknown>);
  const cleaned = processPipeline(okItems);
  const failed = results.filter(r => !r.ok);

  const lines = [
    `搜索 "${query}" → 命中 ${hits.length} 个结果，抓取成功 ${okItems.length} / 失败 ${failed.length} / 去重后 ${cleaned.length}`,
  ];
  for (const f of failed) lines.push(`- 失败 ${f.url}: ${f.error}`);
  lines.push(exportData(cleaned, format as 'json' | 'csv' | 'jsonl', true));

  return { ok: failed.length === 0, content: lines.join('\n'), data: cleaned };
}

// ── 工具 4: extract_schema ───────────────────────────────────────

const extractSchemaDef: McpToolDef = {
  name: 'extract_schema',
  description: '按 JSON Schema 定义（字段 + 选择器）从页面提取结构化数据',
  inputSchema: {
    type: 'object',
    properties: {
      url: { type: 'string', description: '目标页面 URL' },
      schema: {
        type: 'object',
        description: 'JSON Schema：{ "type":"object", "properties": { "<字段>": { "type":"string|number|boolean", "selector":"CSS/XPath", "attribute":"可选属性名" } } }',
      },
    },
    required: ['url', 'schema'],
  },
};

function extractBySelector($: cheerio.CheerioAPI, selector: string, attribute?: string, type?: string): unknown {
  const css = isXPath(selector) ? xpathToCss(selector) : selector;
  const el = $(css).first();
  if (el.length === 0) return null;

  let raw = attribute ? (el.attr(attribute) ?? '') : el.text().trim();
  switch (type) {
    case 'number': {
      const n = parseFloat(raw.replace(/[,￥$€£]/g, ''));
      return Number.isNaN(n) ? null : n;
    }
    case 'boolean':
      return /^(true|1|yes|是)$/i.test(raw.trim());
    case 'array':
      return $(css).map((_, e) => $(e).text().trim()).get().filter(Boolean);
    default:
      return raw;
  }
}

async function handleExtractSchema(args: Record<string, unknown>): Promise<McpToolResult> {
  const url = args.url as string;
  const schema = args.schema as { properties?: Record<string, { selector?: string; attribute?: string; type?: string }> };
  if (!url) return { ok: false, content: '参数错误：url 不能为空' };
  if (!schema || !schema.properties) return { ok: false, content: '参数错误：schema 必须包含 properties' };

  let page;
  try {
    page = await fetchPage(url);
  } catch (err) {
    return { ok: false, content: `抓取失败 ${url}: ${err instanceof Error ? err.message : String(err)}` };
  }
  const $ = cheerio.load(page.html);

  const item: Record<string, unknown> = { url };
  const missing: string[] = [];
  for (const [field, spec] of Object.entries(schema.properties)) {
    if (!spec.selector) continue;
    const value = extractBySelector($, spec.selector, spec.attribute, spec.type);
    if (value === null || value === '') missing.push(field);
    item[field] = value;
  }

  const lines = [
    `提取完成，字段 ${Object.keys(item).length - 1} 个，缺失: ${missing.length ? missing.join(', ') : '无'}`,
    JSON.stringify(item, null, 2),
  ];
  return { ok: true, content: lines.join('\n'), data: item };
}

// ── 工具 5: list_spiders ─────────────────────────────────────────

interface SpiderDef {
  name: string;
  description: string;
  selectors: Record<string, string>;
}

const SPIDERS: SpiderDef[] = [
  {
    name: 'default',
    description: '通用抓取：标题 + 正文 + 所有链接',
    selectors: { title: '//title', body: '//article | //main | //body' },
  },
  {
    name: 'articles',
    description: '文章页：标题、作者、发布时间、正文',
    selectors: { title: 'h1', author: '[rel="author"], .author, .byline', date: 'time, .date, .published', body: 'article, .post-content, .entry-content' },
  },
  {
    name: 'products',
    description: '商品页：名称、价格、SKU、描述',
    selectors: { name: 'h1', price: '.price, [itemprop="price"]', sku: '[itemprop="sku"]', description: '[itemprop="description"], .description' },
  },
  {
    name: 'news',
    description: '新闻列表：标题 + 链接（用于种子 URL 收集）',
    selectors: { headline: 'h2 a, h3 a, .title a' },
  },
];

const listSpidersDef: McpToolDef = {
  name: 'list_spiders',
  description: '列出内置抓取策略（spider）及其默认选择器',
  inputSchema: { type: 'object', properties: {} },
};

async function handleListSpiders(): Promise<McpToolResult> {
  const lines = SPIDERS.map(s => `- ${s.name}: ${s.description}\n  选择器: ${JSON.stringify(s.selectors)}`);
  return { ok: true, content: `内置 spider ${SPIDERS.length} 个:\n${lines.join('\n')}`, data: SPIDERS };
}

// ── 注册表 ───────────────────────────────────────────────────────

export const MCP_TOOLS: McpToolDef[] = [crawlDef, scrapePageDef, searchDef, extractSchemaDef, listSpidersDef];

export const MCP_HANDLERS: Record<string, (args: Record<string, unknown>) => Promise<McpToolResult>> = {
  crawl: handleCrawl,
  scrape_page: handleScrapePage,
  search_and_crawl: handleSearch,
  extract_schema: handleExtractSchema,
  list_spiders: handleListSpiders,
};
