// ============================================================
// 部署面板搜索服务单元测试
// 策略：mock 全局 fetch 使其立即失败，强制走本地兜底数据，
//       验证三个部署面板（制造/固件/DevOps）的关键词提取与降级搜索。
// ============================================================

import { describe, it, expect, vi, beforeEach, afterAll } from 'vitest';
import {
  searchManufacturingParts,
  searchFirmwareParts,
  searchDevOpsParts,
} from './deploy-scraper.js';

// 模拟网络不可用：实时爬取立即失败 → 走本地兜底数据
beforeEach(() => {
  vi.stubGlobal('fetch', () => {
    throw new Error('network disabled in tests');
  });
});

afterAll(() => {
  vi.unstubAllGlobals();
});

describe('searchManufacturingParts', () => {
  it('返回非空兜底结果', async () => {
    const res = await searchManufacturingParts('Arduino sensor project');
    expect(res.success).toBe(true);
    expect(res.results.length).toBeGreaterThan(0);
  });

  it('每个结果都包含必要字段', async () => {
    const res = await searchManufacturingParts('soldering station');
    expect(res.success).toBe(true);
    for (const item of res.results) {
      expect(item.title).toBeTruthy();
      expect(item.url).toBeTruthy();
    }
  });
});

describe('searchFirmwareParts', () => {
  it('返回非空兜底结果', async () => {
    const res = await searchFirmwareParts('ESP32 development board');
    expect(res.success).toBe(true);
    expect(res.results.length).toBeGreaterThan(0);
  });

  it('空标题也能安全返回', async () => {
    const res = await searchFirmwareParts('');
    expect(res.success).toBe(true);
  });
});

describe('searchDevOpsParts', () => {
  it('返回非空兜底结果', async () => {
    const res = await searchDevOpsParts('IoT gateway with LoRa');
    expect(res.success).toBe(true);
    expect(res.results.length).toBeGreaterThan(0);
  });
});
