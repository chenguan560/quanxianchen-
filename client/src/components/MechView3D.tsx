import React, { Suspense, type CSSProperties, type ReactNode, Component } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Text, Edges, useTexture } from '@react-three/drei';
import { proxyImage } from '../utils/imageProxy';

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

/** 尺寸标注 */
function DimLabel({ w, h, d, color }: { w: number; h: number; d: number; color: string }) {
  const fontSize = 0.22;
  const offset = 0.35;
  return (
    <group>
      {/* 宽度标注 (沿 X 轴) */}
      <Text
        position={[0, -h / 2 - offset, d / 2 + offset]}
        fontSize={fontSize}
        color={color}
        anchorX="center"
        anchorY="middle"
      >
        {`W: ${w.toFixed(1)}`}
      </Text>
      {/* 高度标注 (沿 Y 轴) */}
      <Text
        position={[-w / 2 - offset, 0, d / 2 + offset]}
        fontSize={fontSize}
        color={color}
        anchorX="center"
        anchorY="middle"
      >
        {`H: ${h.toFixed(1)}`}
      </Text>
      {/* 深度标注 (沿 Z 轴) */}
      <Text
        position={[w / 2 + offset, -h / 2 - offset, 0]}
        fontSize={fontSize}
        color={color}
        anchorX="center"
        anchorY="middle"
      >
        {`D: ${d.toFixed(1)}`}
      </Text>
    </group>
  );
}

/** 单个组件盒子 */
function CompBox({
  comp, idx, variant,
}: {
  comp: MechViewComponent;
  idx: number;
  variant: 'wireframe' | 'solid' | 'blueprint';
}) {
  const color = getCompColor(idx, comp.color);
  const dim: [number, number, number] = [comp.width, comp.height, comp.depth];

  if (variant === 'blueprint') {
    return (
      <group position={[comp.position.x, comp.position.y, comp.position.z]}>
        {/* 透明填充 + 干净边线 —— 不用 wireframe 避免三角剖分 */}
        <mesh>
          <boxGeometry args={dim} />
          <meshBasicMaterial transparent opacity={0} />
        </mesh>
        <Edges color="#60A5FA" lineWidth={2} />
        <Text
          position={[0, comp.height / 2 + 0.5, 0]}
          fontSize={0.3}
          color="#93C5FD"
          anchorX="center"
          anchorY="middle"
        >
          {comp.name}
        </Text>
        <DimLabel w={comp.width} h={comp.height} d={comp.depth} color="#60A5FA" />
      </group>
    );
  }

  if (variant === 'wireframe') {
    return (
      <group position={[comp.position.x, comp.position.y, comp.position.z]}>
        {/* 透明 mesh + Edges 干净线框，不用 wireframe 避免三角剖分 */}
        <mesh>
          <boxGeometry args={dim} />
          <meshStandardMaterial transparent opacity={0} />
        </mesh>
        <Edges color={color} lineWidth={1.5} />
        <Text
          position={[0, comp.height / 2 + 0.5, 0]}
          fontSize={0.3}
          color="#94a3b8"
          anchorX="center"
          anchorY="middle"
        >
          {comp.name}
        </Text>
        <DimLabel w={comp.width} h={comp.height} d={comp.depth} color={color} />
      </group>
    );
  }

  // solid
  if (comp.imageUrl) {
    return <TextureSolidBox comp={comp} dim={dim} color={color} />;
  }
  return <SolidBox comp={comp} dim={dim} color={color} />;
}

/** 纯色 solid 盒子 */
function SolidBox({ comp, dim, color }: { comp: MechViewComponent; dim: [number, number, number]; color: string }) {
  const halfExtents: [number, number, number] = [dim[0] / 2, dim[1] / 2, dim[2] / 2];
  return (
    <group position={[comp.position.x, comp.position.y, comp.position.z]}>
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
      <Text
        position={[0, halfExtents[1] + 0.4, 0]}
        fontSize={0.28}
        color={color}
        anchorX="center"
        anchorY="middle"
      >
        {comp.name}
      </Text>
    </group>
  );
}

/** 带纹理贴图的 solid 盒子 */
function TextureSolidBox({ comp, dim, color }: { comp: MechViewComponent; dim: [number, number, number]; color: string }) {
  const texture = useTexture(proxyImage(comp.imageUrl!));
  const halfExtents: [number, number, number] = [dim[0] / 2, dim[1] / 2, dim[2] / 2];
  return (
    <group position={[comp.position.x, comp.position.y, comp.position.z]}>
      <mesh>
        <boxGeometry args={dim} />
        <meshPhysicalMaterial
          map={texture}
          color={color}
          transparent
          opacity={0.85}
          metalness={0.05}
          roughness={0.8}
        />
      </mesh>
      <Edges color={color} lineWidth={1} />
      <Text
        position={[0, halfExtents[1] + 0.4, 0]}
        fontSize={0.28}
        color={color}
        anchorX="center"
        anchorY="middle"
      >
        {comp.name}
      </Text>
    </group>
  );
}

/** 外壳 */
function EnclosureBox({ size, dark }: { size: MechViewEnclosure; dark: boolean }) {
  return (
    <mesh>
      <boxGeometry args={[size.width, size.height, size.depth]} />
      <meshBasicMaterial transparent opacity={0} />
      <Edges color={dark ? '#22c55e' : '#3b82f6'} lineWidth={1} />
    </mesh>
  );
}

/** 网格（根据不同主题） */
function ViewGrid({ dark }: { dark: boolean }) {
  const colorCenter = dark ? '#334155' : '#cbd5e1';
  const colorGrid = dark ? '#1e293b' : '#e2e8f0';
  return <gridHelper args={[20, 20, colorCenter, colorGrid]} position={[0, -2, 0]} />;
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

  return (
    <CanvasErrorBoundary>
      <div className={className} style={{ position: 'relative', width: '100%', height: '100%', ...style }}>
        <Canvas
          camera={{ position: [8, 6, 8], fov: 45 }}
          dpr={[1, 2]}
        >
          <Suspense fallback={null}>
            <ambientLight intensity={0.5} />
            <directionalLight position={[10, 10, 5]} intensity={0.8} />
            <directionalLight position={[-10, -5, -5]} intensity={0.3} />
            <color attach="background" args={[dark ? '#111827' : '#f1f5f9']} />

            {showGrid && <ViewGrid dark={dark} />}

            {components.map((comp, idx) => (
              <CompBox key={comp.id} comp={comp} idx={idx} variant={variant} />
            ))}

            {hasEnclosure && <EnclosureBox size={enclosure!} dark={dark} />}

            <OrbitControls
              enableDamping
              dampingFactor={0.1}
              minDistance={3}
              maxDistance={30}
            />
          </Suspense>
        </Canvas>
      </div>
    </CanvasErrorBoundary>
  );
}
