import React, { useState, type CSSProperties } from 'react';
import { Canvas } from '@react-three/fiber';
import { OrbitControls, Text, Edges } from '@react-three/drei';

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
// Sub-components
// ============================================================

/** 尺寸标注（同 MechView3D） */
function DimLabel({ w, h, d, color }: { w: number; h: number; d: number; color: string }) {
  const fontSize = 0.22;
  const offset = 0.35;
  return (
    <group>
      <Text
        position={[0, -h / 2 - offset, d / 2 + offset]}
        fontSize={fontSize}
        color={color}
        anchorX="center"
        anchorY="middle"
      >
        {`W: ${w.toFixed(1)}`}
      </Text>
      <Text
        position={[-w / 2 - offset, 0, d / 2 + offset]}
        fontSize={fontSize}
        color={color}
        anchorX="center"
        anchorY="middle"
      >
        {`H: ${h.toFixed(1)}`}
      </Text>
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

/** 支持爆炸位移 + 透明度覆写的组件盒子 */
function ExplodableCompBox({
  comp,
  idx,
  variant,
  explodeFactor,
  transparentMode,
}: {
  comp: MechViewComponent;
  idx: number;
  variant: 'wireframe' | 'solid' | 'blueprint';
  explodeFactor: number;
  transparentMode: boolean;
}) {
  const color = getCompColor(idx, comp.color);
  const dim: [number, number, number] = [comp.width, comp.height, comp.depth];

  // 爆炸位移: 原始位置 × (1 + explodeFactor × 1.5)
  const scale = 1 + explodeFactor * 1.5;
  const pos: [number, number, number] = [
    comp.position.x * scale,
    comp.position.y * scale,
    comp.position.z * scale,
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
      <group position={pos}>
        <mesh>
          <boxGeometry args={dim} />
          <meshStandardMaterial
            transparent
            opacity={transparentMode ? 0.3 : 0}
          />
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
  const halfExtents: [number, number, number] = [comp.width / 2, comp.height / 2, comp.depth / 2];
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

/** 外壳（不爆炸，始终位于中心） */
function EnclosureBox({
  size,
  dark,
}: {
  size: { width: number; height: number; depth: number };
  dark: boolean;
}) {
  return (
    <mesh>
      <boxGeometry args={[size.width, size.height, size.depth]} />
      <meshBasicMaterial transparent opacity={0} />
      <Edges color={dark ? '#22c55e' : '#3b82f6'} lineWidth={1} />
    </mesh>
  );
}

/** 网格 */
function ViewGrid({ dark }: { dark: boolean }) {
  const colorCenter = dark ? '#334155' : '#cbd5e1';
  const colorGrid = dark ? '#1e293b' : '#e2e8f0';
  return <gridHelper args={[20, 20, colorCenter, colorGrid]} position={[0, -2, 0]} />;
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
  explodeFactor: initialExplode = 0,
  transparentMode: initialTransparent = false,
}: MechView3DExplodeProps) {
  const [explodeFactor, setExplodeFactor] = useState(initialExplode);
  const [transparentMode, setTransparentMode] = useState(initialTransparent);

  const hasEnclosure = enclosure !== null;

  return (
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
        <ambientLight intensity={0.5} />
        <directionalLight position={[10, 10, 5]} intensity={0.8} />
        <directionalLight position={[-10, -5, -5]} intensity={0.3} />
        <color attach="background" args={[dark ? '#111827' : '#f1f5f9']} />

        {showGrid && <ViewGrid dark={dark} />}

        {components.map((comp, idx) => (
          <ExplodableCompBox
            key={comp.id}
            comp={comp}
            idx={idx}
            variant={variant}
            explodeFactor={explodeFactor}
            transparentMode={transparentMode}
          />
        ))}

        {hasEnclosure && <EnclosureBox size={enclosure!} dark={dark} />}

        <OrbitControls
          enableDamping
          dampingFactor={0.1}
          minDistance={3}
          maxDistance={30}
        />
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
  );
}
