// ============================================================
// 项目管理共享工具函数 — 路由拆分后统一引用入口
// ============================================================

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { v4 as uuidv4 } from 'uuid';
import { migrateProject } from './migration.js';
import type { HardwareProject, ProjectVersion } from '../types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', 'data');

/** UUID v4 格式校验正则 */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// ===== 基础 CRUD =====

/**
 * 读取项目文件并迁移到最新格式。
 * @param id - 项目 UUID v4，非 UUID 格式直接返回 null（防路径穿越）
 */
export function readProject(id: string): HardwareProject | null {
  if (!UUID_RE.test(id)) return null;
  const filePath = path.join(DATA_DIR, `${id}.json`);
  if (!fs.existsSync(filePath)) return null;
  const raw = fs.readFileSync(filePath, 'utf-8');
  const data = JSON.parse(raw);
  return migrateProject(data);
}

/** 保存项目到磁盘 */
export function saveProject(project: HardwareProject): void {
  const filePath = path.join(DATA_DIR, `${project.id}.json`);
  fs.writeFileSync(filePath, JSON.stringify(project, null, 2), 'utf-8');
}

/** 同步顶层字段到当前版本 */
export function syncTopLevelFields(project: HardwareProject): void {
  const current = project.versions[project.currentVersionIndex];
  if (!current) return;
  project.info = current.info;
  project.bom = current.bom;
  project.wiring = current.wiring;
  project.mech = current.mech;
  project.instructions = current.instructions;
  project.part = current.part;
  project.pcb = current.pcb;
  project.firmware = current.firmware;
}

/** 从当前版本拷贝所有项目数据字段（深拷贝） */
export function cloneCurrentVersionData(project: HardwareProject) {
  const cv = project.versions[project.currentVersionIndex];
  return {
    info: JSON.parse(JSON.stringify(cv.info)),
    bom: JSON.parse(JSON.stringify(cv.bom)),
    wiring: JSON.parse(JSON.stringify(cv.wiring)),
    mech: JSON.parse(JSON.stringify(cv.mech)),
    instructions: JSON.parse(JSON.stringify(cv.instructions)),
    part: JSON.parse(JSON.stringify(cv.part)),
    pcb: cv.pcb ? JSON.parse(JSON.stringify(cv.pcb)) : undefined,
    firmware: cv.firmware ? JSON.parse(JSON.stringify(cv.firmware)) : undefined,
  };
}

// ===== 版本创建 =====

/** 用数据对象创建新版本并加入项目 */
export function createNewVersion(
  project: HardwareProject,
  data: {
    info: any;
    bom: any;
    wiring: any;
    mech: any;
    instructions: any;
    part: any;
    pcb?: any;
    firmware?: any;
  },
  overrides?: {
    prompt?: string;
    parentVersionId?: string | null;
    modificationDescription?: string;
    affectedModules?: string[];
    versionLabel?: string;
  }
): ProjectVersion {
  const currentVersion = project.versions[project.currentVersionIndex];
  const now = new Date().toISOString();
  const verNum = project.versions.length + 1;

  const newVersion: ProjectVersion = {
    versionId: uuidv4(),
    versionLabel: overrides?.versionLabel || `v${verNum}.0`,
    createdAt: now,
    prompt: overrides?.prompt || '',
    parentVersionId: overrides?.parentVersionId !== undefined ? overrides.parentVersionId : (currentVersion?.versionId || null),
    modificationDescription: overrides?.modificationDescription || '',
    affectedModules: overrides?.affectedModules || [],
    info: JSON.parse(JSON.stringify(data.info)),
    bom: JSON.parse(JSON.stringify(data.bom)),
    wiring: JSON.parse(JSON.stringify(data.wiring)),
    mech: JSON.parse(JSON.stringify(data.mech)),
    instructions: JSON.parse(JSON.stringify(data.instructions)),
    part: JSON.parse(JSON.stringify(data.part)),
    pcb: data.pcb ? JSON.parse(JSON.stringify(data.pcb)) : undefined,
    firmware: data.firmware ? JSON.parse(JSON.stringify(data.firmware)) : undefined,
  };

  project.versions.push(newVersion);
  project.currentVersionIndex = project.versions.length - 1;
  syncTopLevelFields(project);
  saveProject(project);

  return newVersion;
}

/** 从 prompt 自动生成修改描述摘要 */
export function summarizePrompt(prompt: string): string {
  const MAX_LEN = 80;
  const trimmed = prompt.trim();
  if (trimmed.length <= MAX_LEN) return trimmed;
  return trimmed.substring(0, MAX_LEN) + '...';
}
