import { describe, it, expect } from 'vitest';
import * as cheerio from 'cheerio';
import type { FieldRule } from './types.js';
import {
  absoluteUrl,
  extractField,
  extractItem,
  extractSchema,
  extractLinks,
  extractImages,
  htmlToText,
  htmlToMarkdown,
} from './extractors.js';
import { XPathUnsupportedError } from './xpath.js';

const BASE = 'https://example.com/path/page.html';

function load(html: string) {
  return cheerio.load(html);
}

describe('absoluteUrl', () => {
  it('拼接相对路径', () => {
    expect(absoluteUrl('/a/b', BASE)).toBe('https://example.com/a/b');
    expect(absoluteUrl('c.html', 'https://example.com/dir/')).toBe('https://example.com/dir/c.html');
  });
  it('协议相对 URL 使用页面协议', () => {
    expect(absoluteUrl('//cdn.x.com/i.png', BASE)).toBe('https://cdn.x.com/i.png');
  });
  it('绝对 URL 与空值原样返回', () => {
    expect(absoluteUrl('https://other.com/x', BASE)).toBe('https://other.com/x');
    expect(absoluteUrl('', BASE)).toBe('');
  });
});

describe('extractField', () => {
  const $ = load(`
    <html><body>
      <h1>  Hello World </h1>
      <a class="link" href="/go/1">链接一</a>
      <ul><li>A</li><li>B</li><li>C</li></ul>
      <p class="price">价格：12.5元</p>
      <p class="num">共 42 条</p>
      <div class="box"><span>inner</span></div>
    </body></html>
  `);

  it('text 类型：取首个匹配并 trim', () => {
    expect(extractField($, undefined, { selector: 'h1' }, BASE)).toBe('Hello World');
  });

  it('attr 类型', () => {
    expect(extractField($, undefined, { selector: 'a.link', type: 'attr', attr: 'href' }, BASE)).toBe('/go/1');
  });

  it('html 类型返回元素外 HTML', () => {
    const v = extractField($, undefined, { selector: '.box', type: 'html' }, BASE) as string;
    expect(v).toContain('<div class="box">');
    expect(v).toContain('<span>inner</span>');
  });

  it('multiple:true 返回数组', () => {
    const v = extractField($, undefined, { selector: 'li', multiple: true }, BASE) as string[];
    expect(v).toEqual(['A', 'B', 'C']);
  });

  it('regex 提取捕获组', () => {
    const v = extractField($, undefined, { selector: '.price', regex: '价格：([0-9.]+)元' }, BASE);
    expect(v).toBe('12.5');
  });

  it('transform: int / float / strip / lower / upper', () => {
    expect(extractField($, undefined, { selector: '.num', transform: 'int' }, BASE)).toBe(42);
    expect(extractField($, undefined, { selector: '.price', transform: 'float' }, BASE)).toBe(12.5);
    expect(extractField($, undefined, { selector: 'h1', transform: 'lower' }, BASE)).toBe('hello world');
    expect(extractField($, undefined, { selector: 'h1', transform: ['strip', 'upper'] }, BASE)).toBe('HELLO WORLD');
  });

  it('transform: absolute_url 拼接绝对地址', () => {
    const v = extractField($, undefined, { selector: 'a.link', type: 'attr', attr: 'href', transform: 'absolute_url' }, BASE);
    expect(v).toBe('https://example.com/go/1');
  });

  it('无匹配时返回 undefined，default 生效', () => {
    expect(extractField($, undefined, { selector: '.missing' }, BASE)).toBeUndefined();
    expect(extractField($, undefined, { selector: '.missing', default: 'N/A' }, BASE)).toBe('N/A');
  });

  it('支持 XPath 选择器，不支持的结构抛错', () => {
    expect(extractField($, undefined, { selector: '//h1' }, BASE)).toBe('Hello World');
    expect(() => extractField($, undefined, { selector: '(//h1)[1]' }, BASE)).toThrow(XPathUnsupportedError);
  });
});
describe('extractItem', () => {
  const $ = load(`
    <div class="item">
      <h2 class="t">商品A</h2>
      <span class="p">9.9</span>
      <a class="u" href="/p/1">详情</a>
    </div>
    <div class="item">
      <h2 class="t">商品B</h2>
      <span class="p">19.9</span>
    </div>
  `);
  const fields: Record<string, FieldRule> = {
    title: { selector: '.t' },
    price: { selector: '.p', transform: 'float' },
    url: { selector: '.u', type: 'attr', attr: 'href', transform: 'absolute_url' },
  };

  it('在容器内提取整条记录', () => {
    const first = $('.item').first().get(0);
    if (!first) throw new Error('test fixture missing');
    const item = extractItem($, first, fields, BASE);
    expect(item).toEqual({
      title: '商品A',
      price: 9.9,
      url: 'https://example.com/p/1',
    });
  });

  it('容器内缺失字段返回 undefined', () => {
    const second = $('.item').eq(1).get(0);
    if (!second) throw new Error('test fixture missing');
    const item = extractItem($, second, fields, BASE);
    expect(item.url).toBeUndefined();
    expect(item.title).toBe('商品B');
  });
});

describe('extractSchema', () => {
  it('提取 JSON-LD（对象与数组）、og、meta、title', () => {
    const $ = load(`
      <title>页面标题</title>
      <script type="application/ld+json">{"@type":"Product","name":"螺丝"}</script>
      <script type="application/ld+json">[{"@type":"Offer","price":"1.5"},{"@type":"Review","rating":5}]</script>
      <script type="application/ld+json">这不是合法JSON</script>
      <meta property="og:title" content="OG标题">
      <meta property="og:url" content="/og/1">
      <meta name="description" content="页面描述">
      <link rel="canonical" href="/canonical">
    `);
    const s = extractSchema($, BASE);
    expect(s.jsonLd).toHaveLength(3);
    expect(s.jsonLd[0]).toEqual({ '@type': 'Product', name: '螺丝' });
    expect(s.jsonLd[1].price).toBe('1.5');
    expect(s.og['og:title']).toBe('OG标题');
    expect(s.meta.description).toBe('页面描述');
    expect(s.title).toBe('页面标题');
    expect(s.resolvedUrl).toBe('https://example.com/og/1');
    expect(s.canonicalUrl).toBe('https://example.com/canonical');
  });

  it('无 title 时回退 og:title', () => {
    const $ = load('<meta property="og:title" content="OG标题">');
    expect(extractSchema($, BASE).title).toBe('OG标题');
  });
});

describe('extractLinks', () => {
  const $ = load(`
    <a href="/a">A</a>
    <a href="https://other.com/x">X</a>
    <a href="#section">锚点</a>
    <a href="javascript:void(0)">脚本</a>
    <a href="/a">重复</a>
    <a href="/sub/b">B</a>
  `);

  it('绝对化、去重、过滤锚点与 javascript:', () => {
    const links = extractLinks($, BASE);
    expect(links).toEqual([
      'https://example.com/a',
      'https://other.com/x',
      'https://example.com/sub/b',
    ]);
  });

  it('filterDomains 只保留指定域（含子域）', () => {
    const links = extractLinks($, BASE, ['example.com']);
    expect(links).toEqual(['https://example.com/a', 'https://example.com/sub/b']);
  });
});

describe('extractImages', () => {
  it('绝对化并去重', () => {
    const $ = load(`
      <img src="/img/1.png">
      <img src="https://cdn.x.com/2.png">
      <img src="/img/1.png">
    `);
    expect(extractImages($, BASE)).toEqual([
      'https://example.com/img/1.png',
      'https://cdn.x.com/2.png',
    ]);
  });
});

describe('htmlToText', () => {
  it('移除脚本样式并保留块级换行', () => {
    const text = htmlToText(`
      <p>第一段</p><script>alert(1)</script><style>p{}</style>
      <p>第二段<br>换行</p>
    `);
    expect(text).toContain('第一段');
    expect(text).toContain('第二段');
    expect(text).toContain('换行');
    expect(text).not.toContain('alert');
    expect(text).not.toContain('p{}');
    expect(text).toContain('\n');
  });
});

describe('htmlToMarkdown', () => {
  it('标题 / 链接 / 图片 / 列表', () => {
    const md = htmlToMarkdown(`
      <h1>大标题</h1>
      <p>正文 <a href="/x">链接</a></p>
      <ul><li>项目一</li><li>项目二</li></ul>
      <img src="/i.png" alt="图">
    `);
    expect(md).toContain('# 大标题');
    expect(md).toContain('[链接](/x)');
    expect(md).toContain('- 项目一');
    expect(md).toContain('![图](/i.png)');
  });

  it('表格转管道表', () => {
    const md = htmlToMarkdown(`
      <table>
        <tr><th>名称</th><th>价格</th></tr>
        <tr><td>螺丝</td><td>1.5</td></tr>
      </table>
    `);
    expect(md).toContain('| 名称 | 价格 |');
    expect(md).toContain('| --- | --- |');
    expect(md).toContain('| 螺丝 | 1.5 |');
  });

  it('代码块', () => {
    const md = htmlToMarkdown('<pre><code>const a = 1;</code></pre>');
    expect(md).toContain('```');
    expect(md).toContain('const a = 1;');
  });
});
