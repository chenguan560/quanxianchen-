/**
 * CSV 单元格安全转义：
 * 1. 公式注入防护：以 = + - @ 开头的值加前缀 '（Excel/Google Sheets 打开时不会执行）
 * 2. 结构转义：含逗号/引号/换行的值用双引号包裹并转义内部引号
 */
export function csvCell(value: string | number): string {
  let s = String(value);
  if (/^[\s]*[=+\-@]/.test(s)) {
    s = `'${s}`;
  }
  if (/[",\n\r]/.test(s)) {
    s = `"${s.replace(/"/g, '""')}"`;
  }
  return s;
}

/** 将行数组编码为一行 CSV */
export function csvRow(cells: Array<string | number>): string {
  return cells.map(csvCell).join(',');
}

/** 将二维数组编码为完整 CSV 文本（带 BOM 以便 Excel 正确识别 UTF-8） */
export function toCsv(rows: Array<Array<string | number>>): string {
  return '\uFEFF' + rows.map(csvRow).join('\n');
}
