import { useId } from 'react';
import type { CSSProperties } from 'react';

interface MechComponent {
  id: string;
  name: string;
  width: number;
  height: number;
  depth: number;
  position: { x: number; y: number; z: number };
  color?: string;
  imageUrl?: string;
}

interface Enclosure {
  width: number; height: number; depth: number;
}

interface BlueprintSVGProps {
  components: MechComponent[];
  enclosure?: Enclosure | null;
  className?: string;
  style?: CSSProperties;
  /** 缩略图模式：隐藏文字与图例，仅保留网格、外壳与组件色块 */
  thumbnail?: boolean;
}

const COMP_COLORS = [
  '#60A5FA', '#F59E0B', '#A78BFA', '#34D399', '#F472B6',
  '#FB923C', '#4ADE80', '#38BDF8', '#C084FC', '#FB7185',
];

function getCompColor(idx: number, explicit?: string): string {
  if (explicit) return explicit;
  return COMP_COLORS[idx % COMP_COLORS.length];
}

/** 将 3D 坐标投影到 2D 俯视图（忽略 Y） */
function projectTop(x: number, z: number, centerX: number, centerZ: number, scale: number) {
  return {
    sx: centerX + (x - 0) * scale,
    sy: centerZ + (z - 0) * scale,
  };
}

/** 计算所有组件和外壳的包围盒，返回 scale 和偏移 */
function computeLayout(components: MechComponent[], enclosure?: Enclosure | null) {
  const padding = 2;
  let minX = Infinity, maxX = -Infinity;
  let minZ = Infinity, maxZ = -Infinity;

  const allBounds = enclosure
    ? [{ x: 0, z: 0, w: enclosure.width, d: enclosure.depth }]
    : [];

  components.forEach(c => {
    allBounds.push({ x: c.position.x, z: c.position.z, w: c.width, d: c.depth });
  });

  allBounds.forEach(b => {
    minX = Math.min(minX, b.x - b.w / 2);
    maxX = Math.max(maxX, b.x + b.w / 2);
    minZ = Math.min(minZ, b.z - b.d / 2);
    maxZ = Math.max(maxZ, b.z + b.d / 2);
  });

  const contentW = maxX - minX || 1;
  const contentD = maxZ - minZ || 1;
  const viewW = contentW + padding * 2;
  const viewD = contentD + padding * 2;

  // SVG 视口默认 600x400
  const svgW = 600;
  const svgH = 400;
  const scale = Math.min(svgW / viewW, svgH / viewD) * 0.85;
  const centerX = svgW / 2;
  const centerY = svgH / 2;

  return { scale, centerX, centerY, minX, maxX, minZ, maxZ };
}

export default function BlueprintSVG({
  components,
  enclosure,
  className = '',
  style,
  thumbnail = false,
}: BlueprintSVGProps) {
  const layout = computeLayout(components, enclosure);
  const { scale, centerX, centerY } = layout;
  // 每个实例使用唯一的 ID 前缀，避免多个蓝图共存时 SVG 引用串号
  const uid = useId().replace(/[^a-zA-Z0-9_-]/g, '');
  const gridSmallId = `grid-small-${uid}`;
  const gridLargeId = `grid-large-${uid}`;
  const glowId = `glow-${uid}`;

  const toX = (x: number, z: number) => centerX + (x - 0) * scale;
  const toY = (x: number, z: number) => centerY + (z - 0) * scale;

  return (
    <svg
      viewBox={`0 0 600 400`}
      className={className}
      style={{
        width: '100%',
        height: '100%',
        background: '#0f172a',
        fontFamily: 'monospace',
        ...style,
      }}
    >
      <defs>
        <pattern id={gridSmallId} width={10 * scale / 5} height={10 * scale / 5} patternUnits="userSpaceOnUse">
          <path d={`M ${10 * scale / 5} 0 L 0 0 0 ${10 * scale / 5}`} fill="none" stroke="#1e293b" strokeWidth={0.5} />
        </pattern>
        <pattern id={gridLargeId} width={50 * scale / 5} height={50 * scale / 5} patternUnits="userSpaceOnUse">
          <rect width={50 * scale / 5} height={50 * scale / 5} fill={`url(#${gridSmallId})`} />
          <path d={`M ${50 * scale / 5} 0 L 0 0 0 ${50 * scale / 5}`} fill="none" stroke="#334155" strokeWidth={1} />
        </pattern>
        <filter id={glowId}>
          <feGaussianBlur stdDeviation="1.5" result="blur" />
          <feMerge><feMergeNode in="blur" /><feMergeNode in="SourceGraphic" /></feMerge>
        </filter>
      </defs>

      {/* 背景网格 */}
      <rect width={600} height={400} fill={`url(#${gridLargeId})`} />

      {/* 外壳 */}
      {enclosure && (
        <g>
          <rect
            x={toX(-enclosure.width / 2, 0)}
            y={toY(0, -enclosure.depth / 2)}
            width={enclosure.width * scale}
            height={enclosure.depth * scale}
            fill="none"
            stroke="#22c55e"
            strokeWidth={2}
            strokeDasharray="8 4"
            rx={4}
          />
          {!thumbnail && (
            <text
              x={toX(0, 0)}
              y={toY(0, -enclosure.depth / 2) - 8}
              textAnchor="middle"
              fill="#22c55e"
              fontSize={11}
              fontWeight="bold"
            >
              外壳 ({enclosure.width} × {enclosure.depth} × {enclosure.height})
            </text>
          )}
        </g>
      )}

      {/* 组件 */}
      {components.map((comp, idx) => {
        const color = getCompColor(idx, comp.color);
        const cx = toX(comp.position.x, comp.position.z);
        const cy = toY(comp.position.x, comp.position.z);
        const w = comp.width * scale;
        const d = comp.depth * scale;

        return (
          <g key={comp.id} filter={`url(#${glowId})`}>
            {/* 填充 */}
            <rect
              x={cx - w / 2}
              y={cy - d / 2}
              width={w}
              height={d}
              fill={color}
              fillOpacity={0.12}
              stroke={color}
              strokeWidth={1.5}
              rx={3}
            />
            {/* 对角线纹理（工程图风格） */}
            <line
              x1={cx - w / 2} y1={cy - d / 2}
              x2={cx + w / 2} y2={cy + d / 2}
              stroke={color} strokeWidth={0.5} opacity={0.3}
            />
            <line
              x1={cx + w / 2} y1={cy - d / 2}
              x2={cx - w / 2} y2={cy + d / 2}
              stroke={color} strokeWidth={0.5} opacity={0.3}
            />
            {/* 名称 */}
            {!thumbnail && (
              <text
                x={cx}
                y={cy - 4}
                textAnchor="middle"
                fill={color}
                fontSize={10}
                fontWeight="bold"
              >
                {comp.name}
              </text>
            )}
            {/* 尺寸标注 */}
            {!thumbnail && (
              <text
                x={cx}
                y={cy + 10}
                textAnchor="middle"
                fill={color}
                fontSize={8}
                opacity={0.8}
              >
                {comp.width}×{comp.depth}×{comp.height}
              </text>
            )}
            {/* 十字基准线 */}
            <line x1={cx - 6} y1={cy} x2={cx + 6} y2={cy} stroke={color} strokeWidth={0.5} opacity={0.5} />
            <line x1={cx} y1={cy - 6} x2={cx} y2={cy + 6} stroke={color} strokeWidth={0.5} opacity={0.5} />
          </g>
        );
      })}

      {/* 图例 */}
      {!thumbnail && (
        <g transform="translate(12, 12)">
          <rect x={0} y={0} width={140} height={components.length * 18 + 28} fill="#0f172a" fillOpacity={0.85} rx={4} stroke="#334155" strokeWidth={1} />
          <text x={8} y={16} fill="#94a3b8" fontSize={10} fontWeight="bold">图例</text>
          {components.map((comp, idx) => (
            <g key={comp.id} transform={`translate(8, ${28 + idx * 18})`}>
              <rect x={0} y={0} width={10} height={10} fill={getCompColor(idx, comp.color)} fillOpacity={0.5} rx={2} />
              <text x={16} y={9} fill="#cbd5e1" fontSize={9}>{comp.name}</text>
            </g>
          ))}
        </g>
      )}
    </svg>
  );
}
