import React, { Component, Suspense, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Edges } from '@react-three/drei';
import * as THREE from 'three';

// ============================================================
// Error boundary — WebGL/渲染异常时兜底，避免整棵子树被卸载
// （与 MechView3D 保持一致的成熟保护）
// ============================================================
class CanvasErrorBoundary extends Component<{ children: ReactNode; fallback?: ReactNode }> {
  state = { hasError: false };
  static getDerivedStateFromError() { return { hasError: true }; }
  render() {
    if (this.state.hasError) {
      return this.props.fallback ?? <div style={{ padding: 20, color: '#ef4444' }}>3D 渲染不可用，请检查浏览器 WebGL 支持。</div>;
    }
    return this.props.children;
  }
}

// ============================================================
// Types — extends the spirit of MechView3DProps with explode
// ============================================================

export interface MechViewComponent {
  id: string;
  name: string;
  width: number;
  height: number;
  depth: number;
  position: { x: number; y: number; z: number };
  color?: string;
}

export interface MechView3DExplodeProps {
  components: MechViewComponent[];
  enclosure?: { width: number; height: number; depth: number } | null;
  /** dark background (hardwareforge) vs light (industrial) */
  dark?: boolean;
  showGrid?: boolean;
  className?: string;
  style?: CSSProperties;
  /** 渲染风格 */
  variant?: 'wireframe' | 'solid' | 'blueprint';
  /** 0 = 原始位置, 1 = 完全爆开 */
  explodeFactor?: number;
  /** 是否透明模式（所有 mesh opacity → 0.3） */
  transparentMode?: boolean;
}

// ============================================================
// Layout semantics & bounds helpers
// ------------------------------------------------------------
// position 语义：组件/外壳的“放置坐标”（最小角点，即盒子左下角），
// 盒子中心 = position + (w/2, h/2, d/2)。
// 爆炸以“内容包围盒中心”为基准径向外扩，相机自动取景包围盒。
// ============================================================

interface Box3D {
  center: [number, number, number];
  half: [number, number, number];
}

function computeContentBounds(
  boxes: Box3D[],
  kk: number,
  pivot: [number, number, number],
): { min: [number, number, number]; max: [number, number, number] } {
  if (boxes.length === 0) return { min: [0, 0, 0], max: [0, 0, 0] };
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (const b of boxes) {
    const cx = pivot[0] + (b.center[0] - pivot[0]) * kk;
    const cy = pivot[1] + (b.center[1] - pivot[1]) * kk;
    const cz = pivot[2] + (b.center[2] - pivot[2]) * kk;
    minX = Math.min(minX, cx - b.half[0]);
    minY = Math.min(minY, cy - b.half[1]);
    minZ = Math.min(minZ, cz - b.half[2]);
    maxX = Math.max(maxX, cx + b.half[0]);
    maxY = Math.max(maxY, cy + b.half[1]);
    maxZ = Math.max(maxZ, cz + b.half[2]);
  }
  return { min: [minX, minY, minZ], max: [maxX, maxY, maxZ] };
}

// ============================================================
// Colors & helpers (mirrors MechView3D)
// ============================================================

const COMP_COLORS = [
  '#60A5FA', '#F59E0B', '#A78BFA', '#34D399', '#F472B6',
  '#FB923C', '#4ADE80', '#38BDF8', '#C084FC', '#FB7185',
];

function getCompColor(idx: number, explicit?: string): string {
  if (explicit) return explicit;
  return COMP_COLORS[idx % COMP_COLORS.length];
}

// ============================================================
// Camera — 自动取景：滑块拖动/数据变化时平滑跟随包围盒，
// 静止后停止，不干扰用户手动旋转。
// ============================================================

function FitCamera({ boxes, explodeFactor }: { boxes: Box3D[]; explodeFactor: number }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const controlsRef = useRef<any>(null);
  const first = useRef(true);
  const animating = useRef(true);
  const lastK = useRef<number | null>(null);
  const pivotRef = useRef<[number, number, number] | null>(null);

  const pivot = useMemo<[number, number, number]>(() => {
    const b = computeContentBounds(boxes, 1, [0, 0, 0]);
    return [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2];
  }, [boxes]);
  pivotRef.current = pivot;

  // 数据（项目/组件）变化 → 重新取景
  useEffect(() => {
    first.current = true;
    animating.current = true;
    lastK.current = null;
  }, [boxes]);

  useFrame(() => {
    const kk = 1 + explodeFactor * 1.5;
    if (lastK.current === null || Math.abs(lastK.current - kk) > 0.0005) {
      lastK.current = kk;
      animating.current = true;
    }
    const b = computeContentBounds(boxes, kk, pivot);
    const cx = (b.min[0] + b.max[0]) / 2;
    const cy = (b.min[1] + b.max[1]) / 2;
    const cz = (b.min[2] + b.max[2]) / 2;
    const maxDim = Math.max(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2], 0.001);
    const dist = maxDim * 2.15;
    const dir = new THREE.Vector3(1, 0.72, 1).normalize();
    const tx = cx + dir.x * dist;
    const ty = cy + dir.y * dist;
    const tz = cz + dir.z * dist;
    const controls = controlsRef.current;

    if (first.current) {
      camera.position.set(tx, ty, tz);
      controls?.target.set(cx, cy, cz);
      first.current = false;
      animating.current = false;
      return;
    }
    if (!animating.current) return;
    const k = 0.15;
    camera.position.x += (tx - camera.position.x) * k;
    camera.position.y += (ty - camera.position.y) * k;
    camera.position.z += (tz - camera.position.z) * k;
    controls?.target.lerp(new THREE.Vector3(cx, cy, cz), k);
    const done =
      Math.abs(camera.position.x - tx) < 0.05 &&
      Math.abs(camera.position.y - ty) < 0.05 &&
      Math.abs(camera.position.z - tz) < 0.05;
    if (done) animating.current = false;
  });

  return (
    <OrbitControls
      ref={controlsRef}
      enableDamping
      dampingFactor={0.1}
      minDistance={0.5}
      maxDistance={400}
    />
  );
}

// ============================================================
// Sub-components
// ============================================================

// ============================================================
// TextSprite — canvas 同步生成文字纹理的精灵标签。
// 替代 drei <Text>：后者依赖 troika 异步加载字体并触发 Suspense 挂起，
// 字体请求失败/超时会导致整个 3D 场景永久空白。sprite 方案
// 零网络依赖、零挂起，任何环境都能渲染出来。
// ============================================================
function TextSprite({
  text,
  color,
  fontSize,
  position,
}: {
  text: string;
  color: string;
  fontSize: number;
  position: [number, number, number];
}) {
  const { texture, aspect } = useMemo(() => {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return { texture: null, aspect: 4 };
    const px = Math.max(48, Math.round(fontSize * 96));
    const font = `600 ${px}px system-ui, "Segoe UI", Arial, sans-serif`;
    ctx.font = font;
    const pad = px * 0.5;
    const w = Math.max(64, Math.ceil(ctx.measureText(text).width + pad * 2));
    const h = Math.ceil(px * 1.7);
    canvas.width = w;
    canvas.height = h;
    const c2 = canvas.getContext('2d')!;
    c2.font = font;
    c2.textAlign = 'center';
    c2.textBaseline = 'middle';
    c2.fillStyle = color;
    c2.fillText(text, w / 2, h / 2);
    const tex = new THREE.CanvasTexture(canvas);
    tex.anisotropy = 4;
    return { texture: tex, aspect: w / h };
  }, [text, color, fontSize]);

  useEffect(() => () => texture?.dispose(), [texture]);

  if (!texture) return null;

  return (
    <sprite position={position} scale={[fontSize * aspect * 1.15, fontSize * 1.15, 1]} renderOrder={5}>
      <spriteMaterial map={texture} transparent depthWrite={false} />
    </sprite>
  );
}

/** 尺寸标注（同 MechView3D，支持缩放） */
function DimLabel({ w, h, d, color, scale = 1 }: { w: number; h: number; d: number; color: string; scale?: number }) {
  const fontSize = 0.22 * scale;
  const offset = 0.35 * scale;
  return (
    <group>
      <TextSprite position={[0, -h / 2 - offset, d / 2 + offset]} fontSize={fontSize} color={color} text={`W: ${w.toFixed(1)}`} />
      <TextSprite position={[-w / 2 - offset, 0, d / 2 + offset]} fontSize={fontSize} color={color} text={`H: ${h.toFixed(1)}`} />
      <TextSprite position={[w / 2 + offset, -h / 2 - offset, 0]} fontSize={fontSize} color={color} text={`D: ${d.toFixed(1)}`} />
    </group>
  );
}

/** 支持爆炸位移 + 透明度覆写的组件盒子 */
function ExplodableCompBox({
  comp,
  idx,
  variant,
  explodeFactor,
  transparentMode,
  pivot,
  labelScale,
}: {
  comp: MechViewComponent;
  idx: number;
  variant: 'wireframe' | 'solid' | 'blueprint';
  explodeFactor: number;
  transparentMode: boolean;
  pivot: [number, number, number];
  labelScale: number;
}) {
  const color = getCompColor(idx, comp.color);
  const dim: [number, number, number] = [comp.width, comp.height, comp.depth];
  const half: [number, number, number] = [comp.width / 2, comp.height / 2, comp.depth / 2];
  // 角点语义 → 中心
  const ownCenter: [number, number, number] = [
    comp.position.x + half[0],
    comp.position.y + half[1],
    comp.position.z + half[2],
  ];
  // 爆炸位移: 以内容包围盒中心为基准径向外扩
  const kk = 1 + explodeFactor * 1.5;
  const pos: [number, number, number] = [
    pivot[0] + (ownCenter[0] - pivot[0]) * kk,
    pivot[1] + (ownCenter[1] - pivot[1]) * kk,
    pivot[2] + (ownCenter[2] - pivot[2]) * kk,
  ];

  // 透明度策略: transparentMode 下所有 mesh 强制 0.3，否则保持原值
  const meshOpacity = transparentMode ? 0.3 : undefined; // undefined → 组件自己的默认值

  if (variant === 'blueprint') {
    return (
      <group position={pos}>
        <mesh>
          <boxGeometry args={dim} />
          <meshBasicMaterial
            transparent
            opacity={transparentMode ? 0.3 : 0}
          />
        </mesh>
        <Edges color="#60A5FA" lineWidth={2} />
        <TextSprite
          position={[0, comp.height / 2 + 0.5 * labelScale, 0]}
          fontSize={0.3 * labelScale}
          color="#93C5FD"
          text={comp.name}
        />
        <DimLabel w={comp.width} h={comp.height} d={comp.depth} color="#60A5FA" scale={labelScale} />
      </group>
    );
  }

  if (variant === 'wireframe') {
    return (
      <group position={pos}>
        <mesh>
          <boxGeometry args={dim} />
          <meshStandardMaterial
            transparent
            opacity={transparentMode ? 0.3 : 0}
          />
        </mesh>
        <Edges color={color} lineWidth={1.5} />
        <TextSprite
          position={[0, comp.height / 2 + 0.5 * labelScale, 0]}
          fontSize={0.3 * labelScale}
          color="#94a3b8"
          text={comp.name}
        />
        <DimLabel w={comp.width} h={comp.height} d={comp.depth} color={color} scale={labelScale} />
      </group>
    );
  }

  // solid
  const halfExtents: [number, number, number] = half;
  const solidOpacity = transparentMode ? 0.3 : 0.7;
  return (
    <group position={pos}>
      <mesh>
        <boxGeometry args={dim} />
        <meshPhysicalMaterial
          color={color}
          transparent
          opacity={solidOpacity}
          metalness={0.1}
          roughness={0.6}
        />
      </mesh>
      <Edges color={color} lineWidth={1} />
      <TextSprite
        position={[0, halfExtents[1] + 0.4 * labelScale, 0]}
        fontSize={0.28 * labelScale}
        color={color}
        text={comp.name}
      />
    </group>
  );
}

/** 外壳（不爆炸，半透明实体 + 边线，始终位于内容包围盒中心） */
function EnclosureBox({
  size,
  dark,
  transparentMode,
}: {
  size: { width: number; height: number; depth: number };
  dark: boolean;
  transparentMode: boolean;
}) {
  const pos: [number, number, number] = [size.width / 2, size.height / 2, size.depth / 2];
  return (
    <group position={pos}>
      <mesh>
        <boxGeometry args={[size.width, size.height, size.depth]} />
        <meshPhysicalMaterial
          color={dark ? '#166534' : '#bfdbfe'}
          transparent
          opacity={transparentMode ? 0.1 : 0.18}
          depthWrite={false}
          roughness={0.4}
          metalness={0}
          side={THREE.DoubleSide}
        />
      </mesh>
      <Edges color={dark ? '#22c55e' : '#3b82f6'} lineWidth={1.2} />
    </group>
  );
}

/** 网格：位置/大小跟随内容包围盒 */
function ViewGrid({ dark, boxes }: { dark: boolean; boxes: Box3D[] }) {
  const b = useMemo(() => computeContentBounds(boxes, 1, [0, 0, 0]), [boxes]);
  const maxDim = Math.max(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2], 1);
  const size = maxDim * 2.4;
  const colorCenter = dark ? '#334155' : '#cbd5e1';
  const colorGrid = dark ? '#1e293b' : '#e2e8f0';
  return (
    <gridHelper
      args={[size, 20, colorCenter, colorGrid]}
      position={[(b.min[0] + b.max[0]) / 2, b.min[1] - 0.25, (b.min[2] + b.max[2]) / 2]}
    />
  );
}

// ============================================================
// Styles for the overlay controls
// ============================================================

const controlPanelStyle = (dark: boolean): CSSProperties => ({
  position: 'absolute',
  bottom: 16,
  left: '50%',
  transform: 'translateX(-50%)',
  background: dark ? 'rgba(15, 23, 42, 0.88)' : 'rgba(255, 255, 255, 0.88)',
  backdropFilter: 'blur(8px)',
  WebkitBackdropFilter: 'blur(8px)',
  borderRadius: 10,
  border: `1px solid ${dark ? 'rgba(71,85,105,0.5)' : 'rgba(203,213,225,0.7)'}`,
  padding: '10px 18px',
  display: 'flex',
  alignItems: 'center',
  gap: 18,
  zIndex: 10,
  boxShadow: '0 4px 24px rgba(0,0,0,0.18)',
  userSelect: 'none',
});

const labelStyle = (dark: boolean): CSSProperties => ({
  display: 'flex',
  alignItems: 'center',
  gap: 8,
  color: dark ? '#e2e8f0' : '#1e293b',
  fontSize: 13,
  fontWeight: 500,
  fontFamily: 'system-ui, sans-serif',
  whiteSpace: 'nowrap',
});

const sliderStyle: CSSProperties = {
  width: 120,
  height: 4,
  accentColor: '#3b82f6',
  cursor: 'pointer',
};

const toggleBtnStyle = (
  active: boolean,
  dark: boolean,
): CSSProperties => ({
  padding: '5px 14px',
  borderRadius: 6,
  border: `1px solid ${dark ? 'rgba(71,85,105,0.6)' : 'rgba(148,163,184,0.6)'}`,
  background: active
    ? '#3b82f6'
    : dark
      ? 'rgba(51,65,85,0.7)'
      : 'rgba(241,245,249,0.8)',
  color: active ? '#fff' : dark ? '#e2e8f0' : '#334155',
  cursor: 'pointer',
  fontSize: 12,
  fontWeight: 600,
  fontFamily: 'system-ui, sans-serif',
  letterSpacing: '0.02em',
  transition: 'all 0.15s ease',
});

const valueDisplayStyle = (dark: boolean): CSSProperties => ({
  minWidth: 36,
  textAlign: 'right' as const,
  color: dark ? '#93C5FD' : '#2563eb',
  fontSize: 13,
  fontWeight: 600,
  fontFamily: 'monospace',
});

// ============================================================
// Main component
// ============================================================

export default function MechView3DExplode({
  components,
  enclosure = null,
  dark = false,
  showGrid = true,
  className = '',
  style,
  variant = 'blueprint',
  explodeFactor: initialExplode = 0.25,
  transparentMode: initialTransparent = false,
}: MechView3DExplodeProps) {
  const [explodeFactor, setExplodeFactor] = useState(initialExplode);
  const [transparentMode, setTransparentMode] = useState(initialTransparent);

  const hasEnclosure = enclosure !== null;

  // 全部盒子（组件 + 外壳），角点语义 → 中心
  const boxes = useMemo<Box3D[]>(() => {
    const list: Box3D[] = components.map((c) => ({
      center: [c.position.x + c.width / 2, c.position.y + c.height / 2, c.position.z + c.depth / 2],
      half: [c.width / 2, c.height / 2, c.depth / 2],
    }));
    if (enclosure) {
      list.push({
        center: [enclosure.width / 2, enclosure.height / 2, enclosure.depth / 2],
        half: [enclosure.width / 2, enclosure.height / 2, enclosure.depth / 2],
      });
    }
    return list;
  }, [components, enclosure]);

  // 内容包围盒中心（爆炸基准）
  const pivot = useMemo<[number, number, number]>(() => {
    const b = computeContentBounds(boxes, 1, [0, 0, 0]);
    return [(b.min[0] + b.max[0]) / 2, (b.min[1] + b.max[1]) / 2, (b.min[2] + b.max[2]) / 2];
  }, [boxes]);

  // 标签字号随内容尺度缩放
  const maxDim = useMemo(() => {
    const b = computeContentBounds(boxes, 1, [0, 0, 0]);
    return Math.max(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2], 1);
  }, [boxes]);
  const labelScale = Math.min(1.6, Math.max(0.9, maxDim / 22));

  return (
    <CanvasErrorBoundary>
      <div
        className={className}
        style={{
          position: 'relative',
          width: '100%',
          height: '100%',
          overflow: 'hidden',
          ...style,
        }}
      >
        {/* ---------- Canvas ---------- */}
        <Canvas
          camera={{ position: [8, 6, 8], fov: 45 }}
          dpr={[1, 2]}
        >
          <Suspense fallback={null}>
            <ambientLight intensity={0.5} />
            <directionalLight position={[10, 10, 5]} intensity={0.8} />
            <directionalLight position={[-10, -5, -5]} intensity={0.3} />
            <color attach="background" args={[dark ? '#111827' : '#f1f5f9']} />

            {showGrid && <ViewGrid dark={dark} boxes={boxes} />}

            {components.map((comp, idx) => (
              <ExplodableCompBox
                key={comp.id}
                comp={comp}
                idx={idx}
                variant={variant}
                explodeFactor={explodeFactor}
                transparentMode={transparentMode}
                pivot={pivot}
                labelScale={labelScale}
              />
            ))}

            {hasEnclosure && <EnclosureBox size={enclosure!} dark={dark} transparentMode={transparentMode} />}

            <FitCamera boxes={boxes} explodeFactor={explodeFactor} />
          </Suspense>
        </Canvas>

        {/* ---------- Overlay Controls ---------- */}
        <div style={controlPanelStyle(dark)}>
          {/* Explode slider */}
          <label style={labelStyle(dark)}>
            <svg width="16" height="16" viewBox="0 0 16 16" fill="none" style={{ opacity: 0.7 }}>
              <path
                d="M8 2 L14 8 L8 14 L2 8 Z"
                stroke={dark ? '#93C5FD' : '#3b82f6'}
                strokeWidth="1.5"
                fill="none"
              />
              <circle cx="8" cy="8" r="2" fill={dark ? '#93C5FD' : '#3b82f6'} />
            </svg>
            爆开
            <input
              type="range"
              min={0}
              max={1}
              step={0.01}
              value={explodeFactor}
              onChange={(e) => setExplodeFactor(parseFloat(e.target.value))}
              style={sliderStyle}
            />
            <span style={valueDisplayStyle(dark)}>
              {explodeFactor.toFixed(2)}
            </span>
          </label>

          {/* Transparent toggle */}
          <button
            type="button"
            onClick={() => setTransparentMode((prev) => !prev)}
            style={toggleBtnStyle(transparentMode, dark)}
          >
            {transparentMode ? '🔍 透明' : '■ 实心'}
          </button>
        </div>
      </div>
    </CanvasErrorBoundary>
  );
}
