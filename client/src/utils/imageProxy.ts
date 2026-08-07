/**
 * 将外部图片 URL 转换为经由服务端 /api/image-proxy 代理的 URL，
 * 从而绕过浏览器的 mixed-content / referrer 限制。
 *
 * @param url 原始图片 URL（绝对或相对）
 * @param opts 可选参数：
 *   - w: 目标最大宽度（>0 时服务端用 sharp 生成 webp 缩略图，列表场景可大幅省流量）
 *   - ref: 防盗链 Referer 透传（部分 CDN 校验 Referer 白名单时使用）
 * @returns 代理后的 URL，或空字符串（入参为空时）
 */
export interface ProxyImageOptions {
  w?: number;
  ref?: string;
}

export function proxyImage(
  url: string | undefined | null,
  opts?: ProxyImageOptions
): string {
  if (!url) return '';
  // data: URI / 本站代理地址 / blob: 不代理
  if (url.startsWith('data:') || url.startsWith('/api/') || url.startsWith('blob:')) {
    return url;
  }
  // 只代理绝对 http(s) URL
  if (!url.startsWith('http://') && !url.startsWith('https://')) {
    return url;
  }
  const params = new URLSearchParams({ url });
  if (opts?.w && opts.w > 0) {
    params.set('w', String(Math.min(Math.floor(opts.w), 2000)));
  }
  if (opts?.ref) {
    // 过滤 CR/LF 等控制字符：ref 会被服务端解码后拼入 Referer 请求头，
    // 裸 CR/LF 会造成 HTTP 请求头注入
    const ref = opts.ref.replace(/[\u0000-\u001f\u007f]/g, '').slice(0, 500);
    if (ref) {
      params.set('ref', ref);
    }
  }
  return `/api/image-proxy?${params.toString()}`;
}
