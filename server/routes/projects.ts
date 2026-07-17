// ============================================================
// 项目基础 CRUD 路由
// ============================================================

import { Router, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { readProject, saveProject } from '../utils/project-helpers.js';
import { validate } from '../middleware/validate.js';
import { updateTitleSchema } from '../validation/schemas.js';
import { auditLog } from '../utils/audit-logger.js';
import { projectWriteLimiter } from '../middleware/rateLimiter.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', 'data');

const router = Router();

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
router.get('/:id', (req: Request, res: Response) => {
  try {
    const project = readProject(req.params.id);
    if (!project) {
      res.status(404).json({ success: false, error: 'Project not found' });
      return;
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
router.patch('/:id/title', projectWriteLimiter, validate(updateTitleSchema), async (req: Request, res: Response) => {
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
//  删除项目
// =====================

// DELETE /api/projects/:id
router.delete('/:id', (req: Request, res: Response) => {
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

export default router;
