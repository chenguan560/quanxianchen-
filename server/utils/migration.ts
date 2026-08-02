import { v4 as uuidv4 } from 'uuid';
import type { HardwareProject, ProjectVersion } from '../types.js';

/**
 * 将旧格式（无版本）项目迁移到新版本格式。
 * 旧格式：flat 结构 { id, title, prompt, createdAt, info, bom, wiring, ... }
 * 新格式：{ id, title, prompt, createdAt, currentVersionIndex, versions: [...] }
 *          + 顶层 info/bom/wiring/... 与当前版本保持同步
 */
export function migrateProject(data: Record<string, any>): HardwareProject {
  // 如果已经有 versions 字段，说明是新格式，只需确保顶层字段同步
  if (data.versions && Array.isArray(data.versions) && data.versions.length > 0) {
    const idx = data.currentVersionIndex ?? 0;
    const current = data.versions[idx];
    if (current) {
      return {
        id: data.id,
        title: data.title,
        prompt: data.prompt,
        createdAt: data.createdAt,
        currentVersionIndex: idx,
        versions: data.versions,
        info: current.info,
        bom: current.bom,
        wiring: current.wiring,
        mech: current.mech,
        instructions: current.instructions,
        part: current.part,
        pcb: current.pcb,
        firmware: current.firmware,
        publish: data.publish,
        manufacturingDeploy: data.manufacturingDeploy,
        firmwareDeploy: data.firmwareDeploy,
        devOps: data.devOps,
      };
    }
    // versions 存在但 index 越界，修复
    return fixProjectState(data);
  }

  // 旧格式 — 创建初始版本
  const initialVersion: ProjectVersion = {
    versionId: uuidv4(),
    versionLabel: 'v1.0',
    createdAt: data.createdAt || new Date().toISOString(),
    prompt: data.prompt || '',
    parentVersionId: null,
    info: data.info || { summary: '', features: [], components: [], complexity: 'beginner' },
    bom: data.bom || { items: [], totalCost: 0 },
    wiring: data.wiring || { components: [], connections: [] },
    mech: data.mech || { components: [], enclosure: null },
    instructions: data.instructions || { steps: [], tools: [], estimatedTime: '' },
    part: data.part || { alternativeComponents: [] },
    pcb: data.pcb,
    firmware: data.firmware,
  };

  return {
    id: data.id,
    title: data.title || 'Untitled',
    prompt: data.prompt || '',
    createdAt: data.createdAt || new Date().toISOString(),
    currentVersionIndex: 0,
    versions: [initialVersion],
    info: initialVersion.info,
    bom: initialVersion.bom,
    wiring: initialVersion.wiring,
    mech: initialVersion.mech,
    instructions: initialVersion.instructions,
    part: initialVersion.part,
    pcb: initialVersion.pcb,
    firmware: initialVersion.firmware,
    publish: data.publish,
    manufacturingDeploy: data.manufacturingDeploy,
    firmwareDeploy: data.firmwareDeploy,
    devOps: data.devOps,
  };
}

/** 修复 versionIndex 越界问题 */
function fixProjectState(data: Record<string, any>): HardwareProject {
  // 空数组保护：versions 为空时重建一个初始版本
  if (!data.versions || data.versions.length === 0) {
    const fallback: ProjectVersion = {
      versionId: uuidv4(),
      versionLabel: 'v1.0',
      createdAt: data.createdAt || new Date().toISOString(),
      prompt: data.prompt || '',
      parentVersionId: null,
      info: data.info || { summary: '', features: [], components: [], complexity: 'beginner' },
      bom: data.bom || { items: [], totalCost: 0 },
      wiring: data.wiring || { components: [], connections: [] },
      mech: data.mech || { components: [], enclosure: null },
      instructions: data.instructions || { steps: [], tools: [], estimatedTime: '' },
      part: data.part || { alternativeComponents: [] },
      pcb: data.pcb,
      firmware: data.firmware,
    };
    return {
      id: data.id,
      title: data.title,
      prompt: data.prompt,
      createdAt: data.createdAt,
      currentVersionIndex: 0,
      versions: [fallback],
      info: fallback.info,
      bom: fallback.bom,
      wiring: fallback.wiring,
      mech: fallback.mech,
      instructions: fallback.instructions,
      part: fallback.part,
      pcb: fallback.pcb,
      firmware: fallback.firmware,
    };
  }
  const idx = Math.min(data.currentVersionIndex ?? 0, data.versions.length - 1);
  const current = data.versions[idx];
  return {
    id: data.id,
    title: data.title,
    prompt: data.prompt,
    createdAt: data.createdAt,
    currentVersionIndex: idx,
    versions: data.versions,
    info: current.info,
    bom: current.bom,
    wiring: current.wiring,
    mech: current.mech,
    instructions: current.instructions,
    part: current.part,
    pcb: current.pcb,
    firmware: current.firmware,
  };
}

/**
 * 获取当前版本（返回顶层字段结构）
 */
export function getCurrentVersionPayload(project: HardwareProject) {
  const version = project.versions[project.currentVersionIndex];
  if (!version) return null;
  return {
    info: version.info,
    bom: version.bom,
    wiring: version.wiring,
    mech: version.mech,
    instructions: version.instructions,
    part: version.part,
    pcb: version.pcb,
    firmware: version.firmware,
  };
}
