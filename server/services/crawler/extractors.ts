// ============================================================
// 提取器：字段提取（CSS/XPath）、Schema.org/OpenGraph/JSON-LD、
// HTML→文本 / HTML→Markdown
// 对应 Scrapy-mcp 的 extractors.py 与 scrape_page 工具
// ============================================================

import * as cheerio from 'cheerio';
import type { AnyNode, Element } from 'domhandler';
import type { FieldRule, FieldTransform } from './types.js';
import { isXPath, xpathToCss } from './xpath.js';

type CheerioAPI = cheerio.CheerioAPI;
/** DOM 元素（domhandler 类型，替代 any） */
type CheerioEl = Element;

/** 将 CSS/XPath 统一解析为 CSS（cheerio 只支持 CSS） */
function resolveSelector(selector: string): string {
  const s = selector.trim();
  if (isXPath(s)) return xpathToCss(s);
  return s;
}

/** 归一化相对/协议相对 URL 为绝对 URL */
export function absoluteUrl(raw: string, baseUrl: string): string {
  if (!raw) return raw;
  try {
    return new URL(raw, baseUrl).toString();
  } catch {
    return raw;
  }
}

function applyTransforms(value: unknown, transforms: FieldTransform[] | undefined, baseUrl: string): unknown {
  if (!transforms) return value;
  const list = Array.isArray(transforms) ? transforms : [transforms];
  let v: unknown = value;
  for (const t of list) {
    if (v == null) break;
    switch (t) {
      case 'strip':
        v = typeof v === 'string' ? v.trim() : v;
        break;
      case 'trim_lines':
        v = typeof v === 'string' ? v.replace(/\s+/g, ' ').trim() : v;
        break;
      case 'int':
        v = typeof v === 'string' ? parseInt(v.replace(/[^\d-]/g, ''), 10) : v;
        if (typeof v === 'number' && Number.isNaN(v)) v = undefined;
        break;
      case 'float':
        v = typeof v === 'string' ? parseFloat(v.replace(/[^\d.-]/g, '')) : v;
        if (typeof v === 'number' && Number.isNaN(v)) v = undefined;
        break;
      case 'absolute_url':
        v = typeof v === 'string' ? absoluteUrl(v, baseUrl) : v;
        break;
      case 'lower':
        v = typeof v === 'string' ? v.toLowerCase() : v;
        break;
      case 'upper':
        v = typeof v === 'string' ? v.toUpperCase() : v;
        break;
    }
  }
  return v;
}

/** 正则来源是爬取规则配置（可能来自外部输入），需做 ReDoS 防护：
 *  1) 长度上限；2) 拒绝典型的灾难性回溯模式（组内量词 + 组外量词 / 多分支组 + 量词）。 */
const RE_MAX_LENGTH = 200;
const RE_NESTED_QUANTIFIER = /\([^)]*(?:[*+]\s*)?[^)]*\)\s*[*+]/;

function isReDosRisky(regex: string): boolean {
  if (regex.length > RE_MAX_LENGTH) return true;
  return RE_NESTED_QUANTIFIER.test(regex);
}

function applyRegex(value: unknown, regex: string): unknown {
  if (typeof value !== 'string' || !value) return value;
  if (isReDosRisky(regex)) return value; // 风险正则：跳过，保留原值
  try {
    const m = value.match(new RegExp(regex));
    if (!m) return undefined;
    return m[1] ?? m[0];
  } catch {
    return value;
  }
}

/**
 * 在给定上下文中按规则提取一个字段。
 * @param $       cheerio 实例
 * @param context 提取上下文（item 容器元素；缺省为整页）
 * @param rule    字段规则
 * @param baseUrl 用于绝对 URL 转换
 */
export function extractField(
  $: CheerioAPI,
  context: CheerioEl | undefined,
  rule: FieldRule,
  baseUrl: string,
): unknown {
  const css = resolveSelector(rule.selector);
  const root = $.root();
  const matches = context === undefined ? root.find(css) : $(context).find(css);
  const selected = matches.length > 0 ? matches : (context === undefined ? root.filter(css) : matches);

  let raw: unknown;

  const type = rule.type ?? 'text';
  if (selected.length === 0) {
    raw = rule.multiple ? [] : undefined;
  } else if (type === 'list' || rule.multiple) {
    raw = selected.toArray().map(el => extractSingle($, el, rule, baseUrl)).filter(v => v != null && v !== '');
  } else {
    raw = extractSingle($, selected.first().get(0), rule, baseUrl);
  }

  let value: unknown = raw;
  if (rule.regex && typeof value === 'string') {
    value = applyRegex(value, rule.regex);
  }
  const transforms = rule.transform === undefined
    ? undefined
    : (Array.isArray(rule.transform) ? rule.transform : [rule.transform]);
  value = applyTransforms(value, transforms, baseUrl);

  if ((value === undefined || value === '' || (Array.isArray(value) && value.length === 0)) && rule.default !== undefined) {
    return rule.default;
  }
  if (Array.isArray(value) && value.length === 0 && !rule.multiple && type !== 'list') {
    return undefined;
  }
  return value;
}

function extractSingle(
  $: CheerioAPI,
  el: CheerioEl | undefined,
  rule: FieldRule,
  baseUrl: string,
): unknown {
  if (!el) return undefined;
  const $el = $(el);
  switch (rule.type ?? 'text') {
    case 'attr': {
      const v = $el.attr(rule.attr || '');
      return v ?? undefined;
    }
    case 'html': {
      const html = $.html(el);
      return html || undefined;
    }
    case 'list':
      return $el.text().trim() || undefined;
    case 'text':
    default: {
      const text = $el.text().trim();
      return text || undefined;
    }
  }
}

/** 在 item 容器上提取整条记录 */
export function extractItem(
  $: CheerioAPI,
  itemEl: CheerioEl,
  fields: Record<string, FieldRule>,
  baseUrl: string,
): Record<string, unknown> {
  const item: Record<string, unknown> = {};
  for (const [name, rule] of Object.entries(fields)) {
    item[name] = extractField($, itemEl, rule, baseUrl);
  }
  return item;
}

// ============================================================
// Schema.org / OpenGraph / JSON-LD 提取（extract_schema 工具）
// ============================================================

export interface SchemaExtract {
  jsonLd: Record<string, unknown>[];
  og: Record<string, string>;
  meta: Record<string, string>;
  title?: string;
  /** og:url 绝对化后的页面 URL（如有） */
  resolvedUrl?: string;
  /** canonical 链接绝对化后的规范 URL（如有） */
  canonicalUrl?: string;
}

export function extractSchema($: CheerioAPI, url: string): SchemaExtract {
  const jsonLd: Record<string, unknown>[] = [];
  $('script[type="application/ld+json"]').each((_, el) => {
    const raw = $(el).contents().text().trim();
    if (!raw) return;
    try {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) jsonLd.push(...parsed);
      else jsonLd.push(parsed);
    } catch { /* 忽略非法 JSON-LD */ }
  });

  const og: Record<string, string> = {};
  $('meta[property^="og:"]').each((_, el) => {
    const prop = $(el).attr('property');
    const content = $(el).attr('content');
    if (prop && content) og[prop] = content;
  });

  const meta: Record<string, string> = {};
  $('meta[name]').each((_, el) => {
    const name = $(el).attr('name');
    const content = $(el).attr('content');
    if (name && content) meta[name] = content;
  });

  const ogUrl = og['og:url'];
  const canonical = $('link[rel="canonical"]').attr('href');

  return {
    jsonLd,
    og,
    meta,
    title: $('title').first().text().trim() || og['og:title'] || undefined,
    // 附带最终解析到的页面 URL，供调用方确认
    ...(ogUrl ? { resolvedUrl: absoluteUrl(ogUrl, url) } : {}),
    ...(canonical ? { canonicalUrl: absoluteUrl(canonical, url) } : {}),
  };
}

/** 提取页面内全部链接（绝对化，可选域名过滤） */
export function extractLinks($: CheerioAPI, baseUrl: string, filterDomains?: string[]): string[] {
  const links: string[] = [];
  $('a[href]').each((_, el) => {
    const href = $(el).attr('href') || '';
    if (!href || href.startsWith('javascript:') || href.startsWith('#')) return;
    const abs = absoluteUrl(href, baseUrl);
    if (filterDomains && filterDomains.length > 0) {
      try {
        const host = new URL(abs).hostname;
        if (!filterDomains.some(d => host === d || host.endsWith(`.${d}`))) return;
      } catch { return; }
    }
    links.push(abs);
  });
  return [...new Set(links)];
}

/** 提取页面内全部图片（绝对化） */
export function extractImages($: CheerioAPI, baseUrl: string): string[] {
  const images: string[] = [];
  $('img[src]').each((_, el) => {
    const src = $(el).attr('src') || '';
    if (!src) return;
    const abs = absoluteUrl(src, baseUrl);
    if (!images.includes(abs)) images.push(abs);
  });
  return images;
}

// ============================================================
// HTML → 文本 / HTML → Markdown（scrape_page 的 text / markdown 模式）
// ============================================================

/** 去掉脚本/样式后的纯文本（保留块级换行） */
export function htmlToText(html: string): string {
  const $ = cheerio.load(html);
  $('script, style, noscript, svg, template').remove();
  const root = $.root();
  root.find('br').replaceWith('\n');
  root.find('p, div, h1, h2, h3, h4, h5, h6, li, tr, blockquote, section, article').each((_, el) => {
    $(el).append('\n');
  });
  const text = root.text().replace(/\n{3,}/g, '\n\n').trim();
  return text;
}

/** 简单 HTML → Markdown（标题/段落/列表/链接/图片/代码块） */
export function htmlToMarkdown(html: string): string {
  const $ = cheerio.load(html);
  $('script, style, noscript, template, svg').remove();
  const lines: string[] = [];

  const walk = (el: Element) => {
    const $el = $(el);
    const tag = (el.tagName || '').toLowerCase();
    const isBlock = ['p', 'div', 'section', 'article', 'blockquote', 'ul', 'ol', 'li', 'tr', 'br'].includes(tag);

    if (tag === 'h1') { lines.push(`# ${$el.text().trim()}`); return; }
    if (tag === 'h2') { lines.push(`## ${$el.text().trim()}`); return; }
    if (tag === 'h3') { lines.push(`### ${$el.text().trim()}`); return; }
    if (tag === 'h4') { lines.push(`#### ${$el.text().trim()}`); return; }
    if (tag === 'h5') { lines.push(`##### ${$el.text().trim()}`); return; }
    if (tag === 'h6') { lines.push(`###### ${$el.text().trim()}`); return; }
    if (tag === 'a') {
      const href = $el.attr('href');
      const text = $el.text().trim();
      lines.push(href ? `[${text || href}](${href})` : text);
      return;
    }
    if (tag === 'img') {
      const src = $el.attr('src');
      const alt = $el.attr('alt') || '';
      lines.push(src ? `![${alt}](${src})` : '');
      return;
    }
    if (tag === 'li') { lines.push(`- ${$el.text().trim()}`); return; }
    if (tag === 'hr') { lines.push('---'); return; }
    if (tag === 'pre' || tag === 'code') {
      const code = $el.text().replace(/\n+$/, '').trim();
      if (code) lines.push('```\n' + code + '\n```');
      return;
    }
    if (tag === 'table') {
      const rows: string[][] = [];
      $el.find('tr').each((_, tr) => {
        const cells: string[] = [];
        $(tr).find('th, td').each((_, td) => { cells.push($(td).text().trim()); });
        if (cells.length) rows.push(cells);
      });
      if (rows.length) {
        lines.push(`| ${rows[0].join(' | ')} |`);
        lines.push(`| ${rows[0].map(() => '---').join(' | ')} |`);
        for (const row of rows.slice(1)) lines.push(`| ${row.join(' | ')} |`);
      }
      return;
    }

    // 普通块级：先输出直接文本，再递归子节点
    if (isBlock) {
      const directText = $el.contents().filter((_, c) => (c as AnyNode).type === 'text').text().trim();
      if (directText) lines.push(directText);
      if ($el.children().length > 0) {
        $el.children().each((_, child) => walk(child as Element));
      }
      return;
    }
    const text = $el.text().trim();
    if (text && !$el.find('a, img, li, table, pre, code, h1, h2, h3, h4, h5, h6').length) {
      lines.push(text);
    } else if (text && $el.children().length === 0) {
      lines.push(text);
    }
  };

  let children = $.root().children();
  // cheerio 1.x 会把片段包装成 <html><body>…</body></html>，需下钻到 body
  const firstTag = children.first().get(0)?.tagName;
  if (children.length === 1 && firstTag === 'html') {
    const body = children.find('body');
    if (body.length) children = body.children();
  }
  children.each((_, el) => walk(el as Element));

  return lines.filter(l => l !== '' && l !== '\n').join('\n').replace(/\n{3,}/g, '\n\n').trim();
}
