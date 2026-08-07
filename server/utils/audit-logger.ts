// ============================================================
// 安全审计日志 — 统一记录敏感操作的审计轨迹
// 写入采用异步 + 降级策略：失败不会中断主流程，但会记录告警
// ============================================================

import fs from 'fs';
import fsp from 'fs/promises';
import path from 'path';
import { fileURLToPath } from 'url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const LOG_DIR = path.join(__dirname, '..', 'logs');
const AUDIT_LOG_PATH = path.join(LOG_DIR, 'audit.log');

/** 串行写入队列：保证追加顺序且不并发写同一文件（append 本身原子，队列防乱序） */
let writeChain: Promise<void> = Promise.resolve();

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

/** 异步确保日志目录存在；失败返回 false，不抛错（避免模块加载/首写崩溃） */
async function ensureLogDir(): Promise<boolean> {
  try {
    await fsp.mkdir(LOG_DIR, { recursive: true });
    return true;
  } catch (err) {
    console.error('[audit] Failed to create log dir:', err);
    return false;
  }
}

/** 写入一条审计日志（JSONL 格式，追加写入）。
 *  异步追加 + 队列串行化：不阻塞事件循环，失败记录告警不中断主流程。 */
export function auditLog(entry: AuditEntry): void {
  const line = JSON.stringify(entry) + '\n';
  // 链式排队，保证写入顺序；队列自身吞错避免 unhandled rejection
  writeChain = writeChain
    .then(() => ensureLogDir())
    .then(ok => {
      if (!ok) return;
      return fsp.appendFile(AUDIT_LOG_PATH, line, 'utf-8');
    })
    .catch(err => {
      // 审计失败必须可见：console.error 保留，避免“静默丢失”
      console.error('[audit] Failed to write audit log:', err);
    });
}
