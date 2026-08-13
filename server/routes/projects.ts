// ============================================================
// 项目基础 CRUD 路由
// ============================================================

import { Router, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { readProject, saveProject, syncTopLevelFields } from '../utils/project-helpers.js';
import { toMechPreview } from '../../shared/lib/mechPreview.js';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { updateTitleSchema } from '../validation/schemas.js';
import { auditLog } from '../utils/audit-logger.js';
import { projectWriteLimiter } from '../middleware/rateLimiter.js';
import {
  enrichAlternativesWithImages,
  enrichMechWithImages,
  enrichInstructionsWithImages,
  getSvgPlaceholder,
  isFakeImageUrl,
} from '../services/amazon-scraper.js';
import type { ModificationResult } from '../../shared/industrial-types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', 'data');

const router = Router();

// =====================
//  公开项目（社区画廊）
// =====================

// GET /api/projects/published — list published & public projects
router.get('/published', (req: Request, res: Response) => {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      res.json({ success: true, projects: [] });
      return;
    }

    const files = fs.readdirSync(DATA_DIR).filter(f => f.endsWith('.json'));
    const projects = files.map(file => {
      const project = readProject(file.replace('.json', ''));
      if (!project) return null;
      const pub = project.publish;
      // 只返回已发布且可见性为 public 的项目
      if (!pub?.isPublished || pub.visibility !== 'public') return null;
      return {
        id: project.id,
        title: project.title,
        prompt: project.prompt,
        createdAt: project.createdAt,
        versionCount: project.versions.length,
        currentVersionLabel: project.versions[project.currentVersionIndex]?.versionLabel || 'v1.0',
        mechPreview: toMechPreview(project.mech),
        coverImage: pub.coverImage,
        tags: pub.tags,
        authorName: pub.authorName,
        isPublished: pub.isPublished,
        visibility: pub.visibility,
        publishedAt: pub.publishedAt,
      };
    }).filter(Boolean);

    // 按发布时间倒序
    projects.sort((a: any, b: any) => {
      const aTime = a.publishedAt || a.createdAt;
      const bTime = b.publishedAt || b.createdAt;
      return new Date(bTime).getTime() - new Date(aTime).getTime();
    });

    res.json({ success: true, projects });
  } catch (error: any) {
    console.error('[projects] Published list error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// =====================
//  项目列表
// =====================

// GET /api/projects — list all projects (summary only)
// Supports query parameters:
//   search: string — case-insensitive title filter
//   sort: 'createdAt' | 'title' — sort field (default: createdAt descending)
router.get('/', (req: Request, res: Response) => {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      res.json({ success: true, projects: [] });
      return;
    }

    const { search, sort } = req.query;

    const files = fs.readdirSync(DATA_DIR).filter(f => f.endsWith('.json'));
    let projects = files.map(file => {
      const project = readProject(file.replace('.json', ''));
      if (!project) return null;
      return {
        id: project.id,
        title: project.title,
        prompt: project.prompt,
        createdAt: project.createdAt,
        versionCount: project.versions.length,
        currentVersionLabel: project.versions[project.currentVersionIndex]?.versionLabel || 'v1.0',
        mechPreview: toMechPreview(project.mech),
      };
    }).filter(Boolean);

    // 搜索过滤：按 title 模糊匹配（大小写不敏感）
    if (search && typeof search === 'string' && search.trim().length > 0) {
      const q = search.trim().toLowerCase();
      projects = projects.filter((p: any) => p.title.toLowerCase().includes(q));
    }

    // 排序
    if (sort === 'title') {
      projects.sort((a: any, b: any) => a.title.localeCompare(b.title));
    } else {
      projects.sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());
    }

    res.json({ success: true, projects });
  } catch (error: any) {
    console.error('[projects] List error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// =====================
//  获取单个项目
// =====================

// GET /api/projects/:id — get full project
// 返回前对当前版本做纯内存图片兜底（BOM 缺失 → 内联 SVG 占位；mech/instructions → 复用 BOM 图片），
// 不触发任何网络请求、不写盘，数据本身不变。
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const project = readProject(req.params.id);
    if (!project) {
      res.status(404).json({ success: false, error: 'Project not found' });
      return;
    }

    const version = project.versions[project.currentVersionIndex];
    if (version) {
      const bomItems = version.bom?.items || [];
      // BOM 缺失图片 → 内联 SVG 占位（不写盘，仅响应时兜底）
      version.bom = {
        ...version.bom,
        items: bomItems.map(item =>
          item.imageUrl && !isFakeImageUrl(item.imageUrl)
            ? item
            : { ...item, imageUrl: getSvgPlaceholder(item.name) },
        ),
      };
      // mech / instructions：复用 BOM 图片（含 SVG 占位），仍是纯内存操作
      const bomForMatch = version.bom.items;
      if (version.mech?.components?.length) {
        version.mech = {
          ...version.mech,
          components: await enrichMechWithImages(version.mech.components, bomForMatch, { noNetwork: true }),
        };
      }
      if (version.instructions?.steps?.length) {
        version.instructions = { ...version.instructions, steps: enrichInstructionsWithImages(version.instructions.steps, bomForMatch) };
      }
    }

    res.json({ success: true, project });
  } catch (error: any) {
    console.error('[projects] Get error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// =====================
//  更新项目标题
// =====================

// PATCH /api/projects/:id/title
router.patch('/:id/title', requireAuth, projectWriteLimiter, validate(updateTitleSchema), async (req: Request, res: Response) => {
  try {
    const project = readProject(req.params.id);
    if (!project) {
      res.status(404).json({ success: false, error: 'Project not found' });
      return;
    }

    const { title } = req.body;

    project.title = title.trim();
    await saveProject(project);

    auditLog({
      timestamp: new Date().toISOString(),
      action: 'PROJECT_UPDATE',
      result: 'SUCCESS',
      resourceId: project.id,
      detail: `Title updated to: "${title.trim()}"`,
    });

    res.json({ success: true, project });
  } catch (error: any) {
    console.error('[projects] Update title error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// =====================
//  发布项目
// =====================

// POST /api/projects/:id/publish — 发布/取消发布项目
router.post('/:id/publish', requireAuth, projectWriteLimiter, async (req: Request, res: Response) => {
  try {
    const project = readProject(req.params.id);
    if (!project) {
      res.status(404).json({ success: false, error: 'Project not found' });
      return;
    }

    const now = new Date().toISOString();
    const { isPublished, visibility, coverImage, tags, authorName } = req.body;

    // 取消发布
    if (isPublished === false) {
      project.publish = {
        ...project.publish,
        isPublished: false,
        visibility: project.publish?.visibility || 'private',
        exportFormats: project.publish?.exportFormats || ['pdf', 'html', 'markdown'],
      };

      await saveProject(project);

      auditLog({
        timestamp: now,
        action: 'PROJECT_UNPUBLISH',
        result: 'SUCCESS',
        resourceId: project.id,
        detail: `Project "${project.title}" unpublished at ${now}`,
      });

      res.json({ success: true, isPublished: false });
      return;
    }

    // 发布（保留已有字段，合并传入的自定义字段）
    project.publish = {
      isPublished: true,
      publishedAt: project.publish?.publishedAt || now,
      visibility: visibility || project.publish?.visibility || 'public',
      coverImage: coverImage !== undefined ? coverImage : project.publish?.coverImage,
      tags: tags !== undefined ? tags : project.publish?.tags,
      authorName: authorName !== undefined ? authorName : project.publish?.authorName,
      exportFormats: project.publish?.exportFormats || ['pdf', 'html', 'markdown'],
      publicUrl: project.publish?.publicUrl || `/projects/${project.id}`,
      license: project.publish?.license || 'CC-BY-NC-4.0',
      versionTag: project.versions[project.currentVersionIndex]?.versionLabel || 'v1.0',
    };

    await saveProject(project);

    auditLog({
      timestamp: now,
      action: 'PROJECT_PUBLISH',
      result: 'SUCCESS',
      resourceId: project.id,
      detail: `Project "${project.title}" published at ${now}`,
    });

    res.json({
      success: true,
      isPublished: true,
      publishedAt: project.publish.publishedAt,
      link: project.publish.publicUrl,
    });
  } catch (error: any) {
    console.error('[projects] Publish error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// =====================
//  删除项目
// =====================

// DELETE /api/projects/:id
router.delete('/:id', requireAuth, (req: Request, res: Response) => {
  try {
    const { id } = req.params;
    // 安全 ID 格式校验（防路径穿越）：UUID v4 或短 ID（8 位字母数字）
    const SAFE_ID_RE = /^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$|^[0-9a-z]{8}$/i;
    if (!SAFE_ID_RE.test(id)) {
      res.status(400).json({ success: false, error: 'Invalid project ID format' });
      return;
    }
    const filePath = path.join(DATA_DIR, `${id}.json`);
    if (!fs.existsSync(filePath)) {
      res.status(404).json({ success: false, error: 'Project not found' });
      return;
    }
    fs.unlinkSync(filePath);

    auditLog({
      timestamp: new Date().toISOString(),
      action: 'PROJECT_DELETE',
      result: 'SUCCESS',
      resourceId: req.params.id,
    });

    res.json({ success: true, message: 'Project deleted' });
  } catch (error: any) {
    console.error('[projects] Delete error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// =====================
//  布线数据增强
// =====================

// POST /api/projects/:id/enrich-wiring — 对当前版本的布线做类型标准化/颜色修复
router.post('/:id/enrich-wiring', requireAuth, projectWriteLimiter, async (req: Request, res: Response) => {
  try {
    const project = readProject(req.params.id);
    if (!project) {
      res.status(404).json({ success: false, error: 'Project not found' });
      return;
    }

    const version = project.versions[project.currentVersionIndex];
    if (!version) {
      res.status(400).json({ success: false, error: 'No current version' });
      return;
    }

    const wiring = version.wiring;
    if (!wiring || !wiring.connections) {
      res.status(400).json({ success: false, error: 'No wiring data in current version' });
      return;
    }

    // 标准化 connection 类型字段
    const normalized = wiring.connections.map(conn => ({
      ...conn,
      type: conn.type || 'wire' as const,
      color: conn.color || '#333333',
    }));

    wiring.connections = normalized;

    // 清理无 from/to 的孤立连线
    wiring.connections = wiring.connections.filter(
      c => c.from && c.to
    );

    await saveProject(project);

    auditLog({
      timestamp: new Date().toISOString(),
      action: 'WIRING_ENRICH',
      result: 'SUCCESS',
      resourceId: project.id,
      detail: `Normalized ${normalized.length} wiring connections`,
    });

    const result: ModificationResult = {
      success: true,
      message: `Wiring enriched: ${normalized.length} connections normalized`,
      changes: [`Normalized ${normalized.length} connections`, 'Removed orphan connections'],
    };

    res.json(result);
  } catch (error: any) {
    console.error('[projects] Enrich wiring error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// =====================
//  替代零件图片兜底填充
// =====================

// POST /api/projects/:id/alternative-images — 为当前版本缺少图片的替代零件补充图片
// （BOM 匹配 → Amazon 实时搜索 → placehold.co 占位图，任一项失败不影响整体）
router.post('/:id/alternative-images', requireAuth, projectWriteLimiter, async (req: Request, res: Response) => {
  try {
    const project = readProject(req.params.id);
    if (!project) {
      res.status(404).json({ success: false, error: 'Project not found' });
      return;
    }

    const version = project.versions[project.currentVersionIndex];
    if (!version) {
      res.status(400).json({ success: false, error: 'No current version' });
      return;
    }

    const alternatives = version.part?.alternativeComponents;
    if (!Array.isArray(alternatives) || alternatives.length === 0) {
      res.json({ success: true, updated: 0, alternativeComponents: [] });
      return;
    }

    // 已全部有真实图片 → 直接返回，不发起任何搜索/写入
    const missingCount = alternatives.reduce(
      (n, g) => n + (g.alternatives || []).filter(a => !a.imageUrl || isFakeImageUrl(a.imageUrl)).length,
      0,
    );
    if (missingCount === 0) {
      res.json({ success: true, updated: 0, alternativeComponents: alternatives });
      return;
    }

    // 并行执行图片填充（25s 超时，超时返回部分结果）
    const enriched = await enrichAlternativesWithImages(alternatives, version.bom?.items || [], {
      timeoutMs: 25000,
    });

    // 写回当前版本并同步顶层字段
    version.part = { ...version.part, alternativeComponents: enriched };
    syncTopLevelFields(project);
    await saveProject(project);

    const updated = enriched.reduce(
      (n, g) => n + (g.alternatives || []).filter(a => a.imageUrl && !isFakeImageUrl(a.imageUrl)).length,
      0,
    );

    auditLog({
      timestamp: new Date().toISOString(),
      action: 'PARTS_ENRICH_IMAGES',
      result: 'SUCCESS',
      resourceId: project.id,
      detail: `Filled ${updated}/${missingCount} alternative part images`,
    });

    res.json({ success: true, updated, missing: missingCount, alternativeComponents: enriched });
  } catch (error: any) {
    // 补图失败不应影响项目浏览，返回空结果由前端静默处理
    console.error('[projects] Alternative images enrich error:', error);
    res.json({ success: false, updated: 0, error: error.message });
  }
});

export default router;
