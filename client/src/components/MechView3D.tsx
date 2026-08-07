import React, { Suspense, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode, Component } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { OrbitControls, Edges } from '@react-three/drei';
import * as THREE from 'three';
import { proxyImage } from '../utils/imageProxy';

// ----- 布局语义 -----
// position 语义：组件的“放置坐标”（最小角点），盒子中心 = position + (w/2, h/2, d/2)。
interface Box3D {
  center: [number, number, number];
  half: [number, number, number];
}

function computeContentBounds(boxes: Box3D[]): { min: [number, number, number]; max: [number, number, number] } {
  if (boxes.length === 0) return { min: [0, 0, 0], max: [0, 0, 0] };
  let minX = Infinity, minY = Infinity, minZ = Infinity;
  let maxX = -Infinity, maxY = -Infinity, maxZ = -Infinity;
  for (const b of boxes) {
    minX = Math.min(minX, b.center[0] - b.half[0]);
    minY = Math.min(minY, b.center[1] - b.half[1]);
    minZ = Math.min(minZ, b.center[2] - b.half[2]);
    maxX = Math.max(maxX, b.center[0] + b.half[0]);
    maxY = Math.max(maxY, b.center[1] + b.half[1]);
    maxZ = Math.max(maxZ, b.center[2] + b.half[2]);
  }
  return { min: [minX, minY, minZ], max: [maxX, maxY, maxZ] };
}

// ----- types -----
export interface MechViewComponent {
  id: string;
  name: string;
  width: number;
  height: number;
  depth: number;
  position: { x: number; y: number; z: number };
  color?: string;
  imageUrl?: string;
}

interface MechViewEnclosure {
  width: number;
  height: number;
  depth: number;
}

export interface MechView3DProps {
  components: MechViewComponent[];
  enclosure?: MechViewEnclosure | null;
  /** dark background (hardwareforge) vs light (industrial) */
  dark?: boolean;
  showGrid?: boolean;
  className?: string;
  style?: CSSProperties;
  /** 渲染风格 */
  variant?: 'wireframe' | 'solid' | 'blueprint';
}

// ----- colors -----
const COMP_COLORS = [
  '#60A5FA', '#F59E0B', '#A78BFA', '#34D399', '#F472B6',
  '#FB923C', '#4ADE80', '#38BDF8', '#C084FC', '#FB7185',
];

function getCompColor(idx: number, explicit?: string): string {
  if (explicit) return explicit;
  return COMP_COLORS[idx % COMP_COLORS.length];
}

// ============================================================
// Sub-components
// ============================================================

// ============================================================
// TextSprite — canvas 同步生成文字纹理的精灵标签。
// 替代 drei <Text>：后者依赖 troika 异步加载字体并触发 Suspense 挂起，
// 字体请求失败/超时会导致整个 3D 场景永久空白。sprite 方案
// 零网络依赖、零挂起，任何环境都能渲染出来。
// （与 MechView3DExplode.poc 保持同一套实现）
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

/** 尺寸标注（支持随内容尺度缩放） */
function DimLabel({ w, h, d, color, scale = 1 }: { w: number; h: number; d: number; color: string; scale?: number }) {
  const fontSize = 0.22 * scale;
  const offset = 0.35 * scale;
  return (
    <group>
      {/* 宽度标注 (沿 X 轴) */}
      <TextSprite
        position={[0, -h / 2 - offset, d / 2 + offset]}
        fontSize={fontSize}
        color={color}
        text={`W: ${w.toFixed(1)}`}
      />
      {/* 高度标注 (沿 Y 轴) */}
      <TextSprite
        position={[-w / 2 - offset, 0, d / 2 + offset]}
        fontSize={fontSize}
        color={color}
        text={`H: ${h.toFixed(1)}`}
      />
      {/* 深度标注 (沿 Z 轴) */}
      <TextSprite
        position={[w / 2 + offset, -h / 2 - offset, 0]}
        fontSize={fontSize}
        color={color}
        text={`D: ${d.toFixed(1)}`}
      />
    </group>
  );
}

/** 单个组件盒子 */
function CompBox({
  comp, idx, variant, labelScale = 1,
}: {
  comp: MechViewComponent;
  idx: number;
  variant: 'wireframe' | 'solid' | 'blueprint';
  labelScale?: number;
}) {
  const color = getCompColor(idx, comp.color);
  const dim: [number, number, number] = [comp.width, comp.height, comp.depth];
  // 角点语义 → 中心（position 是最小角点）
  const center: [number, number, number] = [
    comp.position.x + comp.width / 2,
    comp.position.y + comp.height / 2,
    comp.position.z + comp.depth / 2,
  ];

  if (variant === 'blueprint') {
    return (
      <group position={center}>
        {/* 透明填充 + 干净边线 —— 不用 wireframe 避免三角剖分 */}
        <mesh>
          <boxGeometry args={dim} />
          <meshBasicMaterial transparent opacity={0} />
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
      <group position={center}>
        {/* 透明 mesh + Edges 干净线框，不用 wireframe 避免三角剖分 */}
        <mesh>
          <boxGeometry args={dim} />
          <meshStandardMaterial transparent opacity={0} />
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
  if (comp.imageUrl) {
    return <TextureSolidBox comp={comp} dim={dim} color={color} labelScale={labelScale} />;
  }
  return <SolidBox comp={comp} dim={dim} color={color} labelScale={labelScale} />;
}

/** 纯色 solid 盒子 */
function SolidBox({ comp, dim, color, labelScale = 1 }: { comp: MechViewComponent; dim: [number, number, number]; color: string; labelScale?: number }) {
  const halfExtents: [number, number, number] = [dim[0] / 2, dim[1] / 2, dim[2] / 2];
  const center: [number, number, number] = [
    comp.position.x + halfExtents[0],
    comp.position.y + halfExtents[1],
    comp.position.z + halfExtents[2],
  ];
  return (
    <group position={center}>
      <mesh>
        <boxGeometry args={dim} />
        <meshPhysicalMaterial
          color={color}
          transparent
          opacity={0.7}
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

/** 非挂起式纹理加载：加载中/失败/超时返回 null，调用方降级为纯色渲染。
 * 避免 useTexture 的 Suspense 挂起导致整个 3D 画布空白。 */
function useSafeTexture(url: string | undefined): THREE.Texture | null {
  const [texture, setTexture] = useState<THREE.Texture | null>(null);
  useEffect(() => {
    if (!url) return;
    let alive = true;
    let loaded: THREE.Texture | null = null;
    const loader = new THREE.TextureLoader();
    loader.load(
      url,
      (t) => { if (alive) { loaded = t; setTexture(t); } },
      undefined,
      () => { if (alive) { loaded?.dispose(); loaded = null; setTexture(null); } },
    );
    // 6s 超时兜底：避免慢图/坏图让画布一直空转
    const timer = setTimeout(() => { if (alive) { loaded?.dispose(); loaded = null; setTexture(null); } }, 6000);
    return () => { alive = false; clearTimeout(timer); };
  }, [url]);
  return texture;
}

/** 带纹理贴图的 solid 盒子（图片加载失败/慢时自动降级为纯色盒子） */
function TextureSolidBox({ comp, dim, color, labelScale = 1 }: { comp: MechViewComponent; dim: [number, number, number]; color: string; labelScale?: number }) {
  const texture = useSafeTexture(comp.imageUrl ? proxyImage(comp.imageUrl) : undefined);
  const halfExtents: [number, number, number] = [dim[0] / 2, dim[1] / 2, dim[2] / 2];
  const center: [number, number, number] = [
    comp.position.x + halfExtents[0],
    comp.position.y + halfExtents[1],
    comp.position.z + halfExtents[2],
  ];
  return (
    <group position={center}>
      <mesh>
        <boxGeometry args={dim} />
        {texture ? (
          <meshPhysicalMaterial
            map={texture}
            color={color}
            transparent
            opacity={0.85}
            metalness={0.05}
            roughness={0.8}
          />
        ) : (
          <meshPhysicalMaterial
            color={color}
            transparent
            opacity={0.7}
            metalness={0.1}
            roughness={0.6}
          />
        )}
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

/** 外壳（位置 = 盒子中心，角点语义修正） */
function EnclosureBox({ size, dark }: { size: MechViewEnclosure; dark: boolean }) {
  return (
    <mesh position={[size.width / 2, size.height / 2, size.depth / 2]}>
      <boxGeometry args={[size.width, size.height, size.depth]} />
      <meshBasicMaterial transparent opacity={0} />
      <Edges color={dark ? '#22c55e' : '#3b82f6'} lineWidth={1} />
    </mesh>
  );
}

/** 网格（大小/位置跟随内容包围盒） */
function ViewGrid({ dark, boxes }: { dark: boolean; boxes: Box3D[] }) {
  const b = useMemo(() => computeContentBounds(boxes), [boxes]);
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

/** 自动取景相机：数据变化时一次性取景到内容包围盒，之后不干扰用户旋转 */
function AutoFit({ boxes }: { boxes: Box3D[] }) {
  const camera = useThree((s) => s.camera) as THREE.PerspectiveCamera;
  const controlsRef = useRef<any>(null);
  const lastKey = useRef<string>('');
  useFrame(() => {
    const key = boxes.map((b) => `${b.center.join(',')}|${b.half.join(',')}`).join(';');
    if (key === lastKey.current) return;
    lastKey.current = key;
    const b = computeContentBounds(boxes);
    const cx = (b.min[0] + b.max[0]) / 2;
    const cy = (b.min[1] + b.max[1]) / 2;
    const cz = (b.min[2] + b.max[2]) / 2;
    const maxDim = Math.max(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2], 0.001);
    const dist = maxDim * 2.0;
    const dir = new THREE.Vector3(1, 0.72, 1).normalize();
    camera.position.set(cx + dir.x * dist, cy + dir.y * dist, cz + dir.z * dist);
    controlsRef.current?.target.set(cx, cy, cz);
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
// Suspense fallback（保留兜底，TextSprite 方案下通常不会出现）
// ============================================================
function LoadingIndicator() {
  return (
    <group position={[0, 0, 0]}>
      <TextSprite position={[0, 0, 0]} fontSize={0.4} color="#64748b" text="Loading…" />
    </group>
  );
}

// ============================================================
// ErrorBoundary (catches Canvas / WebGL crashes)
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
// Main component
// ============================================================
export default function MechView3D({
  components,
  enclosure = null,
  dark = false,
  showGrid = true,
  className = '',
  style,
  variant = 'blueprint',
}: MechView3DProps) {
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

  // 标签字号随内容尺度缩放
  const labelScale = useMemo(() => {
    const b = computeContentBounds(boxes);
    const maxDim = Math.max(b.max[0] - b.min[0], b.max[1] - b.min[1], b.max[2] - b.min[2], 1);
    return Math.min(1.6, Math.max(0.9, maxDim / 22));
  }, [boxes]);

  return (
    <CanvasErrorBoundary>
      <div className={className} style={{ position: 'relative', width: '100%', height: '100%', ...style }}>
        <Canvas
          camera={{ position: [8, 6, 8], fov: 45 }}
          dpr={[1, 2]}
        >
          <Suspense fallback={<LoadingIndicator />}>
            <ambientLight intensity={0.5} />
            <directionalLight position={[10, 10, 5]} intensity={0.8} />
            <directionalLight position={[-10, -5, -5]} intensity={0.3} />
            <color attach="background" args={[dark ? '#111827' : '#f1f5f9']} />

            {showGrid && <ViewGrid dark={dark} boxes={boxes} />}

            {components.map((comp, idx) => (
              <CompBox key={comp.id} comp={comp} idx={idx} variant={variant} labelScale={labelScale} />
            ))}

            {hasEnclosure && <EnclosureBox size={enclosure!} dark={dark} />}

            <AutoFit boxes={boxes} />
          </Suspense>
        </Canvas>
      </div>
    </CanvasErrorBoundary>
  );
}
