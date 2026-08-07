// ============================================================
// Zod Schemas — 全路由 body 校验
// ============================================================

import { z } from 'zod';

// =====================
// 生成请求
// =====================
export const generateSchema = z.object({
  prompt: z.string().min(1, 'Prompt 不能为空').max(2000, 'Prompt 最长 2000 字符'),
});

// =====================
// 聊天请求
// =====================
export const chatSchema = z.object({
  message: z.string().min(1, '消息不能为空').max(2000, '消息最长 2000 字符'),
  messages: z
    .array(
      z.object({
        role: z.string(),
        text: z.string(),
      })
    )
    .optional(),
});

// =====================
// 更新标题
// =====================
export const updateTitleSchema = z.object({
  title: z.string().min(1, '标题不能为空').max(200, '标题最长 200 字符'),
});

// =====================
// 创建版本
// =====================
export const createVersionSchema = z.object({
  prompt: z.string().max(500, 'prompt 最长 500 字符').optional(),
  parentVersionId: z.string().uuid('parentVersionId 格式无效').optional(),
  description: z.string().max(500, 'description 最长 500 字符').optional(),
  affectedModules: z.array(z.string()).max(20, '最多 20 个模块').optional(),
  label: z.string().max(100, 'label 最长 100 字符').optional(),
});

// =====================
// 修改项目（AI + 规则引擎）
// =====================
export const modifySchema = z.object({
  message: z.string().min(1, '消息不能为空').max(2000, '消息最长 2000 字符'),
  mode: z.enum(['轻量版', '标准版', '专业版']).optional(),
});

// =====================
// 快照
// =====================
export const snapshotSchema = z.object({
  label: z.string().max(100, 'label 最长 100 字符').optional(),
});

// =====================
// 回退
// =====================
export const rollbackSchema = z.object({
  versionId: z.string().uuid('versionId 格式无效'),
});

// =====================
// 分叉
// =====================
export const forkSchema = z.object({
  fromVersionId: z.string().uuid('fromVersionId 格式无效'),
  newLabel: z.string().max(100, 'label 最长 100 字符').optional(),
  prompt: z.string().max(500, 'prompt 最长 500 字符').optional(),
});

// =====================
// 设置更新
// =====================
const allowedThemeValues = z.enum(['dark', 'light']);

/** HTTPS 协议 URL 校验 */
const httpsUrl = z.string().url('Base URL 格式无效').max(500).refine(
  (val) => val.startsWith('https://'),
  { message: 'Base URL 必须使用 HTTPS 协议' }
);

export const settingsSchema = z.object({
  openaiApiKey: z.string().max(2000).optional(),
  openaiBaseUrl: httpsUrl.optional(),
  openaiModel: z.string().max(200).optional(),
  openaiModelPro: z.string().max(200).optional(),
  openaiMaxTokens: z.number().int('必须为整数').min(1, '最少 1 token').max(1000000, '最多 1M tokens').optional(),
  openaiTemperature: z.number().min(0, '最低 0').max(2, '最高 2').optional(),
  debugMode: z.boolean().optional(),
  showPanelBorders: z.boolean().optional(),
  showGridOverlay: z.boolean().optional(),
  enablePerformanceMonitor: z.boolean().optional(),
  theme: allowedThemeValues.optional(),
  autoSaveEnabled: z.boolean().optional(),
});

// =====================
// CircuitSim 生成请求
// =====================
export const circuitsimSchema = z.object({
  prompt: z.string().min(1, 'Prompt 不能为空').max(5000, 'Prompt 最长 5000 字符'),
});

// ===== CircuitSim 聊天 & 修改 =====

export const circuitsimChatSchema = z.object({
  message: z.string().min(1, 'Message is required').max(2000),
  messages: z
    .array(
      z.object({
        role: z.enum(['user', 'ai']),
        text: z.string().max(4000, '每条消息最长 4000 字符'),
      })
    )
    .max(50, '最多携带 50 条历史消息')
    .optional(),
});

export const circuitsimModifySchema = z.object({
  message: z.string().min(1, 'Message is required').max(2000),
  mode: z.enum(['轻量版', '标准版', '专业版']).optional(),
});
