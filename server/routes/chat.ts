// ============================================================
// 聊天路由 — 对话式设计助手
// ============================================================

import { Router, Request, Response } from 'express';
import { readProject } from '../utils/project-helpers.js';
import { validate } from '../middleware/validate.js';
import { chatSchema } from '../validation/schemas.js';
import { auditLog } from '../utils/audit-logger.js';
import { projectWriteLimiter } from '../middleware/rateLimiter.js';

const router = Router();

// POST /api/projects/:id/chat — 发送聊天消息，获取 AI 回复
router.post('/:id/chat', projectWriteLimiter, validate(chatSchema), (req: Request, res: Response) => {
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

    const isContinue = /^(继续|continue|继续生成|继续分析|继续说说|详细说说|展开说说)$/i.test(message.trim());

    const lower = message.toLowerCase();
    let reply = '';
    const suggestions: any[] = [];

    if (isContinue) {
      const lastAiMsg = (messages || []).filter((m: any) => m.role === 'ai').pop();
      if (lastAiMsg) {
        const lastText = lastAiMsg.text;
        if (/厚度|尺寸|外壳/.test(lastText)) {
          reply = '关于外壳尺寸，我还可以进一步优化：\n\n1. 长宽比例调整——根据内部 PCB 尺寸微调外壳长宽比，减少冗余空间\n2. 壁厚优化——在保证强度的前提下减薄壁厚，节省材料成本\n3. 安装柱/螺孔布局——添加结构固定特征\n\n需要我执行哪项优化？';
          suggestions.push(
            { id: 's_' + Date.now() + '_1', text: '根据 PCB 尺寸优化外壳长宽比', category: 'dimension', autoApply: true },
            { id: 's_' + Date.now() + '_2', text: '减薄壁厚以节省材料成本', category: 'dimension', autoApply: true },
          );
        } else if (/type-c|充电|usb/.test(lastText)) {
          reply = '关于充电方案，这里有一些补充：\n\n1. USB-C 支持正反插，建议选用 16-pin 母座以提高可靠性\n2. 配套充电管理芯片建议支持 1A 充电电流\n3. 如果设备使用锂电池，需要增加 DW01 保护芯片和 FS8205 双MOS管\n\n要我帮你把这些全部添加到 BOM 吗？';
          suggestions.push(
            { id: 's_' + Date.now() + '_1', text: '添加完整 USB-C 充电方案到 BOM（含保护电路）', category: 'bom', autoApply: false },
          );
        } else if (/成本|预算|bom/.test(lastText)) {
          reply = '继续 BOM 成本分析：\n\n我可以做以下优化：\n1. 替换高价元件为功能兼容的廉价替代品\n2. 合并同类零件（如将多个阻值的电阻统一）\n3. 优化 PCB 层数和尺寸降低制板费\n4. 建议批量采购的经济数量\n\n要展开哪一项？';
          suggestions.push(
            { id: 's_' + Date.now() + '_1', text: '分析 BOM 中可替换的廉价替代元件', category: 'bom', autoApply: false },
            { id: 's_' + Date.now() + '_2', text: '优化 PCB 尺寸降低制板成本', category: 'pcb', autoApply: false },
          );
        } else {
          reply = '基于之前的讨论，我可以继续深入分析：\n\n' + lastText.slice(0, 120) + '…\n\n请告诉我更具体的方向，我会进一步展开。';
        }
      } else {
        reply = '没有找到之前的聊天记录，请先发送一条具体的消息。';
      }
    } else {
      const pastTopics = (messages || []).map((m: any) => m.text).join(' ') || '';

      if (lower.includes('厚度') || lower.includes('尺寸')) {
        reply = '当前外壳厚度约为 2mm。如需调整，我可以将厚度改为 18mm 并更新 BOM 中的外壳零件。';
        suggestions.push({
          id: 's_' + Date.now() + '_1',
          text: '将外壳厚度调整为 18mm，更新外壳尺寸和材料成本。',
          category: 'dimension',
          autoApply: true,
        });
      } else if (lower.includes('type-c') || lower.includes('充电')) {
        reply = '添加 TYPE-C 充电模块需要：\n1. USB-C 母座 x1\n2. 5V 充电管理芯片 x1\n预计增加 BOM 成本 $2.30。';
        suggestions.push({
          id: 's_' + Date.now() + '_2',
          text: '添加 TYPE-C 充电模块到 BOM 并更新布线。',
          category: 'bom',
          autoApply: false,
        });
      } else if (lower.includes('成本') || lower.includes('预算') || lower.includes('价格')) {
        const total = project.bom.totalCost;
        const elecCost = project.bom.items.filter((i: any) => i.category !== 'structural').reduce((s: number, i: any) => s + i.price * i.quantity, 0);
        const structCost = project.bom.items.filter((i: any) => i.category === 'structural').reduce((s: number, i: any) => s + i.price * i.quantity, 0);
        reply = '当前项目 BOM 总成本为 $' + total.toFixed(2) + '。其中电子零件 $' + elecCost.toFixed(2) + '，结构件 $' + structCost.toFixed(2) + '。';
      } else if (/^(hello|hi|你好|嗨|您好|hey)$/i.test(lower)) {
        reply = '你好！我是 HardwareForge 设计助手 ✦ 可以帮你修改设计、解答技术问题。试试说「调整厚度」或「添加充电」？';
      } else if (/^(谢谢|感谢|thanks)$/i.test(lower)) {
        reply = '不客气！如果需要进一步修改设计，随时告诉我。';
      } else {
        const projectName = project.title || '当前项目';
        const itemCount = project.bom?.items?.length || 0;
        const hasParts = itemCount > 0;
        reply = '收到：「' + message + '」\n\n我在分析「' + projectName + '」的设计…\n\n目前我可以帮你：\n📐 尺寸调整 — 修改外壳厚度、长宽\n📦 BOM 管理 — 添加/移除元件、成本分析\n🔌 电路设计 — 添加充电模块、更新布线\n⚙️ 结构优化 — 改进机械设计\n' + (hasParts ? '当前 BOM 有 ' + itemCount + ' 个零件，总成本 $' + project.bom.totalCost.toFixed(2) : '') + '\n\n请详细描述你需要的变更，或点击下方建议开始。';
        suggestions.push(
          { id: 's_' + Date.now() + '_1', text: '将外壳厚度调整为 18mm', category: 'dimension' },
          { id: 's_' + Date.now() + '_2', text: '添加 TYPE-C 充电模块到 BOM', category: 'bom' },
          { id: 's_' + Date.now() + '_3', text: '查看当前 BOM 成本分析', category: 'bom' },
        );
      }
    }

    auditLog({
      timestamp: new Date().toISOString(),
      action: 'CHAT_MESSAGE',
      result: 'SUCCESS',
      resourceId: project.id,
      detail: `Message: "${message.substring(0, 80)}..."`,
    });

    res.json({
      success: true,
      reply,
      suggestions: suggestions.length > 0 ? suggestions : undefined,
    });
  } catch (error: any) {
    console.error('[chat] Chat error:', error);
    res.status(500).json({ success: false, error: error.message });
  }
});

export default router;
