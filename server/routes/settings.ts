import { Router, Request, Response } from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import type { AppSettings } from '../types.js';
import { settingsSchema } from '../validation/schemas.js';
import { auditLog } from '../utils/audit-logger.js';
import { settingsLimiter } from '../middleware/rateLimiter.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const SETTINGS_PATH = path.join(__dirname, '..', 'data', 'settings.json');

// 默认设置
const DEFAULT_SETTINGS: AppSettings = {
  openaiApiKey: '',
  openaiBaseUrl: 'https://api.deepseek.com/v1',
  openaiModel: 'deepseek-chat',
  openaiModelPro: 'deepseek-chat',
  openaiMaxTokens: 8192,
  openaiTemperature: 0.7,
  debugMode: false,
  showPanelBorders: false,
  showGridOverlay: false,
  enablePerformanceMonitor: false,
  theme: 'dark',
  autoSaveEnabled: true,
};

function readSettings(): AppSettings {
  try {
    if (fs.existsSync(SETTINGS_PATH)) {
      const raw = fs.readFileSync(SETTINGS_PATH, 'utf-8');
      return migrateSettings({ ...DEFAULT_SETTINGS, ...JSON.parse(raw) });
    }
  } catch {
    // 文件损坏时回退到默认
  }
  return { ...DEFAULT_SETTINGS };
}

// 自动迁移旧版无效模型名
function migrateSettings(s: AppSettings): AppSettings {
  const validModelMap: Record<string, string> = {
    'deepseek-v4-flash': 'deepseek-chat',
    'deepseek-v4-pro': 'deepseek-chat',
    'deepseek-v3': 'deepseek-chat',
  };
  if (validModelMap[s.openaiModel]) {
    s.openaiModel = validModelMap[s.openaiModel];
  }
  if (validModelMap[s.openaiModelPro]) {
    s.openaiModelPro = validModelMap[s.openaiModelPro];
  }
  return s;
}

function writeSettings(settings: AppSettings): void {
  const dir = path.dirname(SETTINGS_PATH);
  if (!fs.existsSync(dir)) {
    fs.mkdirSync(dir, { recursive: true });
  }
  fs.writeFileSync(SETTINGS_PATH, JSON.stringify(settings, null, 2), 'utf-8');
}

const router = Router();

// GET /api/settings — 获取所有设置
router.get('/', (_req: Request, res: Response) => {
  try {
    const settings = readSettings();
    // 返回时屏蔽 API Key（仅返回是否已配置）
    const safeSettings = {
      ...settings,
      openaiApiKey: settings.openaiApiKey ? '********' : '',
    };
    res.json({ success: true, settings: safeSettings });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

// PUT /api/settings — 更新设置（局部更新）
router.put('/', settingsLimiter, (req: Request, res: Response) => {
  try {
    // 行内 Zod 校验
    const parsed = settingsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({
        success: false,
        error: '请求参数校验失败',
        details: parsed.error.issues.map(i => ({ path: i.path.join('.'), message: i.message })),
      });
      return;
    }
    const current = readSettings();
    const updates = parsed.data as Partial<AppSettings>;

    // 只允许更新白名单字段
    const allowedFields: (keyof AppSettings)[] = [
      'openaiApiKey',
      'openaiBaseUrl',
      'openaiModel',
      'openaiModelPro',
      'openaiMaxTokens',
      'openaiTemperature',
      'debugMode',
      'showPanelBorders',
      'showGridOverlay',
      'enablePerformanceMonitor',
      'theme',
      'autoSaveEnabled',
    ];

    for (const field of allowedFields) {
      if (updates[field] !== undefined) {
        (current as AppSettings & Record<string, unknown>)[field] = updates[field] as never;
      }
    }

    // 如果 API Key 传的是掩码值 '********'，保留原值不做修改
    if (updates.openaiApiKey === '********') {
      current.openaiApiKey = readSettings().openaiApiKey;
    }

    // Base URL 安全校验：仅允许 HTTPS + 可信 API 域名（防 SSRF）
    if (updates.openaiBaseUrl !== undefined) {
      const baseUrl = updates.openaiBaseUrl;
      const allowedDomains = [
        'api.openai.com',
        'api.deepseek.com',
        'api.moonshot.cn',
        'dashscope.aliyuncs.com',
        'api.anthropic.com',
      ];
      try {
        const url = new URL(baseUrl);
        if (url.protocol !== 'https:') {
          res.status(400).json({ success: false, error: 'Base URL 必须使用 HTTPS 协议' });
          return;
        }
        if (!allowedDomains.some(d => url.hostname === d || url.hostname.endsWith('.' + d))) {
          res.status(400).json({ success: false, error: `不支持的 API 域名：${url.hostname}` });
          return;
        }
      } catch {
        res.status(400).json({ success: false, error: 'Base URL 格式无效' });
        return;
      }
    }

    writeSettings(current);

    // 返回脱敏后的设置
    const safeSettings = {
      ...current,
      openaiApiKey: current.openaiApiKey ? '********' : '',
    };

    auditLog({
      timestamp: new Date().toISOString(),
      action: 'SETTINGS_CHANGE',
      result: 'SUCCESS',
      detail: `Updated fields: ${Object.keys(updates).filter(k => k !== 'openaiApiKey' || (updates as any)[k] !== '********').join(', ')}`,
    });

    res.json({ success: true, settings: safeSettings });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
