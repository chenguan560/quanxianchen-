// ============================================================
// CircuitSim 路由 — 电路仿真项目生成、聊天、修改
// 遵循 generate.ts 模式：限流 → 校验 → 生成 → 持久化 → 日志
// ============================================================

import { Router, Request, Response } from 'express';
import { v4 as uuidv4 } from 'uuid';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { validate } from '../middleware/validate.js';
import { generateLimiter } from '../middleware/rateLimiter.js';
import { auditLog } from '../utils/audit-logger.js';
import { circuitsimSchema, circuitsimChatSchema, circuitsimModifySchema } from '../validation/schemas.js';
import { generateCircuitSim, chatCircuitSim, modifyCircuitSim } from '../services/circuitsim-ai.js';
import type { CircuitSimProject, SimAnalysis } from '../../shared/circuitsim-types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', 'data');

if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const router = Router();

// ===== 工具函数：加载项目 =====
function loadProject(id: string): CircuitSimProject | null {
  const filePath = path.join(DATA_DIR, `circuitsim-${id}.json`);
  if (!fs.existsSync(filePath)) return null;
  return JSON.parse(fs.readFileSync(filePath, 'utf-8'));
}

function saveProject(project: CircuitSimProject): void {
  const filePath = path.join(DATA_DIR, `circuitsim-${project.id}.json`);
  fs.writeFileSync(filePath, JSON.stringify(project, null, 2), 'utf-8');
}

// ============================================================
// POST / — 生成电路仿真项目
// ============================================================
router.post('/', generateLimiter, validate(circuitsimSchema), async (req: Request, res: Response) => {
  const startTime = Date.now();
  try {
    const { prompt } = req.body;
    console.log(`[circuitsim] Processing prompt: "${prompt.substring(0, 80)}..."`);

    const data = await generateCircuitSim(prompt);

    const projectId = uuidv4();
    const now = new Date().toISOString();

    const project: CircuitSimProject = {
      id: projectId,
      title: prompt.substring(0, 80) + (prompt.length > 80 ? '...' : ''),
      description: data.description,
      createdAt: now,
      prompt,
      info: data.info,
      schematic: data.schematic,
      components: data.components,
      analysis: data.analysis,
      netlist: data.netlist,
    };

    saveProject(project);

    auditLog({
      timestamp: now,
      action: 'CIRCUITSIM_GENERATE',
      result: 'SUCCESS',
      resourceId: project.id,
      detail: `Prompt: "${prompt.substring(0, 80)}..."`,
      duration: Date.now() - startTime,
    });

    res.json({ success: true, project });
  } catch (error: any) {
    auditLog({
      timestamp: new Date().toISOString(),
      action: 'CIRCUITSIM_GENERATE',
      result: 'FAILURE',
      detail: error.message,
      duration: Date.now() - startTime,
    });
    console.error('[circuitsim] Error:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to generate circuit simulation',
    });
  }
});

// ============================================================
// GET / — 列表所有电路仿真项目
// ============================================================
router.get('/', (_req: Request, res: Response) => {
  try {
    if (!fs.existsSync(DATA_DIR)) {
      res.json({ success: true, projects: [] });
      return;
    }

    const files = fs.readdirSync(DATA_DIR).filter(f => f.startsWith('circuitsim-') && f.endsWith('.json'));
    const projects = files.map(file => {
      const id = file.replace('circuitsim-', '').replace('.json', '');
      const project = loadProject(id);
      if (!project) return null;
      return {
        id: project.id,
        title: project.title,
        description: project.description,
        prompt: project.prompt,
        createdAt: project.createdAt,
        info: project.info,
      };
    }).filter(Boolean);

    projects.sort((a: any, b: any) => new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime());

    res.json({ success: true, projects });
  } catch (error: any) {
    console.error('[circuitsim] List error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================================
// GET /:id — 获取已有项目
// ============================================================
router.get('/:id', async (req: Request, res: Response) => {
  try {
    const project = loadProject(req.params.id);
    if (!project) {
      return res.status(404).json({ success: false, error: 'Project not found' });
    }
    res.json({ success: true, project });
  } catch (error: any) {
    console.error('[circuitsim] GET error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

// ============================================================
// POST /:id/chat — 与项目对话
// ============================================================
router.post('/:id/chat', validate(circuitsimChatSchema), async (req: Request, res: Response) => {
  const startTime = Date.now();
  try {
    const project = loadProject(req.params.id);
    if (!project) {
      return res.status(404).json({ success: false, error: 'Project not found' });
    }
    const { message, messages } = req.body;
    const { reply, suggestions } = await chatCircuitSim(project, message, messages || []);

    auditLog({
      timestamp: new Date().toISOString(),
      action: 'CIRCUITSIM_CHAT',
      result: 'SUCCESS',
      resourceId: project.id,
      detail: `Message: "${message.substring(0, 80)}..."`,
      duration: Date.now() - startTime,
    });

    res.json({ success: true, reply, suggestions });
  } catch (error: any) {
    auditLog({
      timestamp: new Date().toISOString(),
      action: 'CIRCUITSIM_CHAT',
      result: 'FAILURE',
      detail: error.message,
      duration: Date.now() - startTime,
    });
    console.error('[circuitsim] Chat error:', error);
    res.status(500).json({ success: false, error: error.message || 'Chat failed' });
  }
});

// ============================================================
// POST /:id/modify — 修改项目
// ============================================================
router.post('/:id/modify', validate(circuitsimModifySchema), async (req: Request, res: Response) => {
  const startTime = Date.now();
  try {
    const project = loadProject(req.params.id);
    if (!project) {
      return res.status(404).json({ success: false, error: 'Project not found' });
    }
    const { message, mode } = req.body;
    const updated = await modifyCircuitSim(project, message, mode || 'standard');
    saveProject(updated);

    auditLog({
      timestamp: new Date().toISOString(),
      action: 'CIRCUITSIM_MODIFY',
      result: 'SUCCESS',
      resourceId: project.id,
      detail: `Modify: "${message.substring(0, 80)}..."`,
      duration: Date.now() - startTime,
    });

    res.json({ success: true, project: updated });
  } catch (error: any) {
    auditLog({
      timestamp: new Date().toISOString(),
      action: 'CIRCUITSIM_MODIFY',
      result: 'FAILURE',
      detail: error.message,
      duration: Date.now() - startTime,
    });
    console.error('[circuitsim] Modify error:', error);
    res.status(500).json({ success: false, error: error.message || 'Modify failed' });
  }
});

// ============================================================
// POST /:id/analyses — 执行指定类型的电路分析
// ============================================================
router.post('/:id/analyses', async (req: Request, res: Response) => {
  const startTime = Date.now();
  try {
    const project = loadProject(req.params.id);
    if (!project) {
      return res.status(404).json({ success: false, error: 'Project not found' });
    }

    const { analysisType, params } = req.body;
    if (!analysisType) {
      return res.status(400).json({ success: false, error: 'analysisType is required' });
    }

    // 用 chat 模式模拟分析请求，给出 AI 分析结论
    const { chatCircuitSim } = await import('../services/circuitsim-ai.js');
    const analysisPrompt = `Perform ${analysisType} analysis on this circuit. Parameters: ${JSON.stringify(params || {})}`;
    const { reply } = await chatCircuitSim(project, analysisPrompt, []);

    // 持久化分析结果到项目
    if (!project.analysis) project.analysis = [];
    const simAnalysis: SimAnalysis = {
      id: `analysis-${Date.now()}`,
      type: analysisType === 'dc' ? 'dc' : analysisType === 'ac' ? 'ac' : analysisType === 'transient' ? 'transient' : 'custom',
      label: `${analysisType} analysis`,
      description: reply.substring(0, 200),
      probes: (params?.probes as string[]) || [],
      parameters: (params as Record<string, string | number>) || {},
    };
    project.analysis.push(simAnalysis);
    saveProject(project);

    auditLog({
      timestamp: new Date().toISOString(),
      action: 'CIRCUITSIM_ANALYSIS',
      result: 'SUCCESS',
      resourceId: project.id,
      detail: `Analysis type: ${analysisType}`,
      duration: Date.now() - startTime,
    });

    res.json({ success: true, analysis: simAnalysis });
  } catch (error: any) {
    auditLog({
      timestamp: new Date().toISOString(),
      action: 'CIRCUITSIM_ANALYSIS',
      result: 'FAILURE',
      detail: error.message,
      duration: Date.now() - startTime,
    });
    console.error('[circuitsim] Analysis error:', error);
    res.status(500).json({ success: false, error: error.message || 'Analysis failed' });
  }
});

export default router;
