import { Router, Request, Response } from 'express';
import { searchAmazonThreads, getCategories } from '../services/amazon-scraper.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();

/**
 * GET /api/scrape/amazon-threads
 * 搜索 Amazon 紧固件
 * Query Params:
 *   q       - 搜索关键词（如 "M3 screw"）
 *   category - 分类过滤（可选）
 *   limit   - 结果数量（默认 20）
 */
router.get('/amazon-threads', requireAuth, async (req: Request, res: Response) => {
  try {
    const q = (req.query.q as string || '').trim();
    if (!q) {
      return res.status(400).json({
        success: false,
        error: 'Search query "q" is required',
      });
    }

    const limit = Math.min(parseInt(req.query.limit as string || '20', 10) || 20, 50);
    const result = await searchAmazonThreads({ q, limit });

    return res.json(result);
  } catch (err: any) {
    console.error('[ScrapeRoute] Error:', err);
    return res.status(500).json({
      success: false,
      error: err.message || 'Internal server error',
    });
  }
});

/**
 * GET /api/scrape/amazon-threads/categories
 * 获取可用分类列表
 */
router.get('/amazon-threads/categories', (_req: Request, res: Response) => {
  res.json({
    success: true,
    categories: getCategories(),
  });
});

export default router;
