import { Router, Request, Response } from 'express';
import { generateProject } from '../services/ai.js';
import { v4 as uuidv4 } from 'uuid';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { validate } from '../middleware/validate.js';
import { generateSchema } from '../validation/schemas.js';
import { auditLog } from '../utils/audit-logger.js';
import { generateLimiter } from '../middleware/rateLimiter.js';
import { normalizeProjectData } from '../utils/project-helpers.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', 'data');

// Ensure data directory exists
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
}

const router = Router();

router.post('/', generateLimiter, validate(generateSchema), async (req: Request, res: Response) => {
  const startTime = Date.now();
  try {
    const { prompt } = req.body;

    console.log(`[generate] Processing prompt: "${prompt.substring(0, 80)}..."`);

    const TIMEOUT_MS = 120000; // 2 minutes
    const rawAiData = await generateProject(prompt, TIMEOUT_MS);

    // 规范化 AI 输出：补全缺失字段、修复畸形数据
    const norm = normalizeProjectData(rawAiData || {});

    const projectId = uuidv4();
    const now = new Date().toISOString();

    // Build the versioned project structure
    const initialVersion = {
      versionId: uuidv4(),
      versionLabel: 'v1.0',
      createdAt: now,
      prompt: prompt,
      parentVersionId: null,
      info: norm.info,
      bom: norm.bom,
      wiring: norm.wiring,
      mech: norm.mech,
      instructions: norm.instructions,
      part: norm.part,
      pcb: norm.pcb,
      firmware: norm.firmware,
    };

    const project = {
      id: projectId,
      title: prompt.substring(0, 80) + (prompt.length > 80 ? '...' : ''),
      prompt,
      createdAt: now,
      currentVersionIndex: 0,
      versions: [initialVersion],
      info: norm.info,
      bom: norm.bom,
      wiring: norm.wiring,
      mech: norm.mech,
      instructions: norm.instructions,
      part: norm.part,
      pcb: norm.pcb,
      firmware: norm.firmware,
    };

    // Save to local JSON file
    const filePath = path.join(DATA_DIR, `${project.id}.json`);
    fs.writeFileSync(filePath, JSON.stringify(project, null, 2), 'utf-8');

    auditLog({
      timestamp: now,
      action: 'AI_GENERATE',
      result: 'SUCCESS',
      resourceId: project.id,
      detail: `Prompt: "${prompt.substring(0, 80)}..."`,
      duration: Date.now() - startTime,
    });

    res.json({ success: true, project });
  } catch (error: any) {
    auditLog({
      timestamp: new Date().toISOString(),
      action: 'AI_GENERATE',
      result: 'FAILURE',
      detail: error.message,
      duration: Date.now() - startTime,
    });
    console.error('[generate] Error:', error);
    res.status(500).json({
      success: false,
      error: error.message || 'Failed to generate project',
    });
  }
});

export default router;
