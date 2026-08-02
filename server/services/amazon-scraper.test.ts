// ============================================================
// Amazon 爬虫服务单元测试
// 策略：mock 全局 fetch 使其立即失败，强制走本地兜底数据，
//       保证测试确定性、快速、不依赖真实网络。
// ============================================================

import { describe, it, expect, vi, beforeEach, afterAll } from 'vitest';
import {
  validateAmazonScraperInput,
  searchAmazonProducts,
  searchAmazonThreads,
} from './amazon-scraper.js';

// 模拟网络不可用：实时爬取立即失败 → 走本地兜底数据
beforeEach(() => {
  vi.stubGlobal('fetch', () => {
    throw new Error('network disabled in tests');
  });
});

afterAll(() => {
  vi.unstubAllGlobals();
});

describe('validateAmazonScraperInput', () => {
  it('接受合法参数并返回清洗后的数据', () => {
    const result = validateAmazonScraperInput({ q: 'M3 screw', limit: 10 });
    expect(result.valid).toBe(true);
    expect(result.errors).toHaveLength(0);
    expect(result.data).toEqual({ q: 'M3 screw', limit: 10 });
  });

  it('对 q 做去首尾空格处理', () => {
    const result = validateAmazonScraperInput({ q: '  M4 bolt  ' });
    expect(result.valid).toBe(true);
    expect(result.data?.q).toBe('M4 bolt');
  });

  it('limit 缺省时不填充默认值', () => {
    const result = validateAmazonScraperInput({ q: 'M3 screw' });
    expect(result.valid).toBe(true);
    expect(result.data?.limit).toBeUndefined();
  });

  it('limit 为数字字符串时转换为 number', () => {
    const result = validateAmazonScraperInput({ q: 'M3 screw', limit: '10' });
    expect(result.valid).toBe(true);
    expect(result.data?.limit).toBe(10);
  });

  it('q 缺省时返回 invalid 并给出错误信息', () => {
    const result = validateAmazonScraperInput({ limit: 10 });
    expect(result.valid).toBe(false);
    expect(result.errors.length).toBeGreaterThan(0);
    expect(result.data).toBeNull();
  });

  it('拒绝空字符串 q', () => {
    expect(validateAmazonScraperInput({ q: '   ' }).valid).toBe(false);
  });

  it('拒绝非正整数 limit', () => {
    for (const bad of [0, -1, 1.5, 'abc']) {
      const result = validateAmazonScraperInput({ q: 'M3 screw', limit: bad });
      expect(result.valid).toBe(false);
      expect(result.errors.length).toBeGreaterThan(0);
    }
  });

  it('拒绝空字符串 category', () => {
    const result = validateAmazonScraperInput({ q: 'M3 screw', category: '  ' });
    expect(result.valid).toBe(false);
  });
});

describe('searchAmazonProducts', () => {
  it('网络失败时降级返回本地兜底数据', async () => {
    const res = await searchAmazonProducts('ESP32 development board', 10);
    expect(res.success).toBe(true);
    expect(res.source).toBe('fallback');
    expect(res.results.length).toBeGreaterThan(0);
  });

  it('返回结果包含必要的商品字段', async () => {
    const res = await searchAmazonProducts('ESP32', 5);
    expect(res.success).toBe(true);
    for (const item of res.results) {
      expect(item.title).toBeTruthy();
      expect(item.url).toBeTruthy();
      expect(item.imageUrl).toBeTruthy();
    }
  });

  it('遵守 limit 限制', async () => {
    const res = await searchAmazonProducts('sensor', 3);
    expect(res.results.length).toBeLessThanOrEqual(3);
  });

  it('空查询也能安全返回（不抛异常）', async () => {
    const res = await searchAmazonProducts('   ', 5);
    expect(res.success).toBe(true);
  });
});

describe('searchAmazonThreads', () => {
  it('网络失败时降级返回紧固件兜底数据', async () => {
    const res = await searchAmazonThreads({ q: 'M3 screw', limit: 10 });
    expect(res.success).toBe(true);
    expect(res.source).toBe('fallback');
    expect(res.results.length).toBeGreaterThan(0);
  });

  it('M3 查询命中 M3 系列紧固件', async () => {
    const res = await searchAmazonThreads({ q: 'M3 screw', limit: 20 });
    expect(res.success).toBe(true);
    // 匹配规则同时按 category（screw）命中，M2 系列排在数组前；
    // 断言结果中确实存在尺寸命中的 M3 条目
    expect(res.results.some(item => item.title.includes('M3'))).toBe(true);
  });

  it('查询无匹配时返回通用兜底并带 error 提示', async () => {
    const res = await searchAmazonThreads({ q: 'zzzz-no-such-part', limit: 5 });
    expect(res.success).toBe(true);
    expect(res.results.length).toBeGreaterThan(0);
    expect(res.error).toBe('No relevant products found for this query');
  });
});
