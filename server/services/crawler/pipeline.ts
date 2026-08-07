// ============================================================
// 数据清洗管道：去空字段、去除重复项、时间戳
// 对应 Scrapy-mcp 的 pipelines.py
// ============================================================

/** 清洗配置 */
export interface PipelineOptions {
  /** 丢弃所有字段为空的条目（默认 true） */
  drop_empty_items?: boolean;
  /** 按哪些字段去重（默认所有字段的 JSON 序列化） */
  dedupe_fields?: string[];
  /** 自动附加 crawled_at 时间戳（默认 true） */
  add_timestamp?: boolean;
}

function isFalsyValue(v: unknown): boolean {
  if (v === undefined || v === null) return true;
  if (typeof v === 'string') return v.trim() === '';
  if (Array.isArray(v)) return v.length === 0;
  return false;
}

/** 去除条目中所有空值字段 */
export function cleanItem(item: Record<string, unknown>): Record<string, unknown> {
  const cleaned: Record<string, unknown> = {};
  for (const [k, v] of Object.entries(item)) {
    if (!isFalsyValue(v)) cleaned[k] = v;
  }
  return cleaned;
}

/** 按 JSON 序列化键去重（稳定排序保证键序一致） */
export function dedupeItems<T extends Record<string, unknown>>(items: T[], fields?: string[]): T[] {
  const seen = new Set<string>();
  const result: T[] = [];
  for (const item of items) {
    const target = fields && fields.length > 0
      ? Object.fromEntries(fields.filter(f => f in item).map(f => [f, item[f]]))
      : item;
    const key = JSON.stringify(target, Object.keys(target).sort());
    if (seen.has(key)) continue;
    seen.add(key);
    result.push(item);
  }
  return result;
}

/**
 * 数据管道主入口：清洗 → 去重 → 附时间戳
 */
export function processPipeline<T extends Record<string, unknown>>(
  rawItems: T[],
  options: PipelineOptions = {},
): T[] {
  let items = rawItems;

  if (options.drop_empty_items !== false) {
    items = items
      .map(item => cleanItem(item) as T)
      .filter(item => Object.keys(item).length > 0);
  } else {
    items = items.map(item => cleanItem(item) as T);
  }

  items = dedupeItems(items, options.dedupe_fields);

  if (options.add_timestamp !== false) {
    items = items.map(item => ({ ...item, crawled_at: new Date().toISOString() } as T));
  }

  return items;
}
