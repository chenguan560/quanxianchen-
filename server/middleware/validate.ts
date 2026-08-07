// ============================================================
// Zod 校验中间件工厂 — 替换所有手写 typeof 校验
// ============================================================

import { type Request, type Response, type NextFunction } from 'express';
import type { ZodSchema } from 'zod';

/**
 * 通用 body 校验中间件工厂（泛型化，保留清洗后的类型信息）
 * - 异步解析（safeParseAsync），避免同步阻塞事件循环
 * - 校验失败返回 400 + 结构化错误详情
 * - 校验成功将清洗后的数据写回 req.body，继续传递
 * - 校验器自身抛出的异常交给全局错误中间件处理
 */
export function validate<T>(schema: ZodSchema<T>) {
  return async (req: Request, res: Response, next: NextFunction): Promise<void> => {
    try {
      const result = await schema.safeParseAsync(req.body);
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
      // 用 Zod 清洗/转换后的数据替换原始 body（类型为 T）
      req.body = result.data;
      next();
    } catch (err) {
      // 畸形 JSON 等解析期异常 → 交给全局错误中间件，避免裸 500
      next(err);
    }
  };
}
