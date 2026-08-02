// ============================================================
// 聊天路由 — 带 AI 能力的对话式设计助手
// 有 API Key → 调用 chatWithAI 获取智能回复
// 无 API Key → 规则引擎兜底（保留原有能力）
// ============================================================

import { Router, Request, Response } from 'express';
import { readProject } from '../utils/project-helpers.js';
import { validate } from '../middleware/validate.js';
import { chatSchema } from '../validation/schemas.js';
import { auditLog } from '../utils/audit-logger.js';
import { projectWriteLimiter } from '../middleware/rateLimiter.js';
import { chatWithAI, streamChatWithAI } from '../services/ai.js';
import type { ChatContext } from '../services/ai.js';

const router = Router();

/**
 * POST /api/projects/:id/chat
 * 发送聊天消息 → 获取 AI（或兜底引擎）回复
 */
router.post('/:id/chat', projectWriteLimiter, validate(chatSchema), async (req: Request, res: Response) => {
  try {
    const project = readProject(req.params.id);
    if (!project) {
      res.status(404).json({ success: false, error: 'Project not found' });
      return;
    }

    const { message, messages: rawMessages } = req.body;
    if (!message || typeof message !== 'string') {
      res.status(400).json({ success: false, error: 'Message is required' });
      return;
    }

    const currentVersion = project.versions[project.currentVersionIndex];
    const v = currentVersion; // shorthand

    // 构造项目上下文
    const chatContext: ChatContext = {
      projectName: project.title || project.info?.summary,
      projectVersion: v?.versionLabel,
      info: v?.info,
      bom: v?.bom,
      wiring: v?.wiring,
      mech: v?.mech,
      pcb: v?.pcb,
      firmware: v?.firmware,
    };

    // 先尝试 AI 模式
    const aiResult = await chatWithAI(message, chatContext);

    let reply: string;
    let suggestions: any[] | undefined;

    // AI 成功返回了内容
    if (aiResult.success && aiResult.text) {
      reply = aiResult.text;
    } else {
      // 极端兜底（理论上不会到这里）
      reply = '收到消息，但我暂时无法处理。请稍后重试。';
    }

    // 规则引擎补充建议（仅在无 AI 时添加，避免 AI 和规则冲突）
    if (aiResult.source === 'fallback') {
      suggestions = generateFallbackSuggestions(message, chatContext);
    }

    auditLog({
      timestamp: new Date().toISOString(),
      action: 'CHAT_MESSAGE',
      result: 'SUCCESS',
      resourceId: project.id,
      detail: `Message: "${message.substring(0, 80)}..." | Source: ${aiResult.source}`,
    });

    res.json({
      success: true,
      reply,
      source: aiResult.source,
      suggestions: suggestions && suggestions.length > 0 ? suggestions : undefined,
    });
  } catch (error: any) {
    console.error('[ChatRoute] Error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

/**
 * POST /api/projects/:id/chat/stream
 * 流式聊天：SSE 逐字返回 AI 回复，首字延迟从「等完整回复」降到「首个 token」
 */
router.post('/:id/chat/stream', projectWriteLimiter, validate(chatSchema), async (req: Request, res: Response) => {
  try {
    const project = readProject(req.params.id);
    if (!project) {
      res.status(404).json({ success: false, error: 'Project not found' });
      return;
    }

    const { message, messages: rawMessages } = req.body;
    if (!message || typeof message !== 'string') {
      res.status(400).json({ success: false, error: 'Message is required' });
      return;
    }

    const currentVersion = project.versions[project.currentVersionIndex];
    const v = currentVersion; // shorthand

    const chatContext: ChatContext = {
      projectName: project.title || project.info?.summary,
      projectVersion: v?.versionLabel,
      info: v?.info,
      bom: v?.bom,
      wiring: v?.wiring,
      mech: v?.mech,
      pcb: v?.pcb,
      firmware: v?.firmware,
    };

    // 建立 SSE 连接
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no'); // 禁用 Nginx 缓冲，保证逐字到达
    res.flushHeaders();

    let source = 'fallback';
    let hasSuggestions = false;

    try {
      for await (const evt of streamChatWithAI(message, chatContext)) {
        // 客户端断开 → 立即终止生成
        if (res.writableEnded || res.closed) break;
        if (evt.source) source = evt.source;
        res.write(`data: ${JSON.stringify(evt)}\n\n`);

        if (evt.done) {
          // 兜底模式下补一条建议事件（与旧接口行为一致）
          if (source === 'fallback') {
            const suggestions = generateFallbackSuggestions(message, chatContext);
            if (suggestions.length > 0) {
              hasSuggestions = true;
              res.write(`data: ${JSON.stringify({ suggestions })}\n\n`);
            }
          }
          break;
        }
      }
    } catch (streamErr: any) {
      console.error('[ChatRoute] Stream error:', streamErr?.message);
      if (!res.writableEnded) {
        res.write(`data: ${JSON.stringify({ delta: '（回复中断，请重试）', done: true, source: 'fallback' })}\n\n`);
      }
    } finally {
      res.end();
    }

    auditLog({
      timestamp: new Date().toISOString(),
      action: 'CHAT_MESSAGE',
      result: 'SUCCESS',
      resourceId: project.id,
      detail: `Message: "${message.substring(0, 80)}..." | Source: ${source} | Stream: true | Suggestions: ${hasSuggestions}`,
    });
  } catch (error: any) {
    // 错误发生在建流之前 → 仍以 JSON 返回
    if (!res.headersSent) {
      res.status(500).json({ success: false, error: error.message });
    } else if (!res.writableEnded) {
      res.write(`data: ${JSON.stringify({ delta: '（服务错误，请重试）', done: true, source: 'fallback' })}\n\n`);
      res.end();
    }
    console.error('[ChatRoute] Error:', error);
  }
});

/**
 * 兜底建议生成（规则引擎）
 * 仅在没有 AI 能力时使用
 */
function generateFallbackSuggestions(message: string, context: ChatContext): any[] {
  const lower = message.toLowerCase();
  const suggestions: any[] = [];
  const ts = Date.now();

  if (lower.includes('厚度') || lower.includes('尺寸') || lower.includes('外壳')) {
    suggestions.push(
      { id: `s_${ts}_1`, text: '将外壳厚度调整为 18mm，更新外壳尺寸和材料成本', category: 'dimension', autoApply: true },
    );
  }

  if (lower.includes('type-c') || lower.includes('充电') || lower.includes('usb')) {
    suggestions.push(
      { id: `s_${ts}_2`, text: '添加 TYPE-C 充电模块到 BOM 并更新布线', category: 'bom', autoApply: false },
    );
  }

  if (lower.includes('成本') || lower.includes('预算') || lower.includes('价格') || lower.includes('省钱')) {
    suggestions.push(
      { id: `s_${ts}_3`, text: '分析 BOM 中可替换的廉价替代元件', category: 'bom', autoApply: false },
      { id: `s_${ts}_4`, text: '优化 PCB 尺寸降低制板成本', category: 'pcb', autoApply: false },
    );
  }

  // 无匹配 → 通用建议
  if (suggestions.length === 0) {
    suggestions.push(
      { id: `s_${ts}_1`, text: '将外壳厚度调整为 18mm', category: 'dimension' },
      { id: `s_${ts}_2`, text: '添加 TYPE-C 充电模块到 BOM', category: 'bom' },
      { id: `s_${ts}_3`, text: '查看当前 BOM 成本分析', category: 'bom' },
    );
  }

  return suggestions;
}

export default router;
