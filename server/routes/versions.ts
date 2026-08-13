// ============================================================
// 版本管理路由 — 版本 CRUD、修改、快照、回退、分叉、切换、差异
// ============================================================

import { Router, Request, Response } from 'express';
import * as ai from '../services/ai.js';
import {
  readProject,
  saveProject,
  syncTopLevelFields,
  cloneCurrentVersionData,
  createNewVersion,
  summarizePrompt,
  normalizeProjectData,
} from '../utils/project-helpers.js';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import {
  createVersionSchema,
  modifySchema,
  snapshotSchema,
  rollbackSchema,
  forkSchema,
} from '../validation/schemas.js';
import { auditLog } from '../utils/audit-logger.js';
import { projectWriteLimiter, generateLimiter } from '../middleware/rateLimiter.js';

const router = Router();

// =====================
//  版本列表
// =====================

// GET /api/projects/:id/versions
router.get('/:id/versions', (req: Request, res: Response) => {
  try {
    const project = readProject(req.params.id);
    if (!project) {
      res.status(404).json({ success: false, error: 'Project not found' });
      return;
    }

    const versions = project.versions.map(v => ({
      versionId: v.versionId,
      versionLabel: v.versionLabel,
      createdAt: v.createdAt,
      prompt: v.prompt,
      parentVersionId: v.parentVersionId,
      isCurrent: v.versionId === project.versions[project.currentVersionIndex].versionId,
      modificationDescription: v.modificationDescription,
      affectedModules: v.affectedModules,
    }));

    res.json({ success: true, versions });
  } catch (error: any) {
    console.error('[versions] List error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// =====================
//  创建新版本
// =====================

// POST /api/projects/:id/versions
router.post('/:id/versions', requireAuth, projectWriteLimiter, validate(createVersionSchema), async (req: Request, res: Response) => {
  try {
    const project = readProject(req.params.id);
    if (!project) {
      res.status(404).json({ success: false, error: 'Project not found' });
      return;
    }

    const currentData = cloneCurrentVersionData(project);
    const currentVersion = project.versions[project.currentVersionIndex];

    const version = await createNewVersion(project, currentData, {
      prompt: req.body.prompt || `手动保存 — v${project.versions.length + 1}`,
      parentVersionId: req.body.parentVersionId || currentVersion.versionId,
      modificationDescription: req.body.description || '',
      affectedModules: req.body.affectedModules || [],
      versionLabel: req.body.label || undefined,
    });

    auditLog({
      timestamp: new Date().toISOString(),
      action: 'VERSION_CREATE',
      result: 'SUCCESS',
      resourceId: project.id,
      detail: `New version: ${version.versionLabel} (${version.versionId.substring(0, 8)}...)`,
    });

    res.json({ success: true, version, project });
  } catch (error: any) {
    console.error('[versions] Create error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// =====================
//  修改项目（AI + 规则引擎）
// =====================

// POST /api/projects/:id/modify
router.post('/:id/modify', requireAuth, generateLimiter, validate(modifySchema), async (req: Request, res: Response) => {
  try {
    const project = readProject(req.params.id);
    if (!project) {
      res.status(404).json({ success: false, error: 'Project not found' });
      return;
    }

    const { message, mode } = req.body;
    if (!message || typeof message !== 'string') {
      res.status(400).json({ success: false, error: 'Message is required' });
      return;
    }

    console.log(`[versions] POST /:id/modify — processing: "${message.substring(0, 80)}..." (mode: ${mode || '轻量版'})`);

    const currentData = cloneCurrentVersionData(project);

    let modifiedData: typeof currentData | null = null;
    let changes: string[] = [];
    let affectedModules: string[] = [];

    // 尝试调用 AI modifyProject
    try {
      modifiedData = await ai.modifyProject(currentData, message, 120000, mode as string | undefined) as typeof currentData | null;
    } catch (err: any) {
      console.log('[versions] AI modify failed, falling back to rules engine:', err.message);
    }

    // 如果 AI 返回 null → 走规则引擎
    if (!modifiedData) {
      const lower = message.toLowerCase();
      const data = JSON.parse(JSON.stringify(currentData)) as typeof currentData;

      // 规则引擎：尺寸修改
      if (lower.includes('厚度') && lower.includes('18')) {
        if (data.mech?.enclosure) {
          data.mech.enclosure.depth = 18;
          changes.push('外壳厚度已调整为 18mm');
          affectedModules.push('mech');
        }
      }

      // 规则引擎：BOM 增加 TYPE-C
      if (lower.includes('type-c') || (lower.includes('充电') && lower.includes('添加'))) {
        const exists = data.bom?.items?.some((i: any) => i.name.toLowerCase().includes('type-c'));
        if (!exists) {
          const newItem = {
            id: `part_${Date.now()}`,
            name: 'USB-C 充电模块',
            quantity: 1,
            category: 'electronic' as const,
            price: 2.30,
            purchaseLinks: ['https://www.aliexpress.com/wholesale?q=USB-C+charging+module'],
            notes: '规则引擎新增 — TYPE-C 充电模块',
          };
          data.bom?.items?.push(newItem);
          if (data.bom) {
            data.bom.totalCost = data.bom.items.reduce((s: number, i: any) => s + i.price * i.quantity, 0);
          }
          changes.push('已添加 USB-C 充电模块 ($2.30)');
          affectedModules.push('bom');
        }
      }
      modifiedData = data;

      if (changes.length === 0) {
        res.json({
          success: true,
          message: '未检测到可自动执行的修改指令。请更详细地描述你需要的变更。',
          changes: [],
          project,
          suggestions: [
            { id: `s_${Date.now()}_1`, text: '将外壳厚度调整为 18mm', category: 'dimension' },
            { id: `s_${Date.now()}_2`, text: '添加 TYPE-C 充电模块到 BOM', category: 'bom' },
          ],
        });
        return;
      }
    } else {
      changes.push('AI 已根据指令修改项目设计');
      const diffFields = ['info', 'bom', 'wiring', 'mech', 'instructions', 'part', 'pcb', 'firmware'] as const;
      for (const field of diffFields) {
        const oldVal = (currentData as any)[field] ?? null;
        const newVal = (modifiedData as any)[field] ?? null;
        if (JSON.stringify(oldVal) !== JSON.stringify(newVal)) {
          affectedModules.push(field);
        }
      }
      if (affectedModules.length === 0) {
        affectedModules.push('info');
      }
    }

    // 规范化 AI/规则引擎输出，防止畸形数据保存到项目
    const normalized = normalizeProjectData(modifiedData!);

    const newVersion = await createNewVersion(project, normalized, {
      prompt: message,
      parentVersionId: project.versions[project.currentVersionIndex].versionId,
      modificationDescription: changes.join('；'),
      affectedModules,
    });

    auditLog({
      timestamp: new Date().toISOString(),
      action: 'AI_MODIFY',
      result: 'SUCCESS',
      resourceId: project.id,
      detail: `Changes: ${changes.join('；')} — new version: ${newVersion.versionLabel}`,
    });

    res.json({
      success: true,
      message: `已执行 ${changes.length} 项修改，并创建新版本 ${newVersion.versionLabel}`,
      changes,
      project,
      newVersionCreated: true,
    });
  } catch (error: any) {
    auditLog({
      timestamp: new Date().toISOString(),
      action: 'AI_MODIFY',
      result: 'FAILURE',
      resourceId: req.params.id,
      detail: error.message,
    });
    console.error('[versions] Modify error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// =====================
//  切换版本
// =====================

// POST /api/projects/:id/versions/:versionId/switch
router.post('/:id/versions/:versionId/switch', requireAuth, async (req: Request, res: Response) => {
  try {
    const project = readProject(req.params.id);
    if (!project) {
      res.status(404).json({ success: false, error: 'Project not found' });
      return;
    }

    const idx = project.versions.findIndex(v => v.versionId === req.params.versionId);
    if (idx === -1) {
      res.status(404).json({ success: false, error: 'Version not found' });
      return;
    }

    project.currentVersionIndex = idx;
    syncTopLevelFields(project);
    await saveProject(project);

    auditLog({
      timestamp: new Date().toISOString(),
      action: 'VERSION_SWITCH',
      result: 'SUCCESS',
      resourceId: project.id,
      detail: `Switched to version index ${idx} (${project.versions[idx].versionLabel})`,
    });

    res.json({ success: true, project });
  } catch (error: any) {
    console.error('[versions] Switch version error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// =====================
//  版本差异比较
// =====================

// GET /api/projects/:id/versions/:versionId/diff
router.get('/:id/versions/:versionId/diff', (req: Request, res: Response) => {
  try {
    const project = readProject(req.params.id);
    if (!project) {
      res.status(404).json({ success: false, error: 'Project not found' });
      return;
    }

    const fromVersion = project.versions.find(v => v.versionId === req.params.versionId);
    if (!fromVersion) {
      res.status(404).json({ success: false, error: 'Source version not found' });
      return;
    }

    const compareToId = (req.query.compareTo as string) || project.versions[project.currentVersionIndex].versionId;
    const toVersion = project.versions.find(v => v.versionId === compareToId);
    if (!toVersion) {
      res.status(404).json({ success: false, error: 'Target version not found' });
      return;
    }

    const diffFields = ['info', 'bom', 'wiring', 'mech', 'instructions', 'part', 'pcb', 'firmware'] as const;
    const diff: Record<string, { from: unknown; to: unknown }> = {};

    for (const field of diffFields) {
      const fromVal = (fromVersion as any)[field] ?? null;
      const toVal = (toVersion as any)[field] ?? null;
      if (JSON.stringify(fromVal) !== JSON.stringify(toVal)) {
        diff[field] = { from: fromVal, to: toVal };
      }
    }

    res.json({
      success: true,
      diff,
      from: { versionId: fromVersion.versionId, versionLabel: fromVersion.versionLabel },
      to: { versionId: toVersion.versionId, versionLabel: toVersion.versionLabel },
    });
  } catch (error: any) {
    console.error('[versions] Diff error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// =====================
//  快照
// =====================

// POST /api/projects/:id/snapshot
router.post('/:id/snapshot', requireAuth, projectWriteLimiter, validate(snapshotSchema), async (req: Request, res: Response) => {
  try {
    const project = readProject(req.params.id);
    if (!project) {
      res.status(404).json({ success: false, error: 'Project not found' });
      return;
    }

    const { label } = req.body;
    const currentData = cloneCurrentVersionData(project);
    const currentVersion = project.versions[project.currentVersionIndex];

    const version = await createNewVersion(project, currentData, {
      prompt: `快照: ${label || `v${project.versions.length + 1}.0`}`,
      parentVersionId: currentVersion.versionId,
      modificationDescription: label ? `快照 — ${label}` : `版本快照 ${currentVersion.versionLabel}`,
      versionLabel: label || `snapshot-${project.versions.length + 1}`,
    });

    auditLog({
      timestamp: new Date().toISOString(),
      action: 'VERSION_CREATE',
      result: 'SUCCESS',
      resourceId: project.id,
      detail: `Snapshot: ${version.versionLabel}`,
    });

    res.json({ success: true, version, project });
  } catch (error: any) {
    console.error('[versions] Snapshot error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// =====================
//  回退
// =====================

// POST /api/projects/:id/rollback
router.post('/:id/rollback', requireAuth, projectWriteLimiter, validate(rollbackSchema), async (req: Request, res: Response) => {
  try {
    const project = readProject(req.params.id);
    if (!project) {
      res.status(404).json({ success: false, error: 'Project not found' });
      return;
    }

    const { versionId } = req.body;
    if (!versionId || typeof versionId !== 'string') {
      res.status(400).json({ success: false, error: 'versionId is required' });
      return;
    }

    const targetVersion = project.versions.find(v => v.versionId === versionId);
    if (!targetVersion) {
      res.status(404).json({ success: false, error: 'Target version not found' });
      return;
    }

    const rollbackData = {
      info: JSON.parse(JSON.stringify(targetVersion.info)),
      bom: JSON.parse(JSON.stringify(targetVersion.bom)),
      wiring: JSON.parse(JSON.stringify(targetVersion.wiring)),
      mech: JSON.parse(JSON.stringify(targetVersion.mech)),
      instructions: JSON.parse(JSON.stringify(targetVersion.instructions)),
      part: JSON.parse(JSON.stringify(targetVersion.part)),
      pcb: targetVersion.pcb ? JSON.parse(JSON.stringify(targetVersion.pcb)) : undefined,
      firmware: targetVersion.firmware ? JSON.parse(JSON.stringify(targetVersion.firmware)) : undefined,
    };

    const newVersion = await createNewVersion(project, rollbackData, {
      prompt: `回退到版本 ${targetVersion.versionLabel}`,
      parentVersionId: versionId,
      modificationDescription: `回退到版本 ${targetVersion.versionLabel} (${targetVersion.versionId})`,
      affectedModules: ['info', 'bom', 'wiring', 'mech', 'instructions', 'part'],
      versionLabel: `rollback-from-${targetVersion.versionId.substring(0, 8)}`,
    });

    auditLog({
      timestamp: new Date().toISOString(),
      action: 'VERSION_ROLLBACK',
      result: 'SUCCESS',
      resourceId: project.id,
      detail: `Rolled back to ${targetVersion.versionLabel} (${versionId.substring(0, 8)}...), created ${newVersion.versionLabel}`,
    });

    res.json({
      success: true,
      project,
      rolledBackTo: versionId,
      newVersionId: newVersion.versionId,
    });
  } catch (error: any) {
    console.error('[versions] Rollback error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// =====================
//  分叉
// =====================

// POST /api/projects/:id/fork
router.post('/:id/fork', requireAuth, projectWriteLimiter, validate(forkSchema), async (req: Request, res: Response) => {
  try {
    const project = readProject(req.params.id);
    if (!project) {
      res.status(404).json({ success: false, error: 'Project not found' });
      return;
    }

    const { fromVersionId, newLabel, prompt } = req.body;
    if (!fromVersionId || typeof fromVersionId !== 'string') {
      res.status(400).json({ success: false, error: 'fromVersionId is required' });
      return;
    }

    const sourceVersion = project.versions.find(v => v.versionId === fromVersionId);
    if (!sourceVersion) {
      res.status(404).json({ success: false, error: 'Source version not found' });
      return;
    }

    const forkData = {
      info: JSON.parse(JSON.stringify(sourceVersion.info)),
      bom: JSON.parse(JSON.stringify(sourceVersion.bom)),
      wiring: JSON.parse(JSON.stringify(sourceVersion.wiring)),
      mech: JSON.parse(JSON.stringify(sourceVersion.mech)),
      instructions: JSON.parse(JSON.stringify(sourceVersion.instructions)),
      part: JSON.parse(JSON.stringify(sourceVersion.part)),
      pcb: sourceVersion.pcb ? JSON.parse(JSON.stringify(sourceVersion.pcb)) : undefined,
      firmware: sourceVersion.firmware ? JSON.parse(JSON.stringify(sourceVersion.firmware)) : undefined,
    };

    const version = await createNewVersion(project, forkData, {
      prompt: prompt || `从版本 ${sourceVersion.versionLabel} 分叉`,
      parentVersionId: fromVersionId,
      modificationDescription: prompt ? summarizePrompt(prompt) : `从版本 ${sourceVersion.versionLabel} 分叉`,
      versionLabel: newLabel || `fork-${project.versions.length + 1}`,
    });

    auditLog({
      timestamp: new Date().toISOString(),
      action: 'VERSION_FORK',
      result: 'SUCCESS',
      resourceId: project.id,
      detail: `Forked from ${sourceVersion.versionLabel} (${fromVersionId.substring(0, 8)}...)`,
    });

    res.json({ success: true, version, project });
  } catch (error: any) {
    console.error('[versions] Fork error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;

