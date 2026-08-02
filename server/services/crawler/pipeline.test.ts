import { describe, it, expect } from 'vitest';
import { cleanItem, dedupeItems, processPipeline } from './pipeline.js';

describe('cleanItem', () => {
  it('移除空字符串 / null / undefined / 空数组', () => {
    const cleaned = cleanItem({ a: '', b: null, c: undefined, d: [], e: 'keep', f: '  ' });
    expect(cleaned).toEqual({ e: 'keep' });
  });

  it('保留 0 / false / "0" 等假值但不为空的值', () => {
    const cleaned = cleanItem({ a: 0, b: false, c: '0', d: 0.0 });
    expect(cleaned).toEqual({ a: 0, b: false, c: '0', d: 0.0 });
  });
});

describe('dedupeItems', () => {
  it('按整条记录 JSON 去重且保持首次出现顺序', () => {
    const items = [{ a: 1 }, { a: 1 }, { a: 2, b: 3 }, { a: 1 }];
    const out = dedupeItems(items);
    expect(out).toEqual([{ a: 1 }, { a: 2, b: 3 }]);
  });

  it('指定字段时仅按这些字段去重', () => {
    const items = [
      { id: 'x', note: 'first' },
      { id: 'x', note: 'second' },
      { id: 'y', note: 'third' },
    ];
    const out = dedupeItems(items, ['id']);
    expect(out).toEqual([
      { id: 'x', note: 'first' },
      { id: 'y', note: 'third' },
    ]);
  });

  it('字段顺序不影响去重结果', () => {
    const out = dedupeItems([{ a: 1, b: 2 }, { b: 2, a: 1 }]);
    expect(out).toHaveLength(1);
  });
});

describe('processPipeline', () => {
  it('默认：清洗 → 去重 → 附加 crawled_at 时间戳', () => {
    const raw = [
      { title: 'A', empty: '' },
      { title: 'A' },
      { title: 'B' },
    ];
    const out = processPipeline(raw) as Array<{ title: string; crawled_at?: string }>;
    expect(out).toHaveLength(2); // 空字段条目被丢弃 + 重复项合并
    expect(out[0].title).toBe('A');
    expect(out[1].title).toBe('B');
    expect(out[0].crawled_at).toMatch(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}/);
  });

  it('add_timestamp:false 时不附加时间戳', () => {
    const out = processPipeline([{ title: 'A' }], { add_timestamp: false });
    expect(out[0]).toEqual({ title: 'A' });
    expect('crawled_at' in out[0]).toBe(false);
  });

  it('drop_empty_items:false 时保留全空条目（只清洗字段）', () => {
    const out = processPipeline([{ a: '', b: 'x' }, { a: '' }], { drop_empty_items: false });
    // 全空条目 {a:''} 清洗为 {}，仍保留（去重后只剩一条）
    expect(out).toHaveLength(2);
    expect(out[0]).toEqual({ b: 'x', crawled_at: expect.any(String) });
  });

  it('空数组直接返回空数组', () => {
    expect(processPipeline([])).toEqual([]);
  });
});
