import { Router, Request, Response } from 'express';
import sharp from 'sharp';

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
const IMAGE_RE = /^image\/(jpeg|png|webp|gif|avif|bmp|svg\+xml|x-icon|vnd\.microsoft\.icon)$/i;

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
 * 上限 200 条，TTL 10 分钟。生产环境可替换为 redis/磁盘缓存。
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
  if (cache.size >= CACHE_MAX) {
    // 简单淘汰：删除最早的一条
    const oldest = cache.keys().next().value;
    if (oldest) cache.delete(oldest);
  }
  cache.set(key, { at: Date.now(), body, type });
}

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
  } catch {
    res.status(400).json({ error: 'Invalid URL' });
    return;
  }

  // 可选参数：w=目标最大宽度（>0 时生成缩略图），ref=防盗链 Referer 透传
  const w = Math.min(Math.max(Number(req.query.w) || 0, 0), MAX_RESIZE_WIDTH);
  const ref = typeof req.query.ref === 'string' ? req.query.ref.slice(0, 500) : '';

  const cacheKey = `${targetUrl}|w=${w}|ref=${ref}`;
  const cached = cacheGet(cacheKey);
  if (cached) {
    res.setHeader('Content-Type', cached.type);
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('X-Image-Cache', 'hit');
    res.send(cached.body);
    return;
  }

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

    const upstream = await fetch(targetUrl, {
      headers,
      redirect: 'follow',
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
    });

    if (!upstream.ok) {
      // 统一返回 404：让前端 <img> 触发 onError 走兜底，而不是返回无法渲染的 JSON
      res.status(404).end();
      return;
    }

    const contentType = upstream.headers.get('content-type') || '';
    if (!IMAGE_RE.test(contentType.trim().split(';')[0])) {
      // 上游返回的不是图片（如 HTML 错误页 / 登录页），按失败处理
      console.warn(
        `[image-proxy] Non-image content-type "${contentType}" for ${targetUrl.slice(0, 120)}`
      );
      res.status(415).end();
      return;
    }

    // 10MB 上限：先看 Content-Length 预检，再流式读取并实时截断
    const declared = parseInt(upstream.headers.get('content-length') || '0', 10);
    if (declared > MAX_DOWNLOAD_BYTES) {
      console.warn(
        `[image-proxy] Upstream image exceeds 10MB limit (${declared} bytes): ${targetUrl.slice(0, 120)}`
      );
      res.status(404).end();
      return;
    }

    const buf = await readBodyWithLimit(upstream.body, MAX_DOWNLOAD_BYTES);
    if (!buf) {
      console.warn(
        `[image-proxy] Upstream image exceeded 10MB limit during download: ${targetUrl.slice(0, 120)}`
      );
      res.status(404).end();
      return;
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
          out = await sharp(buf, { failOn: 'none', animated: /gif/i.test(contentType) })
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

    cacheSet(cacheKey, out, outType);
    res.setHeader('Content-Type', outType);
    // 缩略图可长时间缓存（原图被替换时由 URL 变化自然失效）
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('X-Image-Cache', 'miss');
    res.send(out);
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : String(err);
    console.error(`[image-proxy] Failed to fetch ${targetUrl.slice(0, 120)}: ${message}`);
    // 与上游失败一样返回 404，交给前端兜底
    res.status(404).end();
  }
});

export default router;
