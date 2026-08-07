// ============================================================
// 最小 XPath → CSS 转换器
// cheerio 只支持 CSS 选择器。为兼容 Scrapy-mcp 的字段配置（CSS/XPath 双支持），
// 这里实现常用 XPath 子集的翻译：
//   //tag / //* / ./child / 后代路径
//   [@attr='v'] [@attr] [contains(@attr,'v')] [1]
// 无法安全翻译的复杂 XPath 会抛错，调用方应提示改用 CSS。
// ============================================================

export class XPathUnsupportedError extends Error {
  constructor(xpath: string, reason: string) {
    super(`XPath 暂不支持翻译: "${xpath}"（${reason}），请改用 CSS 选择器`);
    this.name = 'XPathUnsupportedError';
  }
}

/** 判断字符串是否为 XPath（CSS 不会以 / 或 .// 开头） */
export function isXPath(selector: string): boolean {
  const s = selector.trim();
  return s.startsWith('/') || s.startsWith('//') || s.startsWith('(');
}

/**
 * 将常用 XPath 子集转换为 CSS 选择器。
 * 支持：
 *  - 绝对路径 //div /div，相对路径 ./div，任意深度 //div//span
 *  - 通配 //*
 *  - 属性谓词 [@attr='v'] [@attr]（含单双引号）
 *    - [@class='x'] 是精确相等 → [class="x"]（不能用 .x，token 语义不同）
 *    - [@id='y'] 精确匹配 → #y
 *  - contains：[contains(@attr,'v')] → [attr*="v"]（子串匹配）；
 *    [contains(@class,'x')] → [class*="x"]（不能用 .x，token 语义不同）
 *  - 位置 [n]（转 :nth-of-type(n)，仅限带标签名时；通配 * 无法安全翻译会抛错）
 */
export function xpathToCss(xpath: string): string {
  const s = xpath.trim();
  if (s.startsWith('(')) {
    throw new XPathUnsupportedError(s, '括号表达式');
  }

  const isRelative = s.startsWith('.');
  let body = s;
  if (body.startsWith('.')) body = body.slice(1);
  if (body.startsWith('/')) body = body.slice(1);
  // body 现在形如: //div[@class='x']//a[1]
  body = body.replace(/^\/+/, '');
  if (!body) return '*';

  const segments = body.split('/').filter(seg => seg.length > 0 && seg !== '.');
  const cssSegments: string[] = [];

  for (let i = 0; i < segments.length; i++) {
    let seg = segments[i];
    const deep = seg.startsWith('//');
    if (deep) seg = seg.slice(2);
    // 已 split 过 /，所以这里的 // 只可能出现在段首（已处理）或作为路径分隔符残留
    seg = seg.replace(/^\/+/, '');

    // 提取标签名（谓词前的部分）
    const predStart = seg.search(/\[/);
    const tagPart = predStart === -1 ? seg : seg.slice(0, predStart);
    const preds = predStart === -1 ? [] : seg.slice(predStart).match(/\[[^\]]*\]/g) || [];

    let css = tagPart || '*';

    for (const pred of preds) {
      css = translatePredicate(pred, css, s);
    }

    // 段间连接：XPath / 表示后代关系（cheerio 中统一用空格即后代选择器，覆盖大多数场景）
    if (i > 0) {
      cssSegments.push(` ${css}`);
    } else {
      if (isRelative) {
        cssSegments.push(` ${css}`); // 相对上下文：从当前元素后代中找
      } else {
        cssSegments.push(css);
      }
    }
  }

  const result = cssSegments.join('').trim();
  if (!result) throw new XPathUnsupportedError(s, '无法解析');
  return result;
}

function translatePredicate(pred: string, css: string, orig: string): string {
  const inner = pred.slice(1, -1).trim();

  // [n] — 位置（CSS :nth-of-type 近似）。通配符 * 无法安全翻译：
  // *:nth-of-type(n) 仍会命中任意类型元素，位置语义丢失，直接抛错避免静默错误结果
  if (/^\d+$/.test(inner)) {
    if (css === '*') {
      throw new XPathUnsupportedError(orig, `位置谓词 [${inner}] 用于通配符 * 时无法安全翻译`);
    }
    const n = parseInt(inner, 10);
    return `${css}:nth-of-type(${n})`;
  }

  // [@attr='value'] / [@attr="value"]
  const attrVal = inner.match(/^@([\w-]+)\s*=\s*(['"])(.*?)\2$/);
  if (attrVal) {
    const [, attr, , value] = attrVal;
    // XPath [@class='x'] 是属性值精确相等；CSS .x 是 token 匹配，
    // class="x y" 在 XPath 中不命中但 .x 会命中——必须用属性选择器保持语义
    if (attr === 'class') return `${css}[class="${cssAttrEscape(value)}"]`;
    if (attr === 'id') return css === '*' ? `#${cssIdentEscape(value)}` : `${css}#${cssIdentEscape(value)}`;
    return `${css}[${attr}="${cssAttrEscape(value)}"]`;
  }

  // [@attr] — 存在属性
  const attrOnly = inner.match(/^@([\w-]+)$/);
  if (attrOnly) {
    return `${css}[${attrOnly[1]}]`;
  }

  // [contains(@attr,'v')] — 子串匹配。class 同样用 [class*="v"] 保持子串语义，
  // 不能用 .v（token 匹配会漏掉 class="main-container" 中的 "container"）
  const contains = inner.match(/^contains\(\s*@([\w-]+)\s*,\s*(['"])(.*?)\2\s*\)$/);
  if (contains) {
    const [, attr, , value] = contains;
    return `${css}[${attr}*="${cssAttrEscape(value)}"]`;
  }

  // [@attr='v1' and @attr2='v2'] — 组合谓词
  const andPreds = inner.split(/\s+and\s+/);
  if (andPreds.length > 1) {
    let result = css;
    for (const part of andPreds) {
      const wrapped = `[${part.trim()}]`;
      result = translatePredicate(wrapped, result, orig);
    }
    return result;
  }

  throw new XPathUnsupportedError(orig, `谓词 ${pred}`);
}

/** 属性值转义（用于 [attr="v"] 双引号内） */
function cssAttrEscape(value: string): string {
  return value.replace(/["\\]/g, '\\$&');
}

/** CSS 标识符转义（用于 #id 形式；保留 Unicode，转义其余特殊字符） */
function cssIdentEscape(value: string): string {
  return value.replace(/[^a-zA-Z0-9_\-\u00A0-\uFFFF]/g, '\\$&');
}
