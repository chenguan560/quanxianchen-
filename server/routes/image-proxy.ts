import { Router, Request, Response } from 'express';
import sharp from 'sharp';
import dns from 'node:dns/promises';
import net from 'node:net';

const router = Router();

/* ------------------------------------------------------------------ */
/*  Constants                                                          */
/* ------------------------------------------------------------------ */

const UA =
  'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/125.0.0.0 Safari/537.36';
const UPSTREAM_TIMEOUT_MS = 8000;
const MAX_RESIZE_WIDTH = 2000;
// 上游图片下载大小上限（10MB）：防止恶意/异常超图一次性读入内存打爆进程
const MAX_DOWNLOAD_BYTES = 10 * 1024 * 1024;
// 超过该大小的图片不进内存缓存（大图让浏览器各自下载，避免缓存撑爆内存）
const MAX_CACHE_BYTES = 2 * 1024 * 1024;
const IMAGE_RE = /^image\/(jpeg|png|webp|gif|avif|bmp|svg\+xml|x-icon|vnd\.microsoft\.icon)$/i;

/* ------------------------------------------------------------------ */
/*  SSRF 防护：拒绝内网 / 环回 / 链路本地 / 保留地址                     */
/* ------------------------------------------------------------------ */

function ipv4ToUint(ip: string): number {
  const parts = ip.split('.').map(Number);
  return ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0;
}

function isPrivateIpv4(ip: string): boolean {
  const n = ipv4ToUint(ip);
  const inRange = (start: string, mask: number) => {
    const startN = ipv4ToUint(start);
    const shift = 32 - mask;
    return (n >>> shift) === (startN >>> shift);
  };
  return (
    inRange('0.0.0.0', 8) || // 本网络
    inRange('10.0.0.0', 8) || // 私网 A
    inRange('100.64.0.0', 10) || // CGNAT
    inRange('127.0.0.0', 8) || // 环回
    inRange('169.254.0.0', 16) || // 链路本地
    inRange('172.16.0.0', 12) || // 私网 B
    inRange('192.168.0.0', 16) || // 私网 C
    inRange('198.18.0.0', 15) || // 基准测试保留段
    inRange('224.0.0.0', 4) || // 组播
    inRange('240.0.0.0', 4) || // 保留
    ip === '255.255.255.255'
  );
}

function isPrivateIpv6(ip: string): boolean {
  const lower = ip.toLowerCase();
  // IPv4-mapped IPv6（::ffff:a.b.c.d）转成 IPv4 再判断
  const v4Mapped = lower.match(/^::ffff:(\d+\.\d+\.\d+\.\d+)$/);
  if (v4Mapped) return isPrivateIpv4(v4Mapped[1]);
  return (
    lower === '::' || // 未指定
    lower === '::1' || // 环回
    /^fe[89ab]/.test(lower) || // 链路本地 fe80::/10
    /^fc|^fd/.test(lower) || // ULA fc00::/7
    lower.startsWith('ff') // 组播
  );
}

/**
 * 校验目标主机是公网地址。域名会先做 DNS 解析并检查所有解析结果，
 * 任一结果命中内网段即拒绝（防 DNS rebinding 的最简单形态）。
 */
async function assertPublicTarget(hostname: string): Promise<boolean> {
  const lower = hostname.toLowerCase().replace(/\.$/, '');
  if (!lower || lower === 'localhost' || lower.endsWith('.localhost') || lower.endsWith('.local')) {
    return false;
  }
  const ipVersion = net.isIP(lower);
  if (ipVersion === 4) return !isPrivateIpv4(lower);
  if (ipVersion === 6) return !isPrivateIpv6(lower);
  try {
    // dns.promises.lookup 的 TS 类型暂不支持 signal，用 race 实现 3s 超时
    const addrs = await Promise.race([
      dns.lookup(lower, { all: true, verbatim: true }),
      new Promise<never>((_, reject) => setTimeout(() => reject(new Error('dns timeout')), 3000)),
    ]);
    if (addrs.length === 0) return false;
    return addrs.every(a =>
      a.family === 4 ? !isPrivateIpv4(a.address) : !isPrivateIpv6(a.address)
    );
  } catch {
    return false;
  }
}

/* ------------------------------------------------------------------ */
/*  读取 / 缓存 / 单飞                                                  */
/* ------------------------------------------------------------------ */

/**
 * 流式读取上游响应体，累计超过 limit 字节立即中止并返回 null。
 * 相比 arrayBuffer() 一次性读入，可防止超大图片耗尽进程内存。
 */
async function readBodyWithLimit(
  body: ReadableStream<Uint8Array> | null,
  limit: number
): Promise<Buffer | null> {
  if (!body) return null;
  const reader = body.getReader();
  const chunks: Buffer[] = [];
  let total = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      total += value.byteLength;
      if (total > limit) {
        await reader.cancel();
        return null;
      }
      chunks.push(Buffer.from(value));
    }
  } catch {
    return null;
  }
  return Buffer.concat(chunks);
}

/**
 * 简单内存缓存：key -> { at, body, type }
 * 上限 200 条、单条 ≤ 2MB、TTL 10 分钟。生产环境可替换为 redis/磁盘缓存。
 */
const cache = new Map<string, { at: number; body: Buffer; type: string }>();
const CACHE_MAX = 200;
const CACHE_TTL_MS = 10 * 60 * 1000;

function cacheGet(key: string): { body: Buffer; type: string } | undefined {
  const hit = cache.get(key);
  if (!hit) return undefined;
  if (Date.now() - hit.at > CACHE_TTL_MS) {
    cache.delete(key);
    return undefined;
  }
  return hit;
}

function cacheSet(key: string, body: Buffer, type: string) {
  if (body.length > MAX_CACHE_BYTES) return;
  if (cache.size >= CACHE_MAX) {
    // 简单淘汰：删除最早的一条
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  cache.set(key, { at: Date.now(), body, type });
}

// 单飞：同一 key 的并发请求共享一次上游拉取
const inflight = new Map<string, Promise<{ body: Buffer; type: string } | null>>();

/* ------------------------------------------------------------------ */
/*  GET /api/image-proxy?url=<encoded>&w=<maxWidth>&ref=<referer>      */
/* ------------------------------------------------------------------ */

router.get('/', async (req: Request, res: Response) => {
  const rawUrl = req.query.url as string | undefined;
  if (!rawUrl) {
    res.status(400).json({ error: 'Missing "url" query parameter' });
    return;
  }

  let targetUrl: string;
  try {
    targetUrl = decodeURIComponent(rawUrl);
    const parsed = new URL(targetUrl);
    if (parsed.protocol !== 'http:' && parsed.protocol !== 'https:') {
      throw new Error('non-http protocol');
    }
    if (!(await assertPublicTarget(parsed.hostname))) {
      console.warn(`[image-proxy] Blocked non-public target: ${parsed.hostname}`);
      res.status(400).json({ error: 'Invalid URL' });
      return;
    }
  } catch {
    res.status(400).json({ error: 'Invalid URL' });
    return;
  }

  // 可选参数：w=目标最大宽度（>0 时生成缩略图），ref=防盗链 Referer 透传
  const w = Math.min(Math.max(Number(req.query.w) || 0, 0), MAX_RESIZE_WIDTH);
  // 过滤 CR/LF，防止响应头注入
  const ref = typeof req.query.ref === 'string' ? req.query.ref.replace(/[\r\n]/g, '').slice(0, 500) : '';

  const cacheKey = `${targetUrl}|w=${w}|ref=${ref}`;
  const cached = cacheGet(cacheKey);
  if (cached) {
    res.setHeader('Content-Type', cached.type);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('X-Image-Cache', 'hit');
    res.send(cached.body);
    return;
  }

  const fetchImage = async (): Promise<{ body: Buffer; type: string } | null> => {
    // 注意：此处必须用全局 fetch 的 Response，而非 express 的 Response
    let upstream: globalThis.Response | undefined;
    try {
      const headers: Record<string, string> = {
        'User-Agent': UA,
        Accept: 'image/avif,image/webp,image/apng,image/*,*/*;q=0.8',
        'Accept-Language': 'en-US,en;q=0.9,zh-CN;q=0.8,zh;q=0.7',
      };
      if (ref) {
        // 部分 CDN 防盗链校验 Referer 白名单，允许按需透传
        headers['Referer'] = ref;
      }

      upstream = await fetch(targetUrl, {
        headers,
        redirect: 'follow',
        signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      });

      if (!upstream.ok) return null;

      const contentType = upstream.headers.get('content-type') || '';
      if (!IMAGE_RE.test(contentType.trim().split(';')[0])) {
        // 上游返回的不是图片（如 HTML 错误页 / 登录页），按失败处理
        console.warn(
          `[image-proxy] Non-image content-type "${contentType}" for ${targetUrl.slice(0, 120)}`
        );
        return null;
      }

      // 10MB 上限：先看 Content-Length 预检，再流式读取并实时截断
      const declared = parseInt(upstream.headers.get('content-length') || '0', 10);
      if (declared > MAX_DOWNLOAD_BYTES) {
        console.warn(
          `[image-proxy] Upstream image exceeds 10MB limit (${declared} bytes): ${targetUrl.slice(0, 120)}`
        );
        return null;
      }

      const buf = await readBodyWithLimit(upstream.body, MAX_DOWNLOAD_BYTES);
      if (!buf) {
        console.warn(
          `[image-proxy] Upstream image exceeded 10MB limit during download: ${targetUrl.slice(0, 120)}`
        );
        return null;
      }
      const isSvg = /svg/i.test(contentType);

      // 缩略图：仅当请求了 w 且非 SVG 且目标确实更宽时，才用 sharp 裁剪压缩
      let out = buf;
      let outType = contentType;
      if (w > 0 && !isSvg && buf.length > 0) {
        try {
          const meta = await sharp(buf, { failOn: 'none' }).metadata();
          if (meta.width && meta.width > w) {
            // 动图（gif/animated webp）只取第一帧，兼顾体积与速度
            out = await sharp(buf, {
              failOn: 'none',
              animated: /gif|webp/i.test(contentType),
            })
              .resize({ width: w, withoutEnlargement: true })
              .webp({ quality: 78 })
              .toBuffer();
            outType = 'image/webp';
          }
        } catch (sharpErr) {
          // sharp 处理失败（如损坏图片）时回退原图透传
          console.warn(
            `[image-proxy] Sharp resize failed for ${targetUrl.slice(0, 120)}: ${
              sharpErr instanceof Error ? sharpErr.message : String(sharpErr)
            }`
          );
          out = buf;
          outType = contentType;
        }
      }

      return { body: out, type: outType };
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      console.error(`[image-proxy] Failed to fetch ${targetUrl.slice(0, 120)}: ${message}`);
      // 确保未消费的响应体被释放，避免连接悬挂
      try {
        await upstream?.body?.cancel();
      } catch {
        /* ignore */
      }
      return null;
    }
  };

  // 单飞：合并并发请求；失败结果不缓存
  let promise = inflight.get(cacheKey);
  if (!promise) {
    promise = fetchImage().finally(() => inflight.delete(cacheKey));
    inflight.set(cacheKey, promise);
  }
  const result = await promise;

  if (!result) {
    // 统一返回 404：让前端 <img> 触发 onError 走兜底，而不是返回无法渲染的 JSON
    res.status(404).end();
    return;
  }

  cacheSet(cacheKey, result.body, result.type);
  const isSvg = /svg/i.test(result.type);
  res.setHeader('Content-Type', result.type);
  if (isSvg) {
    // SVG 可能内嵌脚本：沙箱化 + 禁止缓存，防 XSS 被持久化
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'none'; style-src 'unsafe-inline'; sandbox"
    );
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'no-store');
  } else {
    // 缩略图可长时间缓存（原图被替换时由 URL 变化自然失效）
    res.setHeader('Cache-Control', 'public, max-age=86400');
  }
  res.setHeader('X-Image-Cache', 'miss');
  res.send(result.body);
});

export default router;
