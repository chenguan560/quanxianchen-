import type { Request, Response, NextFunction } from 'express';
import { verifyToken } from '../utils/auth.js';

export interface AuthRequest extends Request {
  userId?: string;
  userEmail?: string;
}

export interface TokenPayload {
  userId: string;
  email: string;
}

/**
 * 从 Authorization 头解析 Bearer token（RFC 7235 规定 scheme 大小写不敏感）。
 * 返回 null 表示头部缺失/格式非法/token 为空。
 */
function parseBearerToken(header: string | undefined): string | null {
  if (!header) return null;
  const match = /^Bearer\s+(.+)$/i.exec(header.trim());
  if (!match || !match[1].trim()) return null;
  return match[1].trim();
}

/** 校验 verifyToken 返回的载荷结构完整，防止 undefined 挂载到请求对象 */
function resolvePayload(payload: TokenPayload | null): TokenPayload | null {
  if (!payload || typeof payload.userId !== 'string' || typeof payload.email !== 'string') {
    return null;
  }
  return payload;
}

/** 要求登录 —— 无 token 则返回 401 */
export function requireAuth(req: AuthRequest, res: Response, next: NextFunction): void {
  const token = parseBearerToken(req.headers.authorization);
  if (!token) {
    res.status(401).json({ success: false, error: '未登录，请先登录' });
    return;
  }

  const payload = resolvePayload(verifyToken(token));

  if (!payload) {
    res.status(401).json({ success: false, error: '登录已过期，请重新登录' });
    return;
  }

  req.userId = payload.userId;
  req.userEmail = payload.email;
  next();
}

/** 可选登录 —— 有 token 就解析，没有也放行 */
export function optionalAuth(req: AuthRequest, _res: Response, next: NextFunction): void {
  const token = parseBearerToken(req.headers.authorization);
  if (token) {
    const payload = resolvePayload(verifyToken(token));
    if (payload) {
      req.userId = payload.userId;
      req.userEmail = payload.email;
    }
  }
  next();
}
