// ============================================================
// 导出器：JSON / CSV / JSONL
// 对应 Scrapy-mcp 的 exporters.py
// ============================================================

/** CSV 转义（含公式注入防护：以 = + - @ 开头的单元格加前缀 '） */
function escapeCsv(value: unknown): string {
  if (value === undefined || value === null) return '';
  let s: string;
  if (Array.isArray(value) || typeof value === 'object') {
    s = JSON.stringify(value);
  } else {
    s = String(value);
  }
  if (/^[\s]*[=+\-@]/.test(s)) {
    s = `'${s}`;
  }
  if (/[",\n\r]/.test(s)) {
    s = `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/** 提取所有条目字段的并集（保持出现顺序） */
export function collectFields(items: Record<string, unknown>[]): string[] {
  const seen = new Set<string>();
  for (const item of items) {
    for (const key of Object.keys(item)) {
      seen.add(key);
    }
  }
  return [...seen];
}

export function toJson(items: Record<string, unknown>[], pretty = false): string {
  return pretty ? JSON.stringify(items, null, 2) : JSON.stringify(items);
}

export function toJsonl(items: Record<string, unknown>[]): string {
  return items.map(item => JSON.stringify(item)).join('\n');
}

export function toCsv(items: Record<string, unknown>[]): string {
  if (items.length === 0) return '';
  const fields = collectFields(items);
  const header = fields.map(escapeCsv).join(',');
  const rows = items.map(item => fields.map(f => escapeCsv(item[f])).join(','));
  return [header, ...rows].join('\n');
}

export type ExportFormat = 'json' | 'jsonl' | 'csv';

export function exportData(items: Record<string, unknown>[], format: ExportFormat, pretty = false): string {
  switch (format) {
    case 'jsonl': return toJsonl(items);
    case 'csv': return toCsv(items);
    case 'json':
    default: return toJson(items, pretty);
  }
}
