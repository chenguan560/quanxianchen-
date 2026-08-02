import { describe, it, expect } from 'vitest';
import { collectFields, toJson, toJsonl, toCsv, exportData } from './exporters.js';

describe('collectFields', () => {
  it('按出现顺序收集所有字段的并集', () => {
    expect(collectFields([{ a: 1, b: 2 }, { b: 3, c: 4 }])).toEqual(['a', 'b', 'c']);
  });
});

describe('toJson / toJsonl', () => {
  it('toJson 紧凑与美化', () => {
    expect(toJson([{ a: 1 }])).toBe('[{"a":1}]');
    expect(toJson([{ a: 1 }], true)).toContain('\n');
  });

  it('toJsonl 每行一条记录', () => {
    const s = toJsonl([{ a: 1 }, { b: 2 }]);
    expect(s.split('\n')).toEqual(['{"a":1}', '{"b":2}']);
  });
});

describe('toCsv', () => {
  const items = [
    { name: '螺丝', price: 1.5, tags: ['a', 'b'] },
    { name: '扳手, 大号', price: 9.9 },
  ];

  it('生成表头 + 数据行', () => {
    const csv = toCsv(items);
    const lines = csv.split('\n');
    expect(lines[0]).toBe('name,price,tags');
    expect(lines).toHaveLength(3);
  });

  it('含逗号/引号/换行的值被引号包裹并转义', () => {
    const csv = toCsv([{ name: 'a"b', desc: 'line1\nline2', comma: 'x,y' }]);
    expect(csv).toContain('"a""b"');
    expect(csv).toContain('"line1\nline2"');
    expect(csv).toContain('"x,y"');
  });

  it('数组/对象值 JSON 序列化（CSV 引号转义后）', () => {
    const csv = toCsv(items);
    expect(csv).toContain('"[""a"",""b""]"');
  });

  it('空数组返回空字符串', () => {
    expect(toCsv([])).toBe('');
  });
});

describe('exportData 分发', () => {
  const items = [{ a: 1 }];
  it('json / jsonl / csv 分别输出', () => {
    expect(exportData(items, 'json')).toBe('[{"a":1}]');
    expect(exportData(items, 'jsonl')).toBe('{"a":1}');
    expect(exportData(items, 'csv')).toBe('a\n1');
  });
  it('未知格式回退 json', () => {
    expect(exportData(items, 'xml' as never)).toBe('[{"a":1}]');
  });
});
