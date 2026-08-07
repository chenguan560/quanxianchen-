// ============================================================
// express-rate-limit 限流配置
// ============================================================

import rateLimit from 'express-rate-limit';

/** 全局通用限流：300 req / 15 min per IP */
export const globalLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  limit: 300,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: '请求过于频繁，请稍后再试' },
});

/** AI 生成限流：10 req / 1 min per IP（防计费攻击） */
export const generateLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: '生成请求过于频繁，请 1 分钟后再试' },
});

/** 设置修改限流：20 req / 5 min per IP */
export const settingsLimiter = rateLimit({
  windowMs: 5 * 60 * 1000,
  limit: 20,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: '设置修改过于频繁，请稍后再试' },
});

/** 项目写操作限流：30 req / 1 min per IP（create, modify, snapshot, rollback, fork 等） */
export const projectWriteLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: '操作过于频繁，请稍后再试' },
});

/** 认证限流：5 req / 1 min per IP（防暴力破解） */
export const authLimiter = rateLimit({
  windowMs: 60 * 1000,
  limit: 5,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, error: '登录/注册请求过于频繁，请稍后再试' },
});
