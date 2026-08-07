// ============================================================
// 项目管理共享工具函数 — 路由拆分后统一引用入口
// ============================================================

import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { v4 as uuidv4 } from 'uuid';
import { migrateProject } from './migration.js';
import type { HardwareProject, ProjectVersion, PartSource } from '../types.js';
import { normalizeWiringType } from '../../shared/types.js';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const DATA_DIR = path.join(__dirname, '..', 'data');

/** UUID v4 格式校验正则 */
const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/i;

// ===== 简易文件锁（防并发写竞态） =====
const fileLocks = new Map<string, Promise<void>>();

/**
 * 对指定 id 执行加锁操作，同一时间仅一个操作在进行。
 * 锁覆盖整个「读-改-写」序列时才能根除 TOCTOU 竞态：
 * 并发请求若各自基于旧快照写回，后写者会覆盖先写者。
 * 操作完成后自动解锁。
 */
export async function withProjectLock<T>(id: string, fn: () => T | Promise<T>): Promise<T> {
  while (fileLocks.has(id)) {
    await fileLocks.get(id);
  }
  let unlock: () => void;
  const lock = new Promise<void>((resolve) => { unlock = resolve; });
  fileLocks.set(id, lock);
  try {
    return await fn();
  } finally {
    fileLocks.delete(id);
    unlock!();
  }
}

/** 校验 UUID 并直接写盘（不加锁；由调用方决定是否处于锁内） */
function writeProjectFile(project: HardwareProject): void {
  if (!UUID_RE.test(project.id)) {
    throw new Error(`Invalid project ID format: ${project.id}`);
  }
  const filePath = path.join(DATA_DIR, `${project.id}.json`);
  fs.writeFileSync(filePath, JSON.stringify(project, null, 2), 'utf-8');
}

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

/** 保存项目到磁盘（校验 UUID 防止路径穿越，自动加文件锁防竞态） */
export async function saveProject(project: HardwareProject): Promise<void> {
  await withProjectLock(project.id, () => writeProjectFile(project));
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

/** 用数据对象创建新版本并加入项目。
 *  整个「重读-修改-写回」在项目锁内完成：并发请求不会基于同一旧快照互相覆盖，
 *  后到的请求会基于锁内最新数据追加版本，返回的项目对象同步为最新内容。 */
export async function createNewVersion(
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
): Promise<ProjectVersion> {
  return withProjectLock(project.id, async () => {
    // 锁内重读磁盘最新数据（可能已被并发请求推进），避免基于旧快照覆盖
    const latest = readProject(project.id) ?? project;
    const currentVersion = latest.versions[latest.currentVersionIndex];
    const now = new Date().toISOString();
    const verNum = latest.versions.length + 1;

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

    latest.versions.push(newVersion);
    latest.currentVersionIndex = latest.versions.length - 1;
    syncTopLevelFields(latest);
    writeProjectFile(latest);

    // 同步调用方持有的对象，保证响应体返回最新数据
    project.versions = latest.versions;
    project.currentVersionIndex = latest.currentVersionIndex;
    project.info = latest.info;
    project.bom = latest.bom;
    project.wiring = latest.wiring;
    project.mech = latest.mech;
    project.instructions = latest.instructions;
    project.part = latest.part;
    project.pcb = latest.pcb;
    project.firmware = latest.firmware;

    return newVersion;
  });
}

/** 从 prompt 自动生成修改描述摘要 */
export function summarizePrompt(prompt: string): string {
  const MAX_LEN = 80;
  const trimmed = prompt.trim();
  if (trimmed.length <= MAX_LEN) return trimmed;
  return trimmed.substring(0, MAX_LEN) + '...';
}

// ============================================================
// AI 输出规范化 — 防止模型返回残缺/畸形数据污染项目
// ============================================================

const DEFAULT_INFO = { summary: '', features: [], components: [], complexity: 'beginner' as const };
const DEFAULT_BOM = { items: [], totalCost: 0 };
const DEFAULT_WIRING = { components: [], connections: [] };
const DEFAULT_MECH = { components: [], enclosure: null };
const DEFAULT_INSTRUCTIONS = { steps: [], tools: [], estimatedTime: '' };
const DEFAULT_PART = { alternativeComponents: [] };

/**
 * 规范化来自 AI 的项目数据块。
 * 对每一节（info/bom/wiring/mech/instructions/part/pcb/firmware）：
 * 1. 缺失 → 填入合理默认值
 * 2. 非对象/非数组 → 强制默认值
 * 3. 保留结构但补全缺少的字段
 *
 * 返回一个干净的对象，可安全地用于 ProjectVersion 和 HardwareProject。
 */
export function normalizeProjectData(data: Record<string, any>): {
  info: any;
  bom: any;
  wiring: any;
  mech: any;
  instructions: any;
  part: any;
  pcb: any;
  firmware: any;
} {
  const safe = (obj: any, dflt: any) => {
    if (obj === null || obj === undefined || typeof obj !== 'object') {
      return JSON.parse(JSON.stringify(dflt));
    }
    return obj;
  };

  const safeArray = (obj: any, dflt: any[] = []) => {
    if (!Array.isArray(obj)) return [...dflt];
    return obj;
  };

  const safeString = (obj: any, dflt: string = '') => {
    if (typeof obj !== 'string') return dflt;
    return obj;
  };

  const safeNumber = (obj: any, dflt: number = 0) => {
    if (typeof obj !== 'number' || isNaN(obj)) return dflt;
    return obj;
  };

  // --- info ---
  let info = safe(data?.info, DEFAULT_INFO);
  info = {
    summary: safeString(info.summary, ''),
    features: safeArray(info.features, []),
    components: safeArray(info.components, []),
    complexity: ['beginner', 'intermediate', 'advanced'].includes(info.complexity) ? info.complexity : 'beginner',
  };

  // --- bom ---
  let bom = safe(data?.bom, DEFAULT_BOM);
  const bomItems = safeArray(bom.items, []).map((item: any, idx: number) => ({
    id: safeString(item?.id, `part_${Date.now()}_${idx}`),
    name: safeString(item?.name, 'Unnamed Component'),
    quantity: safeNumber(item?.quantity, 1),
    category: safeString(item?.category, 'electronic'),
    price: safeNumber(item?.price, 0),
    purchaseLinks: safeArray(item?.purchaseLinks, []),
    notes: safeString(item?.notes, ''),
    imageUrl: safeString(item?.imageUrl, ''),
  }));
  bom = {
    items: bomItems,
    totalCost: safeNumber(bom.totalCost, bomItems.reduce((s: number, i: any) => s + i.price * i.quantity, 0)),
  };

  // --- wiring ---
  let wiring = safe(data?.wiring, DEFAULT_WIRING);
  const wiringComponents = safeArray(wiring.components, []).map((comp: any) => ({
    id: safeString(comp?.id, `comp_${Date.now()}`),
    name: safeString(comp?.name, 'Component'),
    type: normalizeWiringType(comp?.type),
    pins: safeArray(comp?.pins, []).map((pin: any, pi: number) => ({
      label: safeString(pin?.label, `pin_${pi}`),
      x: safeNumber(pin?.x, 0),
      y: safeNumber(pin?.y, 0),
    })),
    width: safeNumber(comp?.width, 1),
    height: safeNumber(comp?.height, 1),
  }));
  const wiringConnections = safeArray(wiring.connections, []).map((conn: any) => ({
    from: safeString(conn?.from, ''),
    to: safeString(conn?.to, ''),
    type: ['wire', 'power', 'gnd', 'signal'].includes(conn?.type) ? conn.type : 'wire',
    color: safeString(conn?.color, ''),
  }));
  wiring = {
    components: wiringComponents,
    connections: wiringConnections,
  };

  // --- mech ---
  let mechRaw = safe(data?.mech, DEFAULT_MECH);
  const mechComponents = safeArray(mechRaw.components, []).map((comp: any) => ({
    id: safeString(comp?.id, `mech_${Date.now()}`),
    name: safeString(comp?.name, 'Part'),
    width: safeNumber(comp?.width, 10),
    height: safeNumber(comp?.height, 10),
    depth: safeNumber(comp?.depth, 10),
    position: {
      x: safeNumber(comp?.position?.x, 0),
      y: safeNumber(comp?.position?.y, 0),
      z: safeNumber(comp?.position?.z, 0),
    },
    color: comp?.color ? safeString(comp.color) : undefined,
    imageUrl: comp?.imageUrl ? safeString(comp.imageUrl) : undefined,
  }));
  const mech = {
    components: mechComponents,
    enclosure: mechRaw.enclosure
      ? {
          width: safeNumber(mechRaw.enclosure.width, 100),
          height: safeNumber(mechRaw.enclosure.height, 60),
          depth: safeNumber(mechRaw.enclosure.depth, 30),
        }
      : null,
  };

  // --- instructions ---
  let instructions = safe(data?.instructions, DEFAULT_INSTRUCTIONS);
  const instructionSteps = safeArray(instructions.steps, []).map((step: any, idx: number) => ({
    stepNumber: safeNumber(step?.stepNumber ?? step?.step_number, idx + 1),
    title: safeString(step?.title, `Step ${idx + 1}`),
    description: safeString(step?.description, ''),
    duration: step?.duration ? safeString(step.duration) : undefined,
    warnings: step?.warnings ? safeArray(step.warnings, []) : undefined,
    imageUrl: step?.imageUrl ? safeString(step.imageUrl) : undefined,
  }));
  instructions = {
    steps: instructionSteps,
    tools: safeArray(instructions.tools, []),
    estimatedTime: safeString(instructions.estimatedTime, ''),
  };

  // --- part (alternative components) ---
  let part = safe(data?.part, DEFAULT_PART);
  const altComponents = safeArray(part.alternativeComponents, []).map((group: any) => ({
    forComponent: safeString(group?.forComponent, ''),
    alternatives: safeArray(group?.alternatives, []).map((alt: any) => ({
      name: safeString(alt?.name, 'Alternative'),
      price: safeNumber(alt?.price, 0),
      notes: safeString(alt?.notes, ''),
      imageUrl: alt?.imageUrl ? safeString(alt.imageUrl) : undefined,
    })),
  }));
  part = {
    alternativeComponents: altComponents,
    sources: safeArray(part.sources, []).map((s: any): PartSource => ({
      platform: (safeString(s?.platform, 'other') || 'other') as PartSource['platform'],
      title: safeString(s?.title, ''),
      price: safeNumber(s?.price, 0),
      currency: safeString(s?.currency, 'CNY'),
      url: safeString(s?.url, ''),
      imageUrl: s?.imageUrl ? safeString(s.imageUrl) : undefined,
      specs: s?.specs && typeof s.specs === 'object' ? s.specs as Record<string, string> : undefined,
      rating: s?.rating != null ? safeNumber(s.rating, 0) : undefined,
      reviewCount: s?.reviewCount != null ? safeNumber(s.reviewCount, 0) : undefined,
      inStock: s?.inStock !== undefined ? !!s.inStock : false,
      category: safeString(s?.category, ''),
      brand: s?.brand ? safeString(s.brand) : undefined,
      sku: s?.sku ? safeString(s.sku) : undefined,
      moq: s?.moq != null ? safeNumber(s.moq, 0) : undefined,
      updatedAt: s?.updatedAt ? safeString(s.updatedAt) : undefined,
    })),
  };

  // --- pcb (optional) ---
  let pcb: any = undefined;
  if (data?.pcb !== null && data?.pcb !== undefined) {
    const pcbRaw = safe(data.pcb, { width: 100, height: 80, layers: 2, components: [], traces: [] });
    pcb = {
      width: safeNumber(pcbRaw.width, 100),
      height: safeNumber(pcbRaw.height, 80),
      layers: safeNumber(pcbRaw.layers, 2),
      components: safeArray(pcbRaw.components, []).map((comp: any) => ({
        id: safeString(comp?.id, `pcb_${Date.now()}`),
        name: safeString(comp?.name, 'PCB Part'),
        package: safeString(comp?.package, '0805'),
        x: safeNumber(comp?.x, 10),
        y: safeNumber(comp?.y, 10),
        rotation: safeNumber(comp?.rotation, 0),
        width: safeNumber(comp?.width, 5),
        height: safeNumber(comp?.height, 3),
        layer: ['top', 'bottom'].includes(comp?.layer) ? comp.layer : 'top',
      })),
      traces: safeArray(pcbRaw.traces, []).map((tr: any) => ({
        from: safeString(tr?.from, ''),
        to: safeString(tr?.to, ''),
        layer: ['top', 'bottom'].includes(tr?.layer) ? tr.layer : 'top',
        width: safeNumber(tr?.width, 0.5),
        color: tr?.color ? safeString(tr.color) : undefined,
      })),
    };
  }

  // --- firmware (optional) ---
  let firmware: any = undefined;
  if (data?.firmware !== null && data?.firmware !== undefined) {
    const fwRaw = safe(data.firmware, { platform: '', language: '', files: [] });
    firmware = {
      platform: safeString(fwRaw.platform, ''),
      language: safeString(fwRaw.language, ''),
      files: safeArray(fwRaw.files, []).map((f: any) => ({
        filename: safeString(f?.filename, 'main.ino'),
        language: safeString(f?.language, 'cpp'),
        content: safeString(f?.content, ''),
        description: safeString(f?.description, ''),
      })),
      libraries: fwRaw.libraries ? safeArray(fwRaw.libraries, []) : undefined,
      setupGuide: fwRaw.setupGuide ? safeString(fwRaw.setupGuide) : undefined,
    };
  }

  return { info, bom, wiring, mech, instructions, part, pcb, firmware };
}
