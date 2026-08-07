// ============================================================
// MechPreview 工具 —— 从 Mech 生成列表预览缩略数据
// 仅提取 BlueprintSVG 渲染所需的字段，保证列表接口轻量化。
// ============================================================

import type { Mech, MechComponent, MechPreview } from '../types';

/**
 * 从 Mech 转换出 MechPreview（无 Mech 时返回 null）。
 * 组件直接透传 id/name/尺寸/位置/颜色/贴图，不携带任何额外字段。
 */
export function toMechPreview(mech: Mech | null | undefined): MechPreview | null {
  if (!mech || !Array.isArray(mech.components)) return null;

  return {
    components: mech.components
      .filter((c): c is MechComponent => Boolean(c && c.position))
      .map((c) => ({
        id: c.id,
        name: c.name,
        width: c.width,
        height: c.height,
        depth: c.depth,
        position: { x: c.position.x, y: c.position.y, z: c.position.z },
        color: c.color,
        imageUrl: c.imageUrl,
      })),
    enclosure: mech.enclosure
      ? {
          width: mech.enclosure.width,
          height: mech.enclosure.height,
          depth: mech.enclosure.depth,
        }
      : null,
  };
}
