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

/** API Key 掩码值（前端回传时表示"保持不变"） */
const MASKED_API_KEY = '********';

/**
 * API Key 本地存储编码（base64 混淆，避免明文直接落盘）。
 * 注意：这不是强加密，仅防止随手打开文件即可看到密钥；
 * 生产环境请改用环境变量注入，并在前端不持久化密钥。
 */
function encodeSecret(value: string): string {
  return Buffer.from(value, 'utf-8').toString('base64');
}

/** 解码存储的 API Key；兼容旧版明文存储（无法按 base64 还原时按明文返回） */
function decodeSecret(value: string): string {
  if (!value) return value;
  try {
    const decoded = Buffer.from(value, 'base64').toString('utf-8');
    // 回编码比对：只有确实由本工具编码的字符串才解码，其余视为旧明文
    if (Buffer.from(decoded, 'utf-8').toString('base64') === value) return decoded;
    return value;
  } catch {
    return value;
  }
}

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
      const parsed = { ...DEFAULT_SETTINGS, ...JSON.parse(raw) } as AppSettings;
      if (parsed.openaiApiKey) {
        parsed.openaiApiKey = decodeSecret(parsed.openaiApiKey);
      }
      return migrateSettings(parsed);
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
      openaiApiKey: settings.openaiApiKey ? MASKED_API_KEY : '',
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
      if (field === 'openaiApiKey') continue; // 敏感字段单独处理（见下）
      if (updates[field] !== undefined) {
        (current as AppSettings & Record<string, unknown>)[field] = updates[field] as never;
      }
    }

    // API Key 特殊处理：掩码值 = 保持不变；空串 = 清除；新值 = 编码后存储
    if (updates.openaiApiKey !== undefined) {
      if (updates.openaiApiKey === MASKED_API_KEY) {
        current.openaiApiKey = readSettings().openaiApiKey;
      } else {
        current.openaiApiKey = updates.openaiApiKey ? encodeSecret(updates.openaiApiKey) : '';
      }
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
      openaiApiKey: current.openaiApiKey ? MASKED_API_KEY : '',
    };

    auditLog({
      timestamp: new Date().toISOString(),
      action: 'SETTINGS_CHANGE',
      result: 'SUCCESS',
      detail: `Updated fields: ${Object.keys(updates).filter(k => k !== 'openaiApiKey' || (updates as any)[k] !== MASKED_API_KEY).join(', ')}`,
    });

    res.json({ success: true, settings: safeSettings });
  } catch (error: any) {
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
