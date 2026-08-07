/**
 * 外部链接安全工具：阻止 javascript:/data: 等危险协议注入 href。
 *
 * 爬虫数据/上游 URL 来自外部页面，若直接渲染为 <a href>，
 * `javascript:alert(1)` 之类的值会形成 XSS（React 不会拦截 href 中的伪协议）。
 * 所有外部链接渲染前都应经过 safeExternalUrl 校验。
 */

/** 允许的协议白名单（http/https 之外仅放行 mailto/tel） */
const SAFE_PROTOCOLS = ['http:', 'https:', 'mailto:', 'tel:'];

/**
 * 校验并返回安全的 URL；不安全（协议不在白名单 / 解析失败 / 含控制字符）返回空字符串。
 * 空字符串时调用方应隐藏链接或降级为纯文本。
 */
export function safeExternalUrl(url: string | undefined | null): string {
  if (!url) return '';
  // 过滤控制字符与空白，防协议伪装（如 "java\tscript:"）
  const cleaned = url.replace(/[\u0000-\u001f\u007f\s]/g, '');
  if (!cleaned) return '';
  try {
    const parsed = new URL(cleaned);
    if (!SAFE_PROTOCOLS.includes(parsed.protocol)) return '';
    return cleaned;
  } catch {
    // 非绝对 URL：相对路径在当前站点上下文打开是安全的（同源），放行
    if (/^[a-zA-Z][a-zA-Z0-9+.-]*:/.test(cleaned)) return ''; // 伪协议
    return cleaned;
  }
}

/** 是否为可安全打开的 URL（用于条件渲染链接） */
export function isSafeUrl(url: string | undefined | null): boolean {
  return safeExternalUrl(url) !== '';
}
