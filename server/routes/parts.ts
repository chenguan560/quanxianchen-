// ============================================================
// 零部件数据路由 — 多平台搜索 / BOM 增强 / 文档图片
// ============================================================

import { Router, Request, Response } from 'express';
import { searchParts, enrichBomWithParts } from '../services/parts-scraper.js';
import { readProject } from '../utils/project-helpers.js';
import { requireAuth } from '../middleware/auth.js';
import { auditLog } from '../utils/audit-logger.js';
import type { PartSource } from '../../shared/types.js';

const router = Router();

/**
 * GET /api/parts/search?q=关键词&platform=all&limit=20
 * 搜索零部件（多平台）
 */
router.get('/search', requireAuth, async (req: Request, res: Response) => {
  try {
    const q = (req.query.q as string || '').trim();
    if (!q) {
      return res.status(400).json({ success: false, error: '搜索关键词 q 必填' });
    }

    const platform = (req.query.platform as string || 'all') as any;
    const limit = Math.min(parseInt(req.query.limit as string || '20', 10) || 20, 50);

    const result = await searchParts({ q, platform, limit });

    auditLog({
      timestamp: new Date().toISOString(),
      action: 'PARTS_SEARCH',
      result: result.success ? 'SUCCESS' : 'FAILURE',
      detail: `Search: "${q}", platform: ${platform}, results: ${result.results.length}`,
    });

    return res.json(result);
  } catch (err: any) {
    console.error('[PartsRoute] Search error:', err);
    auditLog({
      timestamp: new Date().toISOString(),
      action: 'PARTS_SEARCH',
      result: 'FAILURE',
      detail: `Search failed: ${err.message || 'Internal error'}`,
    });
    return res.status(500).json({ success: false, error: err.message || 'Internal error' });
  }
});

/**
 * POST /api/parts/:id/enrich
 * 为指定项目的 BOM 批量匹配零部件数据（含图片/价格）
 * 将结果写入 project.part.sources
 */
router.post('/:id/enrich', requireAuth, async (req: Request, res: Response) => {
  try {
    const project = readProject(req.params.id);
    if (!project) {
      return res.status(404).json({ success: false, error: 'Project not found' });
    }

    const currentVersion = project.versions[project.currentVersionIndex];
    if (!currentVersion) {
      return res.status(400).json({ success: false, error: 'No current version' });
    }

    const bomItems = currentVersion.bom.items.map(item => ({
      id: item.id,
      name: item.name,
      category: item.category,
    }));

    const enriched = await enrichBomWithParts(bomItems);

    // 写回 project.part.sources
    // 拍平为 PartSource[]（Part.sources 是扁平数组）
    const sources: PartSource[] = [];
    for (const parts of Object.values(enriched)) {
      sources.push(...parts);
    }
    currentVersion.part.sources = sources;

    // 保存
    const { saveProject } = await import('../utils/project-helpers.js');
    await saveProject(project);

    auditLog({
      timestamp: new Date().toISOString(),
      action: 'PARTS_ENRICH',
      result: 'SUCCESS',
      resourceId: project.id,
      detail: `Enriched ${Object.keys(enriched).length} BOM items with part sources`,
    });

    return res.json({ success: true, enriched: Object.keys(enriched).length, sources });
  } catch (err: any) {
    console.error('[PartsRoute] Enrich error:', err);
    return res.status(500).json({ success: false, error: err.message || 'Internal error' });
  }
});

/**
 * GET /api/parts/search/:category?q=关键词&limit=20
 * 按分类搜索零部件（category 可以是平台名或元器件分类）
 */
router.get('/search/:category', requireAuth, async (req: Request, res: Response) => {
  try {
    const q = (req.query.q as string || '').trim();
    if (!q) {
      return res.status(400).json({ success: false, error: '搜索关键词 q 必填' });
    }

    const category = req.params.category.toLowerCase();
    const limit = Math.min(parseInt(req.query.limit as string || '20', 10) || 20, 50);

    // 如果 category 是已知平台，按平台过滤；否则作为搜索上下文前缀
    const knownPlatforms = ['amazon', 'ebay', 'baishitong', 'taobao', '1688', 'lcsc'];
    const platform = knownPlatforms.includes(category) ? category as any : 'all';
    const query = knownPlatforms.includes(category) ? q : `${category} ${q}`;

    const result = await searchParts({ q: query, platform, limit });

    auditLog({
      timestamp: new Date().toISOString(),
      action: 'PARTS_SEARCH_BY_CATEGORY',
      result: result.success ? 'SUCCESS' : 'FAILURE',
      detail: `Category: "${category}", search: "${q}", platform: ${platform}, results: ${result.results.length}`,
    });

    return res.json(result);
  } catch (err: any) {
    console.error('[PartsRoute] SearchByCategory error:', err);
    return res.status(500).json({ success: false, error: err.message || 'Internal error' });
  }
});

/**
 * GET /api/parts/images?q=关键词&limit=10
 * 获取零部件图片（用于文档模块）
 */
router.get('/images', requireAuth, async (req: Request, res: Response) => {
  try {
    const q = (req.query.q as string || '').trim();
    if (!q) {
      return res.status(400).json({ success: false, error: '搜索关键词 q 必填' });
    }

    const limit = Math.min(parseInt(req.query.limit as string || '10', 10) || 10, 30);
    const result = await searchParts({ q, limit, useFallback: false });

    const images = result.results
      .filter(r => r.imageUrl)
      .map(r => ({
        title: r.title,
        imageUrl: r.imageUrl!,
        platform: r.platform,
        price: r.price,
        currency: r.currency,
        url: r.url,
      }));

    return res.json({ success: true, query: q, images, total: images.length });
  } catch (err: any) {
    console.error('[PartsRoute] Images error:', err);
    return res.status(500).json({ success: false, error: err.message || 'Internal error' });
  }
});

export default router;
