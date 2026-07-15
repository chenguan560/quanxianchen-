// ============================================================
// Zod 校验中间件工厂 — 替换所有手写 typeof 校验
// ============================================================

import { type Request, type Response, type NextFunction } from 'express';
import type { ZodSchema } from 'zod';

/**
 * 通用 body 校验中间件工厂
 * - 校验失败返回 400 + 结构化错误详情
 * - 校验成功将清洗后的数据写回 req.body，继续传递
 */
export function validate(schema: ZodSchema) {
  return (req: Request, res: Response, next: NextFunction): void => {
    const result = schema.safeParse(req.body);
    if (!result.success) {
      res.status(400).json({
        success: false,
        error: '请求参数校验失败',
        details: result.error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      });
      return;
    }
    // 用 Zod 清洗/转换后的数据替换原始 body
    req.body = result.data;
    next();
  };
}
