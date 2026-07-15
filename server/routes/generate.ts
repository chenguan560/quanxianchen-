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
    const aiData = await generateProject(prompt, TIMEOUT_MS);

    const projectId = uuidv4();
    const now = new Date().toISOString();

    // Build the versioned project structure
    const initialVersion = {
      versionId: uuidv4(),
      versionLabel: 'v1.0',
      createdAt: now,
      prompt: prompt,
      parentVersionId: null,
      ...aiData,
    };

    const project = {
      id: projectId,
      title: prompt.substring(0, 80) + (prompt.length > 80 ? '...' : ''),
      prompt,
      createdAt: now,
      currentVersionIndex: 0,
      versions: [initialVersion],
      // 顶层字段与当前版本同步
      ...aiData,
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
