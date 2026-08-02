// ============================================================
// 安全审计日志 — 统一记录敏感操作的审计轨迹
// ============================================================

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOG_DIR = path.join(__dirname, '..', 'logs');
const AUDIT_LOG_PATH = path.join(LOG_DIR, 'audit.log');

export type AuditAction =
  | 'PROJECT_CREATE'
  | 'PROJECT_DELETE'
  | 'PROJECT_UPDATE'
  | 'SETTINGS_CHANGE'
  | 'VERSION_CREATE'
  | 'VERSION_ROLLBACK'
  | 'VERSION_FORK'
  | 'VERSION_SWITCH'
  | 'AI_GENERATE'
  | 'AI_MODIFY'
  | 'CHAT_MESSAGE'
  | 'CIRCUITSIM_GENERATE'
  | 'CIRCUITSIM_CHAT'
  | 'CIRCUITSIM_MODIFY'
  | 'PARTS_SEARCH'
  | 'PARTS_ENRICH'
  | 'PARTS_SEARCH_BY_CATEGORY'
  | 'PROJECT_PUBLISH'
  | 'PROJECT_UNPUBLISH'
  | 'WIRING_ENRICH'
  | 'PARTS_ENRICH_IMAGES'
  | 'CIRCUITSIM_ANALYSIS';

export type AuditResult = 'SUCCESS' | 'FAILURE' | 'DENIED';

export interface AuditEntry {
  timestamp: string;
  action: AuditAction;
  result: AuditResult;
  actor?: string;
  resourceId?: string;
  detail?: string;
  duration?: number;
  error?: string;
}

// 确保日志目录存在
if (!fs.existsSync(LOG_DIR)) {
  fs.mkdirSync(LOG_DIR, { recursive: true });
}

/** 写入一条审计日志（JSONL 格式，追加写入） */
export function auditLog(entry: AuditEntry): void {
  const line = JSON.stringify(entry) + '\n';
  try {
    fs.appendFileSync(AUDIT_LOG_PATH, line, 'utf-8');
  } catch (err) {
    console.error('[audit] Failed to write audit log:', err);
  }
}
