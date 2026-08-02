// ============================================================
// 路由器参数校验 Zod Schema 冒烟测试
// ============================================================

import { describe, it, expect } from 'vitest';
import {
  generateSchema,
  chatSchema,
  settingsSchema,
  createVersionSchema,
  rollbackSchema,
  forkSchema,
} from './schemas.js';

describe('generateSchema', () => {
  it('接受合法的 prompt', () => {
    const result = generateSchema.safeParse({ prompt: '设计一个温控风扇' });
    expect(result.success).toBe(true);
  });

  it('拒绝空 prompt', () => {
    const result = generateSchema.safeParse({ prompt: '' });
    expect(result.success).toBe(false);
  });

  it('拒绝超过 2000 字符的 prompt', () => {
    const result = generateSchema.safeParse({ prompt: 'x'.repeat(2001) });
    expect(result.success).toBe(false);
  });

  it('拒绝缺少 prompt 字段', () => {
    const result = generateSchema.safeParse({});
    expect(result.success).toBe(false);
  });
});

describe('chatSchema', () => {
  it('接受合法消息', () => {
    const result = chatSchema.safeParse({ message: '帮我优化设计' });
    expect(result.success).toBe(true);
  });

  it('接受带历史消息', () => {
    const result = chatSchema.safeParse({
      message: '继续说',
      messages: [
        { role: 'user', text: '你好' },
        { role: 'ai', text: '你好！有什么可以帮你的？' },
      ],
    });
    expect(result.success).toBe(true);
  });

  it('拒绝空消息', () => {
    const result = chatSchema.safeParse({ message: '' });
    expect(result.success).toBe(false);
  });
});

describe('settingsSchema', () => {
  it('接受空对象（所有字段可选）', () => {
    const result = settingsSchema.safeParse({});
    expect(result.success).toBe(true);
  });

  it('接受合法设置', () => {
    const result = settingsSchema.safeParse({
      openaiApiKey: 'sk-test-key',
      openaiBaseUrl: 'https://api.example.com',
      openaiModel: 'gpt-4',
      theme: 'dark',
      debugMode: true,
      openaiMaxTokens: 4096,
      openaiTemperature: 0.7,
    });
    expect(result.success).toBe(true);
  });

  it('拒绝 HTTP（非 HTTPS）的 base URL', () => {
    const result = settingsSchema.safeParse({
      openaiBaseUrl: 'http://api.example.com',
    });
    expect(result.success).toBe(false);
  });

  it('拒绝非法的 theme 值', () => {
    const result = settingsSchema.safeParse({ theme: 'blue' });
    expect(result.success).toBe(false);
  });

  it('拒绝超出范围的 temperature', () => {
    const result = settingsSchema.safeParse({ openaiTemperature: 3 });
    expect(result.success).toBe(false);
  });
});

describe('createVersionSchema', () => {
  it('接受空对象（所有字段可选）', () => {
    const result = createVersionSchema.safeParse({});
    expect(result.success).toBe(true);
  });

  it('接受完整合法参数', () => {
    const result = createVersionSchema.safeParse({
      prompt: '优化BOM',
      parentVersionId: '550e8400-e29b-41d4-a716-446655440000',
      description: '更新元器件选型',
      affectedModules: ['bom', 'wiring'],
      label: 'v2.0',
    });
    expect(result.success).toBe(true);
  });

  it('拒绝非法 UUID 格式的 parentVersionId', () => {
    const result = createVersionSchema.safeParse({
      parentVersionId: 'not-a-uuid',
    });
    expect(result.success).toBe(false);
  });
});

describe('rollbackSchema', () => {
  it('接受合法 UUID', () => {
    const result = rollbackSchema.safeParse({
      versionId: '550e8400-e29b-41d4-a716-446655440000',
    });
    expect(result.success).toBe(true);
  });

  it('拒绝非法 versionId', () => {
    const result = rollbackSchema.safeParse({ versionId: '' });
    expect(result.success).toBe(false);
  });
});

describe('forkSchema', () => {
  it('接受合法参数', () => {
    const result = forkSchema.safeParse({
      fromVersionId: '550e8400-e29b-41d4-a716-446655440000',
      newLabel: 'experimental-fork',
      prompt: '尝试新走线方案',
    });
    expect(result.success).toBe(true);
  });

  it('拒绝缺少 fromVersionId', () => {
    const result = forkSchema.safeParse({});
    expect(result.success).toBe(false);
  });
});
