import { useMemo, useRef, useCallback, useState, useEffect } from 'react';
import type { CSSProperties } from 'react';

// ===== Types =====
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

export type ViewMode = 'isometric' | 'top' | 'front' | 'side';
export type BlueprintTheme = 'blueprint' | 'modern' | 'minimal';

interface BlueprintGeneratorProps {
  components: MechComponent[];
  enclosure?: Enclosure | null;
  viewMode?: ViewMode;
  theme?: BlueprintTheme;
  className?: string;
  style?: CSSProperties;
  onViewModeChange?: (mode: ViewMode) => void;
}

// ===== Constants =====
const COMP_COLORS = [
  '#60A5FA', '#F59E0B', '#A78BFA', '#34D399', '#F472B6',
  '#FB923C', '#4ADE80', '#38BDF8', '#C084FC', '#FB7185',
];

function getCompColor(idx: number, explicit?: string): string {
  if (explicit) return explicit;
  return COMP_COLORS[idx % COMP_COLORS.length];
}

// ===== Isometric Projection =====
// Standard isometric: axes at 30° from horizontal
const ISO = Math.PI / 6;
const CX = Math.cos(ISO); // ≈ 0.866
const SX = Math.sin(ISO); // ≈ 0.5

function isoProject(
  x: number, y: number, z: number,
  centerX: number, centerY: number, scale: number
): [number, number] {
  return [
    centerX + (x * CX - z * CX) * scale,
    centerY + (x * SX + z * SX - y) * scale,
  ];
}

// ===== Face helpers =====
interface Face {
  points: [number,number][];
  fill: string;
  stroke: string;
  label?: string;
}

function buildBoxFaces(
  px: number, py: number, pz: number,
  w: number, h: number, d: number,
  color: string, 
  cx: number, cy: number, sc: number
): Face[] {
  const p = (x: number, y: number, z: number) => isoProject(x, y, z, cx, cy, sc);

  // The 3 visible faces in isometric:
  // Top (z-normal, top surface): points in order (counter-clockwise from top-left)
  const top = [
    p(px, py + h, pz),
    p(px + w, py + h, pz),
    p(px + w, py + h, pz + d),
    p(px, py + h, pz + d),
  ];
  // Left (x-normal, left surface)
  const left = [
    p(px, py, pz),
    p(px, py + h, pz),
    p(px, py + h, pz + d),
    p(px, py, pz + d),
  ];
  // Right (z-normal, right surface)
  const right = [
    p(px + w, py, pz),
    p(px + w, py + h, pz),
    p(px + w, py + h, pz + d),
    p(px + w, py, pz + d),
  ];

  return [
    { points: top, fill: lighten(color, 40), stroke: color },
    { points: left, fill: lighten(color, 20), stroke: color },
    { points: right, fill: color, stroke: color },
  ];
}

function lighten(hex: string, amount: number): string {
  const num = parseInt(hex.replace('#', ''), 16);
  const r = Math.min(255, ((num >> 16) & 0xFF) + amount);
  const g = Math.min(255, ((num >> 8) & 0xFF) + amount);
  const b = Math.min(255, (num & 0xFF) + amount);
  return `rgb(${r},${g},${b})`;
}

function pointsToSVG(pts: [number,number][]): string {
  return pts.map(p => `${p[0].toFixed(1)},${p[1].toFixed(1)}`).join(' ');
}

// ===== Orthographic projections =====
function orthoProject(
  mode: 'top' | 'front' | 'side',
  x: number, y: number, z: number
): [number, number] {
  switch (mode) {
    case 'top': return [x, -z];   // top: x-z plane
    case 'front': return [x, -y]; // front: x-y plane
    case 'side': return [z, -y];  // side: z-y plane
  }
}

// ===== Main Component =====
export default function BlueprintGenerator({
  components,
  enclosure,
  viewMode = 'isometric',
  theme = 'blueprint',
  className = '',
  style,
  onViewModeChange,
}: BlueprintGeneratorProps) {
  const svgRef = useRef<SVGSVGElement>(null);
  const [exportMenuOpen, setExportMenuOpen] = useState(false);
  const [currentView, setCurrentView] = useState<ViewMode>(viewMode);

  // 父组件（InfoTab 工具栏）通过 viewMode prop 切换视图时，同步内部状态
  useEffect(() => {
    setCurrentView(viewMode);
  }, [viewMode]);

  // Compute layout bounds
  const layout = useMemo(() => {
    const padding = 3;
    let minX = Infinity, maxX = -Infinity;
    let minY = Infinity, maxY = -Infinity;
    let minZ = Infinity, maxZ = -Infinity;

    const allComps = enclosure
      ? [...components, {
          id: '__enc__',
          name: 'enclosure',
          width: enclosure.width,
          height: enclosure.height,
          depth: enclosure.depth,
          position: { x: 0, y: 0, z: 0 },
        }]
      : components;

    allComps.forEach(c => {
      const hw = c.width / 2, hh = c.height / 2, hd = c.depth / 2;
      minX = Math.min(minX, c.position.x - hw);
      maxX = Math.max(maxX, c.position.x + hw);
      minY = Math.min(minY, c.position.y - hh);
      maxY = Math.max(maxY, c.position.y + hh);
      minZ = Math.min(minZ, c.position.z - hd);
      maxZ = Math.max(maxZ, c.position.z + hd);
    });

    // For isometric, need to account for projected bounds
    const rangeX = maxX - minX || 1;
    const rangeY = maxY - minY || 1;
    const rangeZ = maxZ - minZ || 1;

    // In isometric, the projected width spans x and z
    const projW = rangeX + rangeZ;
    const projH = rangeY + (rangeX + rangeZ) * 0.5;

    const svgW = 800;
    const svgH = 500;
    const scale = Math.min(svgW / projW, svgH / projH) * 0.75;
    const centerX = svgW / 2;
    const centerY = svgH / 2 + rangeY * scale * 0.3;

    return { scale, centerX, centerY, minX, maxX, minY, maxY, minZ, maxZ, svgW, svgH };
  }, [components, enclosure]);

  // Build faces for isometric view
  const faces = useMemo(() => {
    if (currentView !== 'isometric') return [];
    const { scale, centerX, centerY } = layout;
    const result: { faces: Face[]; compIdx: number }[] = [];

    components.forEach((comp, idx) => {
      const color = getCompColor(idx, comp.color);
      const compFaces = buildBoxFaces(
        comp.position.x - comp.width / 2,
        comp.position.y - comp.height / 2,
        comp.position.z - comp.depth / 2,
        comp.width, comp.height, comp.depth,
        color, centerX, centerY, scale,
      );
      result.push({ faces: compFaces, compIdx: idx });
    });

    // Enclosure faces (wireframe only)
    if (enclosure) {
      const encFaces = buildBoxFaces(
        -enclosure.width / 2, -enclosure.height / 2, -enclosure.depth / 2,
        enclosure.width, enclosure.height, enclosure.depth,
        '#22c55e', centerX, centerY, scale,
      );
      // Make enclosure faces transparent
      encFaces.forEach(f => {
        f.fill = 'transparent';
        f.stroke = '#22c55e';
      });
      result.push({ faces: encFaces, compIdx: -1 });
    }

    return result;
  }, [components, enclosure, layout, currentView]);

  // Build orthographic view items
  const orthoItems = useMemo(() => {
    if (currentView === 'isometric') return null;
    const { scale: _, ...bounds } = layout;
    const w = 700, h = 420;
    const pad = 40;
    const drawW = w - pad * 2;
    const drawH = h - pad * 2;

    // Compute 2D bounds in this projection
    const projected: { x: number; y: number; w: number; h: number; name: string; color: string }[] = [];

    components.forEach((comp, idx) => {
      const color = getCompColor(idx, comp.color);
      const [p1x, p1y] = orthoProject(currentView, 
        comp.position.x - comp.width / 2,
        comp.position.y - comp.height / 2,
        comp.position.z - comp.depth / 2);
      const [p2x, p2y] = orthoProject(currentView,
        comp.position.x + comp.width / 2,
        comp.position.y + comp.height / 2,
        comp.position.z + comp.depth / 2);
      
      const ox = Math.min(p1x, p2x);
      const oy = Math.min(p1y, p2y);
      const ow = Math.abs(p2x - p1x) || 0.1;
      const oh = Math.abs(p2y - p1y) || 0.1;
      projected.push({ x: ox, y: oy, w: ow, h: oh, name: comp.name, color });
    });

    // Enclosure
    if (enclosure) {
      let encProj: { x: number; y: number; w: number; h: number };
      if (currentView === 'top') {
        encProj = { x: -enclosure.width/2, y: -enclosure.depth/2, w: enclosure.width, h: enclosure.depth };
      } else if (currentView === 'front') {
        encProj = { x: -enclosure.width/2, y: -enclosure.height/2, w: enclosure.width, h: enclosure.height };
      } else {
        encProj = { x: -enclosure.depth/2, y: -enclosure.height/2, w: enclosure.depth, h: enclosure.height };
      }
      projected.push({ ...encProj, name: 'Enclosure', color: '#22c55e' });
    }

    // Find bounds
    let minX = Infinity, maxX = -Infinity, minY = Infinity, maxY = -Infinity;
    projected.forEach(p => {
      minX = Math.min(minX, p.x);
      maxX = Math.max(maxX, p.x + p.w);
      minY = Math.min(minY, p.y);
      maxY = Math.max(maxY, p.y + p.h);
    });

    const contentW = maxX - minX || 1;
    const contentH = maxY - minY || 1;
    const sc = Math.min(drawW / contentW, drawH / contentH) * 0.85;
    const offX = pad + (drawW - contentW * sc) / 2 - minX * sc;
    const offY = pad + (drawH - contentH * sc) / 2 - minY * sc;

    const items = projected.map(p => ({
      x: p.x * sc + offX,
      y: p.y * sc + offY,
      w: p.w * sc,
      h: p.h * sc,
      name: p.name,
      color: p.color,
    }));

    return { items, svgW: w, svgH: h, sc, offX, offY, minX, minY };
  }, [components, enclosure, layout, currentView]);

  // ===== Export =====
  const handleExportSVG = useCallback(() => {
    if (!svgRef.current) return;
    const svg = svgRef.current;
    const clone = svg.cloneNode(true) as SVGSVGElement;
    clone.setAttribute('xmlns', 'http://www.w3.org/2000/svg');
    const serializer = new XMLSerializer();
    const svgStr = serializer.serializeToString(clone);
    const blob = new Blob([svgStr], { type: 'image/svg+xml' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'blueprint.svg';
    a.click();
    URL.revokeObjectURL(url);
  }, []);

  const handleExportPNG = useCallback(() => {
    if (!svgRef.current) return;
    const svg = svgRef.current;
    const clone = svg.cloneNode(true) as SVGSVGElement;
    const serializer = new XMLSerializer();
    const svgStr = serializer.serializeToString(clone);
    
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d')!;
    const scale = 2;
    const rect = svg.getBoundingClientRect();
    canvas.width = rect.width * scale;
    canvas.height = rect.height * scale;

    const img = new Image();
    const blob = new Blob([svgStr], { type: 'image/svg+xml;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    
    img.onload = () => {
      ctx.scale(scale, scale);
      ctx.drawImage(img, 0, 0, rect.width, rect.height);
      URL.revokeObjectURL(url);
      canvas.toBlob((b) => {
        if (!b) return;
        const dlUrl = URL.createObjectURL(b);
        const a = document.createElement('a');
        a.href = dlUrl;
        a.download = 'blueprint.png';
        a.click();
        URL.revokeObjectURL(dlUrl);
      }, 'image/png');
    };
    img.src = url;
  }, []);

  // ===== Theme styles =====
  const themeStyles = useMemo(() => {
    switch (theme) {
      case 'blueprint':
        return {
          bg: '#0a1628',
          grid: '#1a2a4a',
          gridMajor: '#2a3a5a',
          text: '#94a3b8',
          titleBlockBg: '#0d1f3c',
          titleBlockBorder: '#2a3a5a',
          dimLine: '#60A5FA',
        };
      case 'modern':
        return {
          bg: '#f8fafc',
          grid: '#e2e8f0',
          gridMajor: '#cbd5e1',
          text: '#475569',
          titleBlockBg: '#f1f5f9',
          titleBlockBorder: '#cbd5e1',
          dimLine: '#3b82f6',
        };
      case 'minimal':
        return {
          bg: '#ffffff',
          grid: '#f1f5f9',
          gridMajor: '#e2e8f0',
          text: '#64748b',
          titleBlockBg: '#f8fafc',
          titleBlockBorder: '#e2e8f0',
          dimLine: '#64748b',
        };
    }
  }, [theme]);

  const [viewMenuOpen, setViewMenuOpen] = useState(false);

  // ===== Dimension lines for isometric =====
  const dimLines = useMemo(() => {
    if (currentView !== 'isometric' || !enclosure) return null;
    const { scale, centerX, centerY } = layout;
    const enc = enclosure;
    const sc = scale;
    const p2 = (x: number, y: number, z: number) => isoProject(x, y, z, centerX, centerY, sc);

    // Overall dimension lines around the enclosure
    const ext = 1.5;
    const [x1, y1] = p2(-enc.width/2 - ext, 0, -enc.depth/2 - ext);
    const [x2, y2] = p2(enc.width/2 + ext, 0, -enc.depth/2 - ext);
    const [x3, y3] = p2(-enc.width/2 - ext, 0, enc.depth/2 + ext);

    const color = themeStyles.dimLine;

    return (
      <g stroke={color} strokeWidth={0.8} fill="none" opacity={0.6}>
        {/* Width dimension */}
        <line x1={x1} y1={y1} x2={x2} y2={y2} />
        <line x1={x1} y1={y1 - 4} x2={x1} y2={y1 + 4} />
        <line x1={x2} y1={y2 - 4} x2={x2} y2={y2 + 4} />
        <text x={(x1+x2)/2} y={y1 - 6} fill={color} stroke="none" fontSize={9} textAnchor="middle" fontFamily="monospace">
          {enc.width} mm
        </text>
        {/* Depth dimension */}
        <line x1={x1} y1={y1} x2={x3} y2={y3} />
        <line x1={x1} y1={y1 - 4} x2={x1} y2={y1 + 4} />
        <line x1={x3} y1={y3 - 4} x2={x3} y2={y3 + 4} />
        <text x={(x1+x3)/2} y={(y1+y3)/2 - 6} fill={color} stroke="none" fontSize={9} textAnchor="middle" fontFamily="monospace">
          {enc.depth} mm
        </text>
      </g>
    );
  }, [currentView, enclosure, layout, themeStyles.dimLine]);

  // ===== Render =====
  const renderIsometric = () => (
    <g>
      {/* Enclosure wireframe */}
      {enclosure && (() => {
        const { scale, centerX, centerY } = layout;
        const enc = enclosure;
        const eFaces = buildBoxFaces(
          -enc.width/2, -enc.height/2, -enc.depth/2,
          enc.width, enc.height, enc.depth,
          '#22c55e', centerX, centerY, scale,
        );
        return (
          <g>
            {eFaces.map((f, fi) => (
              <polygon
                key={`enc-${fi}`}
                points={pointsToSVG(f.points)}
                fill="transparent"
                stroke={f.stroke}
                strokeWidth={1.5}
                strokeDasharray="6 3"
                opacity={0.6}
              />
            ))}
          </g>
        );
      })()}

      {/* Component faces */}
      {faces.map((group, gi) => (
        <g key={`comp-${gi}`}>
          {group.faces.map((face, fi) => (
            <polygon
              key={`face-${fi}`}
              points={pointsToSVG(face.points)}
              fill={face.fill}
              stroke={face.stroke}
              strokeWidth={1}
              opacity={0.85}
            />
          ))}
        </g>
      ))}

      {/* Component labels */}
      {components.map((comp, idx) => {
        const { scale, centerX, centerY } = layout;
        const color = getCompColor(idx, comp.color);
        const [lx, ly] = isoProject(
          comp.position.x,
          comp.position.y + comp.height / 2 + 0.8,
          comp.position.z,
          centerX, centerY, scale,
        );
        return (
          <g key={`label-${comp.id}`}>
            <text
              x={lx}
              y={ly}
              fill={color}
              stroke="none"
              fontSize={10}
              fontWeight="bold"
              textAnchor="middle"
              fontFamily="monospace"
            >
              {comp.name}
            </text>
            <text
              x={lx}
              y={ly + 11}
              fill={color}
              stroke="none"
              fontSize={8}
              textAnchor="middle"
              opacity={0.7}
              fontFamily="monospace"
            >
              {comp.width}×{comp.height}×{comp.depth}
            </text>
          </g>
        );
      })}

      {/* Dimension lines */}
      {dimLines}
    </g>
  );

  const renderOrthographic = () => {
    if (!orthoItems) return null;
    const { items, svgW, svgH } = orthoItems;

    const viewLabel = currentView === 'top' ? '俯视图 (TOP)' 
      : currentView === 'front' ? '正视图 (FRONT)' 
      : '侧视图 (SIDE)';

    return (
      <g>
        {/* Enclosure */}
        {items.filter(it => it.name === 'Enclosure').map((item, i) => (
          <rect
            key={`enc-ortho-${i}`}
            x={item.x}
            y={item.y}
            width={item.w}
            height={item.h}
            fill="none"
            stroke="#22c55e"
            strokeWidth={1.5}
            strokeDasharray="6 3"
            rx={2}
          />
        ))}
        {/* Components */}
        {items.filter(it => it.name !== 'Enclosure').map((item, i) => (
          <g key={`comp-ortho-${i}`}>
            <rect
              x={item.x}
              y={item.y}
              width={item.w}
              height={item.h}
              fill={item.color}
              fillOpacity={0.1}
              stroke={item.color}
              strokeWidth={1.5}
              rx={2}
            />
            <text
              x={item.x + item.w / 2}
              y={item.y + item.h / 2 + 3}
              fill={item.color}
              stroke="none"
              fontSize={9}
              textAnchor="middle"
              fontFamily="monospace"
              fontWeight="bold"
            >
              {item.name}
            </text>
          </g>
        ))}
        {/* View label */}
        <text
          x={svgW / 2}
          y={20}
          fill={themeStyles.text}
          stroke="none"
          fontSize={12}
          textAnchor="middle"
          fontFamily="monospace"
          fontWeight="bold"
        >
          {viewLabel}
        </text>
      </g>
    );
  };

  const renderContent = () => {
    switch (currentView) {
      case 'isometric': return renderIsometric();
      case 'top':
      case 'front':
      case 'side': return renderOrthographic();
    }
  };

  // ===== Title Block =====
  const renderTitleBlock = () => {
    const { svgW, svgH } = layout;
    const tbW = 200;
    const tbH = 70;
    const tbX = svgW - tbW - 15;
    const tbY = svgH - tbH - 15;

    return (
      <g>
        <rect
          x={tbX}
          y={tbY}
          width={tbW}
          height={tbH}
          fill={themeStyles.titleBlockBg}
          stroke={themeStyles.titleBlockBorder}
          strokeWidth={1}
          rx={3}
          opacity={0.9}
        />
        <line x1={tbX} y1={tbY + 20} x2={tbX + tbW} y2={tbY + 20} stroke={themeStyles.titleBlockBorder} strokeWidth={0.5} />
        <text x={tbX + 8} y={tbY + 14} fill={themeStyles.text} fontSize={9} fontFamily="monospace" fontWeight="bold">
          BLUEPRINT
        </text>
        <text x={tbX + 8} y={tbY + 34} fill={themeStyles.text} fontSize={8} fontFamily="monospace">
          Components: {components.length}
        </text>
        <text x={tbX + 8} y={tbY + 46} fill={themeStyles.text} fontSize={8} fontFamily="monospace">
          View: {currentView.toUpperCase()}
        </text>
        {enclosure && (
          <text x={tbX + 8} y={tbY + 58} fill={themeStyles.text} fontSize={8} fontFamily="monospace">
            Size: {enclosure.width}×{enclosure.height}×{enclosure.depth} mm
          </text>
        )}
      </g>
    );
  };

  return (
    <div style={{ position: 'relative', ...style }} className={className}>
      <svg
        ref={svgRef}
        viewBox={`0 0 ${layout.svgW} ${layout.svgH}`}
        style={{
          width: '100%',
          height: '100%',
          background: themeStyles.bg,
          fontFamily: 'monospace',
          borderRadius: 8,
          minHeight: 400,
        }}
      >
        <defs>
          <pattern id="grid-small" width={20} height={20} patternUnits="userSpaceOnUse">
            <path d="M 20 0 L 0 0 0 20" fill="none" stroke={themeStyles.grid} strokeWidth={0.5} />
          </pattern>
          <pattern id="grid-large" width={100} height={100} patternUnits="userSpaceOnUse">
            <rect width={100} height={100} fill="url(#grid-small)" />
            <path d="M 100 0 L 0 0 0 100" fill="none" stroke={themeStyles.gridMajor} strokeWidth={1} />
          </pattern>
        </defs>

        {/* Background grid */}
        <rect width={layout.svgW} height={layout.svgH} fill="url(#grid-large)" />

        {/* Main content */}
        {renderContent()}

        {/* Title block */}
        {renderTitleBlock()}

        {/* Legend for isometric view */}
        {currentView === 'isometric' && components.length > 0 && (
          <g transform="translate(12, 12)">
            <rect
              x={0} y={0}
              width={140}
              height={components.length * 18 + 28}
              fill={themeStyles.titleBlockBg}
              fillOpacity={0.85}
              rx={4}
              stroke={themeStyles.titleBlockBorder}
              strokeWidth={0.5}
            />
            <text x={8} y={16} fill={themeStyles.text} fontSize={10} fontWeight="bold">图例</text>
            {components.map((comp, idx) => (
              <g key={comp.id} transform={`translate(8, ${28 + idx * 18})`}>
                <rect x={0} y={0} width={10} height={10} fill={getCompColor(idx, comp.color)} rx={2} />
                <text x={16} y={9} fill={themeStyles.text} fontSize={9}>{comp.name}</text>
              </g>
            ))}
          </g>
        )}
      </svg>

      {/* Overlay toolbar */}
      <div style={{
        position: 'absolute',
        top: 8,
        right: 8,
        display: 'flex',
        gap: 6,
        alignItems: 'center',
      }}>
        {/* View mode selector */}
        <div style={{ position: 'relative' }}>
          <button
            data-testid="view-menu-toggle"
            aria-expanded={viewMenuOpen}
            onClick={() => setViewMenuOpen(!viewMenuOpen)}
            style={{
              background: themeStyles.titleBlockBg,
              border: `1px solid ${themeStyles.titleBlockBorder}`,
              color: themeStyles.text,
              padding: '4px 10px',
              borderRadius: 4,
              cursor: 'pointer',
              fontSize: 11,
              fontFamily: 'monospace',
            }}
          >
            {currentView === 'isometric' ? '3D 等轴测' :
             currentView === 'top' ? '俯视图' :
             currentView === 'front' ? '正视图' : '侧视图'} ▾
          </button>
          {viewMenuOpen && (
            <div style={{
              position: 'absolute',
              top: '100%',
              right: 0,
              marginTop: 4,
              background: themeStyles.titleBlockBg,
              border: `1px solid ${themeStyles.titleBlockBorder}`,
              borderRadius: 4,
              overflow: 'hidden',
              zIndex: 10,
              minWidth: 100,
            }}>
              {(['isometric', 'top', 'front', 'side'] as ViewMode[]).map(mode => (
                <div
                  key={mode}
                  data-view-mode={mode}
                  onClick={() => { setCurrentView(mode); setViewMenuOpen(false); onViewModeChange?.(mode); }}
                  style={{
                    padding: '6px 12px',
                    cursor: 'pointer',
                    color: currentView === mode ? '#60A5FA' : themeStyles.text,
                    fontSize: 11,
                    fontFamily: 'monospace',
                    background: currentView === mode ? 'rgba(96,165,250,0.1)' : 'transparent',
                  }}
                  onMouseEnter={e => (e.currentTarget.style.background = 'rgba(96,165,250,0.15)')}
                  onMouseLeave={e => (e.currentTarget.style.background = currentView === mode ? 'rgba(96,165,250,0.1)' : 'transparent')}
                >
                  {mode === 'isometric' ? '3D 等轴测' :
                   mode === 'top' ? '俯视图' :
                   mode === 'front' ? '正视图' : '侧视图'}
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Export button */}
        <div style={{ position: 'relative' }}>
          <button
            onClick={() => setExportMenuOpen(!exportMenuOpen)}
            style={{
              background: themeStyles.titleBlockBg,
              border: `1px solid ${themeStyles.titleBlockBorder}`,
              color: themeStyles.text,
              padding: '4px 10px',
              borderRadius: 4,
              cursor: 'pointer',
              fontSize: 11,
              fontFamily: 'monospace',
            }}
          >
            导出 ▾
          </button>
          {exportMenuOpen && (
            <div style={{
              position: 'absolute',
              top: '100%',
              right: 0,
              marginTop: 4,
              background: themeStyles.titleBlockBg,
              border: `1px solid ${themeStyles.titleBlockBorder}`,
              borderRadius: 4,
              overflow: 'hidden',
              zIndex: 10,
              minWidth: 90,
            }}>
              <div
                onClick={() => { handleExportSVG(); setExportMenuOpen(false); }}
                style={{ padding: '6px 12px', cursor: 'pointer', color: themeStyles.text, fontSize: 11, fontFamily: 'monospace' }}
                onMouseEnter={e => (e.currentTarget.style.background = 'rgba(96,165,250,0.15)')}
                onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
              >
                SVG
              </div>
              <div
                onClick={() => { handleExportPNG(); setExportMenuOpen(false); }}
                style={{ padding: '6px 12px', cursor: 'pointer', color: themeStyles.text, fontSize: 11, fontFamily: 'monospace' }}
                onMouseEnter={e => (e.currentTarget.style.background = 'rgba(96,165,250,0.15)')}
                onMouseLeave={e => (e.currentTarget.style.background = 'transparent')}
              >
                PNG
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}