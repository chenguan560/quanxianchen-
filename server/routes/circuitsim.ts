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
import { requireAuth } from '../middleware/auth.js';
import { generateLimiter } from '../middleware/rateLimiter.js';
import { auditLog } from '../utils/audit-logger.js';
import { circuitsimSchema, circuitsimChatSchema, circuitsimModifySchema } from '../validation/schemas.js';
import { generateCircuitSim, chatCircuitSim, modifyCircuitSim } from '../services/circuitsim-ai.js';
import type { CircuitSimProject, SimAnalysis } from '../../shared/circuitsim-types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', 'data');

// 模块初始化：异步确保数据目录存在（顶层 await，ESM + tsx 支持）
await fs.promises.mkdir(DATA_DIR, { recursive: true });

const router = Router();

/** 审计日志写入失败不阻断路由主流程 */
function safeAuditLog(entry: Parameters<typeof auditLog>[0]): void {
  try {
    auditLog(entry);
  } catch (logError) {
    console.error('[circuitsim] auditLog failed:', logError);
  }
}

// ===== 工具函数：加载/保存项目（异步 + 原子写 + 防路径穿越） =====

/** 项目 ID 白名单：仅允许字母数字与短横线，防止路径穿越 */
const ID_PATTERN = /^[a-zA-Z0-9-]+$/;

function assertSafeId(id: string): boolean {
  return typeof id === 'string' && id.length > 0 && id.length <= 64 && ID_PATTERN.test(id);
}

async function loadProject(id: string): Promise<CircuitSimProject | null> {
  // 防路径穿越：不合法 ID 直接拒绝
  if (!assertSafeId(id)) {
    throw new Error('Invalid project id');
  }
  const filePath = path.join(DATA_DIR, `circuitsim-${id}.json`);
  try {
    const raw = await fs.promises.readFile(filePath, 'utf-8');
    return JSON.parse(raw) as CircuitSimProject;
  } catch (err: any) {
    if (err?.code === 'ENOENT') return null; // 文件不存在 = 正常缺省
    throw err; // 读取/解析失败 → 交路由统一处理
  }
}

async function saveProject(project: CircuitSimProject): Promise<void> {
  const filePath = path.join(DATA_DIR, `circuitsim-${project.id}.json`);
  const tmpPath = `${filePath}.tmp`;
  // 原子写：先写临时文件再 rename，避免进程中断留下损坏的正式文件
  await fs.promises.writeFile(tmpPath, JSON.stringify(project, null, 2), 'utf-8');
  await fs.promises.rename(tmpPath, filePath);
}

// ============================================================
// POST / — 生成电路仿真项目
// ============================================================
router.post('/', requireAuth, generateLimiter, validate(circuitsimSchema), async (req: Request, res: Response) => {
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

    await saveProject(project);

    safeAuditLog({
      timestamp: now,
      action: 'CIRCUITSIM_GENERATE',
      result: 'SUCCESS',
      resourceId: project.id,
      detail: `Prompt: "${prompt.substring(0, 80)}..."`,
      duration: Date.now() - startTime,
    });

    res.json({ success: true, project });
  } catch (error: any) {
    safeAuditLog({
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
router.get('/', async (_req: Request, res: Response) => {
  try {
    // 异步读取目录，目录不存在视为空列表（无同步 I/O）
    let entries: string[];
    try {
      entries = await fs.promises.readdir(DATA_DIR);
    } catch (err: any) {
      if (err?.code === 'ENOENT') {
        res.json({ success: true, projects: [] });
        return;
      }
      throw err;
    }

    const files = entries.filter(f => f.startsWith('circuitsim-') && f.endsWith('.json'));
    const projects = (await Promise.all(files.map(async file => {
      const id = file.replace('circuitsim-', '').replace('.json', '');
      try {
        const project = await loadProject(id);
        if (!project) return null;
        return {
          id: project.id,
          title: project.title,
          description: project.description,
          prompt: project.prompt,
          createdAt: project.createdAt,
          info: project.info,
        };
      } catch {
        return null; // 单个文件损坏不影响列表
      }
    }))).filter((p): p is NonNullable<typeof p> => p !== null);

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
    const project = await loadProject(req.params.id);
    if (!project) {
      return res.status(404).json({ success: false, error: 'Circuit simulation data not found for this project' });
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
router.post('/:id/chat', requireAuth, generateLimiter, validate(circuitsimChatSchema), async (req: Request, res: Response) => {
  const startTime = Date.now();
  try {
    const project = await loadProject(req.params.id);
    if (!project) {
      return res.status(404).json({ success: false, error: 'Project not found' });
    }
    const { message, messages } = req.body;
    const { reply, suggestions } = await chatCircuitSim(project, message, messages || []);

    safeAuditLog({
      timestamp: new Date().toISOString(),
      action: 'CIRCUITSIM_CHAT',
      result: 'SUCCESS',
      resourceId: project.id,
      detail: `Message: "${message.substring(0, 80)}..."`,
      duration: Date.now() - startTime,
    });

    res.json({ success: true, reply, suggestions });
  } catch (error: any) {
    safeAuditLog({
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
router.post('/:id/modify', requireAuth, generateLimiter, validate(circuitsimModifySchema), async (req: Request, res: Response) => {
  const startTime = Date.now();
  try {
    const project = await loadProject(req.params.id);
    if (!project) {
      return res.status(404).json({ success: false, error: 'Project not found' });
    }
    const { message, mode } = req.body;
    const updated = await modifyCircuitSim(project, message, mode || 'standard');
    await saveProject(updated);

    safeAuditLog({
      timestamp: new Date().toISOString(),
      action: 'CIRCUITSIM_MODIFY',
      result: 'SUCCESS',
      resourceId: project.id,
      detail: `Modify: "${message.substring(0, 80)}..."`,
      duration: Date.now() - startTime,
    });

    res.json({ success: true, project: updated });
  } catch (error: any) {
    safeAuditLog({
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
// 分析类型白名单映射（避免嵌套三元表达式）
const ANALYSIS_TYPE_MAP: Record<string, SimAnalysis['type']> = {
  dc: 'dc',
  ac: 'ac',
  transient: 'transient',
};

router.post('/:id/analyses', requireAuth, generateLimiter, async (req: Request, res: Response) => {
  const startTime = Date.now();
  try {
    const project = await loadProject(req.params.id);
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
      type: ANALYSIS_TYPE_MAP[analysisType] || 'custom',
      label: `${analysisType} analysis`,
      description: reply.substring(0, 200),
      probes: (params?.probes as string[]) || [],
      parameters: (params as Record<string, string | number>) || {},
    };
    project.analysis.push(simAnalysis);
    await saveProject(project);

    safeAuditLog({
      timestamp: new Date().toISOString(),
      action: 'CIRCUITSIM_ANALYSIS',
      result: 'SUCCESS',
      resourceId: project.id,
      detail: `Analysis type: ${analysisType}`,
      duration: Date.now() - startTime,
    });

    res.json({ success: true, analysis: simAnalysis });
  } catch (error: any) {
    safeAuditLog({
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
