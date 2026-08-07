import { Router, Request, Response } from 'express';
import { searchAmazonThreads, getCategories, validateAmazonScraperInput } from '../services/amazon-scraper.js';
import { searchManufacturingParts, searchFirmwareParts, searchDevOpsParts } from '../services/deploy-scraper.js';
import { healthCheck } from '../services/firecrawl.js';
import { requireAuth } from '../middleware/auth.js';
import { MCP_HANDLERS } from '../services/crawler/tools.js';

const router = Router();

// ============================================================
// 内置爬虫工具（自研 Scrapy-mcp 通道）
// ============================================================

/**
 * POST /api/scrape/crawler/tools/:name
 * 调用内置爬虫工具，name 取值：
 *   crawl             - 抓取单页（CSS/XPath 提取或全文）
 *   scrape_page       - 按内置 spider 模板抓取商品页
 *   search_and_crawl  - 搜索引擎检索后抓取结果页
 *   extract_schema    - 从页面提取 JSON-LD / OpenGraph 结构化数据
 *   list_spiders      - 列出可用 spider（无参数）
 * 请求体为工具参数对象；未注册的工具返回 404。
 */
router.post('/crawler/tools/:name', requireAuth, async (req: Request, res: Response) => {
  const { name } = req.params;
  const handler = MCP_HANDLERS[name];
  if (!handler) {
    return res.status(404).json({
      success: false,
      error: `未知工具: ${name}，可用: ${Object.keys(MCP_HANDLERS).join(', ')}`,
    });
  }
  try {
    const result = await handler((req.body ?? {}) as Record<string, unknown>);
    return res.status(result.ok ? 200 : 400).json(result);
  } catch (err: any) {
    console.error(`[ScrapeRoute][crawler:${name}] Error:`, err);
    return res.status(500).json({
      success: false,
      error: err.message || 'Internal server error',
    });
  }
});

/**
 * GET /api/scrape/health
 * Firecrawl 采集通道健康检查（需登录）
 * 返回：{ enabled, configured, reachable, detail? }
 * - 未配置 API key 时三项均为 false，且不发任何网络请求
 */
router.get('/health', requireAuth, async (_req: Request, res: Response) => {
  try {
    return res.json(await healthCheck());
  } catch (err: any) {
    console.error('[ScrapeRoute][health] Error:', err);
    return res.status(500).json({
      success: false,
      error: err.message || 'Internal server error',
    });
  }
});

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
    // 使用 validateAmazonScraperInput 校验并清洗输入
    const validation = validateAmazonScraperInput(req.query as Record<string, unknown>);
    if (!validation.valid) {
      return res.status(400).json({
        success: false,
        error: validation.errors.join('; '),
        details: validation.errors,
      });
    }

    const result = await searchAmazonThreads(validation.data!);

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
router.get('/amazon-threads/categories', requireAuth, (_req: Request, res: Response) => {
  res.json({
    success: true,
    categories: getCategories(),
  });
});

// ============================================================
// 部署面板搜索路由
// ============================================================

/**
 * GET /api/scrape/deploy/manufacturing?q=...
 * 搜索制造部署相关 Amazon 产品（电子元器件、PCBA 工具）
 */
router.get('/deploy/manufacturing', requireAuth, async (req: Request, res: Response) => {
  try {
    const q = (req.query.q as string || '').trim();
    if (!q) {
      return res.status(400).json({
        success: false,
        error: 'Search query "q" is required',
      });
    }

    const result = await searchManufacturingParts(q);

    return res.json({
      success: result.success,
      source: result.source,
      results: result.results,
      error: result.error,
    });
  } catch (err: any) {
    console.error('[ScrapeRoute][manufacturing] Error:', err);
    return res.status(500).json({
      success: false,
      error: err.message || 'Internal server error',
    });
  }
});

/**
 * GET /api/scrape/deploy/firmware?q=...
 * 搜索固件部署相关 Amazon 产品（开发板、编程器）
 */
router.get('/deploy/firmware', requireAuth, async (req: Request, res: Response) => {
  try {
    const q = (req.query.q as string || '').trim();
    if (!q) {
      return res.status(400).json({
        success: false,
        error: 'Search query "q" is required',
      });
    }

    const result = await searchFirmwareParts(q);

    return res.json({
      success: result.success,
      source: result.source,
      results: result.results,
      error: result.error,
    });
  } catch (err: any) {
    console.error('[ScrapeRoute][firmware] Error:', err);
    return res.status(500).json({
      success: false,
      error: err.message || 'Internal server error',
    });
  }
});

/**
 * GET /api/scrape/deploy/devops?q=...
 * 搜索 DevOps 相关 Amazon 产品（IoT 网关、边缘计算设备）
 */
router.get('/deploy/devops', requireAuth, async (req: Request, res: Response) => {
  try {
    const q = (req.query.q as string || '').trim();
    if (!q) {
      return res.status(400).json({
        success: false,
        error: 'Search query "q" is required',
      });
    }

    const result = await searchDevOpsParts(q);

    return res.json({
      success: result.success,
      source: result.source,
      results: result.results,
      error: result.error,
    });
  } catch (err: any) {
    console.error('[ScrapeRoute][devops] Error:', err);
    return res.status(500).json({
      success: false,
      error: err.message || 'Internal server error',
    });
  }
});

export default router;
