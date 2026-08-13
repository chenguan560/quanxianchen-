// ============================================================
// 聊天路由 — 带 AI 能力的对话式设计助手
// 有 API Key → 调用 chatWithAI 获取智能回复
// 无 API Key → 规则引擎兜底（保留原有能力）
// ============================================================

import { Router, Request, Response } from 'express';
import { readProject } from '../utils/project-helpers.js';
import { validate } from '../middleware/validate.js';
import { requireAuth } from '../middleware/auth.js';
import { chatSchema } from '../validation/schemas.js';
import { auditLog } from '../utils/audit-logger.js';
import { projectWriteLimiter } from '../middleware/rateLimiter.js';
import { chatWithAI, streamChatWithAI } from '../services/ai.js';
import type { ChatContext } from '../services/ai.js';
import type { HardwareProject } from '../types.js';

const router = Router();

/** 从项目快照构建聊天上下文（两条路由共用，消除内联重复） */
function buildChatContext(project: HardwareProject): ChatContext {
  const v = project.versions[project.currentVersionIndex];
  return {
    projectName: project.title || project.info?.summary,
    projectVersion: v?.versionLabel,
    info: v?.info,
    bom: v?.bom,
    wiring: v?.wiring,
    mech: v?.mech,
    pcb: v?.pcb,
    firmware: v?.firmware,
  };
}

/** 审计日志写入失败不阻断聊天主流程 */
function logAudit(entry: Parameters<typeof auditLog>[0]): void {
  try {
    auditLog(entry);
  } catch (logError) {
    console.error('[ChatRoute] auditLog failed:', logError);
  }
}

/**
 * POST /api/projects/:id/chat
 * 发送聊天消息 → 获取 AI（或兜底引擎）回复
 */
router.post('/:id/chat', requireAuth, projectWriteLimiter, validate(chatSchema), async (req: Request, res: Response) => {
  try {
    const project = readProject(req.params.id);
    if (!project) {
      res.status(404).json({ success: false, error: 'Project not found' });
      return;
    }

    const { message, messages } = req.body;
    if (!message || typeof message !== 'string') {
      res.status(400).json({ success: false, error: 'Message is required' });
      return;
    }

    const chatContext = buildChatContext(project);

    // 先尝试 AI 模式
    const aiResult = await chatWithAI(message, chatContext, 60000, messages);

    let reply: string;
    let suggestions: any[] | undefined;

    // AI 成功返回了内容
    if (aiResult.success && aiResult.text) {
      reply = aiResult.text;
    } else {
      // 兜底也失败 → 明确 502，不再以 200 伪装成功
      res.status(502).json({ success: false, error: 'AI service temporarily unavailable, fallback reply failed' });
      return;
    }

    // 规则引擎补充建议（仅在无 AI 时添加，避免 AI 和规则冲突）
    if (aiResult.source === 'fallback') {
      suggestions = generateFallbackSuggestions(message, chatContext);
    }

    logAudit({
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
router.post('/:id/chat/stream', requireAuth, projectWriteLimiter, validate(chatSchema), async (req: Request, res: Response) => {
  try {
    const project = readProject(req.params.id);
    if (!project) {
      res.status(404).json({ success: false, error: 'Project not found' });
      return;
    }

    const { message, messages } = req.body;
    if (!message || typeof message !== 'string') {
      res.status(400).json({ success: false, error: 'Message is required' });
      return;
    }

    const chatContext = buildChatContext(project);

    // 建立 SSE 连接
    res.status(200);
    res.setHeader('Content-Type', 'text/event-stream; charset=utf-8');
    res.setHeader('Cache-Control', 'no-cache, no-transform');
    res.setHeader('Connection', 'keep-alive');
    res.setHeader('X-Accel-Buffering', 'no'); // 禁用 Nginx 缓冲，保证逐字到达
    res.flushHeaders();

    let source = 'fallback';
    let hasSuggestions = false;

    // 客户端断开检测：req close 触发后立即停止生成与写入，
    // 避免长连接断开后继续消耗上游 AI 计费（SSE 断连竞态）
    let clientGone = false;
    req.on('close', () => {
      clientGone = true;
    });

    try {
      for await (const evt of streamChatWithAI(message, chatContext, 90000, messages)) {
        // 客户端断开 → 立即终止生成
        if (clientGone || res.writableEnded || res.closed) break;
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
      if (!clientGone && !res.writableEnded && !res.closed) {
        res.write(`data: ${JSON.stringify({ delta: '（回复中断，请重试）', done: true, source: 'fallback' })}\n\n`);
      }
    } finally {
      if (!res.writableEnded) res.end();
    }

    logAudit({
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
