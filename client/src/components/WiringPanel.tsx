import { useMemo, useState, useCallback, useRef, useEffect } from 'react';
import { useTranslation } from 'react-i18next';
import type { Wiring, WiringComponent, WiringConnection } from '../types';

interface WiringPanelProps {
  wiring: Wiring;
}

const COLORS: Record<string, string> = {
  power: '#ff4444',
  gnd: '#666666',
  signal: '#4488ff',
  wire: '#44cc44',
};

const PIN_COLORS: Record<string, string> = {
  VCC: '#ff4444',
  GND: '#666666',
  SDA: '#4488ff',
  SCL: '#4488ff',
  TX: '#44cc44',
  RX: '#44cc44',
  IN1: '#ca8a04',
  IN2: '#ca8a04',
  ENA: '#ca8a04',
  ENB: '#ca8a04',
  OUT: '#ca8a04',
  SIG: '#16a34a',
  DATA: '#2563eb',
  CLK: '#2563eb',
};

function getPinColor(label: string): string {
  const upper = label.toUpperCase();
  for (const [key, color] of Object.entries(PIN_COLORS)) {
    if (upper.includes(key)) return color;
  }
  return '#94a3b8';
}

/** 简易力导向布局 */
function forceLayout(
  components: WiringComponent[],
  connections: WiringConnection[],
  width: number,
  height: number,
  padding: number,
) {
  const positions = new Map<string, { x: number; y: number }>();

  if (components.length === 0) return positions;

  // 初始位置：网格
  const cols = Math.ceil(Math.sqrt(components.length));
  const cellW = (width - padding * 2) / cols;
  const cellH = (height - padding * 2) / Math.ceil(components.length / cols);
  components.forEach((comp, i) => {
    const col = i % cols;
    const row = Math.floor(i / cols);
    positions.set(comp.id, {
      x: padding + col * cellW + cellW / 2 + (Math.random() - 0.5) * 10,
      y: padding + row * cellH + cellH / 2 + (Math.random() - 0.5) * 10,
    });
  });

  if (components.length <= 1) return positions;

  // 构建邻接表
  const adj = new Map<string, Set<string>>();
  components.forEach(c => adj.set(c.id, new Set()));
  for (const conn of connections) {
    const [a] = conn.from.split(':');
    const [b] = conn.to.split(':');
    if (adj.has(a) && adj.has(b) && a !== b) {
      adj.get(a)!.add(b);
      adj.get(b)!.add(a);
    }
  }

  // 迭代力导向
  const repulsion = 8000;
  const attraction = 0.01;
  const damping = 0.85;
  const iterations = 80;

  const velocities = new Map<string, { vx: number; vy: number }>();
  components.forEach(c => velocities.set(c.id, { vx: 0, vy: 0 }));

  for (let iter = 0; iter < iterations; iter++) {
    const forces = new Map<string, { fx: number; fy: number }>();
    components.forEach(c => forces.set(c.id, { fx: 0, fy: 0 }));

    // 排斥力（所有节点对）
    for (let i = 0; i < components.length; i++) {
      for (let j = i + 1; j < components.length; j++) {
        const a = components[i].id;
        const b = components[j].id;
        const pa = positions.get(a)!;
        const pb = positions.get(b)!;
        let dx = pb.x - pa.x;
        let dy = pb.y - pa.y;
        let dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 1) dist = 1;
        const force = repulsion / (dist * dist);
        const fx = (dx / dist) * force;
        const fy = (dy / dist) * force;
        forces.get(a)!.fx -= fx;
        forces.get(a)!.fy -= fy;
        forces.get(b)!.fx += fx;
        forces.get(b)!.fy += fy;
      }
    }

    // 吸引力（相连节点）
    for (const [a, neighbors] of adj) {
      for (const b of neighbors) {
        const pa = positions.get(a)!;
        const pb = positions.get(b)!;
        const dx = pb.x - pa.x;
        const dy = pb.y - pa.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const force = dist * attraction;
        const fx = (dx / (dist || 1)) * force;
        const fy = (dy / (dist || 1)) * force;
        forces.get(a)!.fx += fx;
        forces.get(a)!.fy += fy;
        forces.get(b)!.fx -= fx;
        forces.get(b)!.fy -= fy;
      }
    }

    // 中心引力（防止漂移出边界）
    const cx = width / 2;
    const cy = height / 2;
    for (const comp of components) {
      const p = positions.get(comp.id)!;
      forces.get(comp.id)!.fx += (cx - p.x) * 0.001;
      forces.get(comp.id)!.fy += (cy - p.y) * 0.001;
    }

    // 更新位置
    for (const comp of components) {
      const id = comp.id;
      const v = velocities.get(id)!;
      const f = forces.get(id)!;
      v.vx = (v.vx + f.fx) * damping;
      v.vy = (v.vy + f.fy) * damping;
      const p = positions.get(id)!;
      p.x += v.vx;
      p.y += v.vy;
      // 边界约束
      p.x = Math.max(padding + 30, Math.min(width - padding - 30, p.x));
      p.y = Math.max(padding + 20, Math.min(height - padding - 20, p.y));
    }
  }

  return positions;
}

/** 正交连线路径（避开组件中心） */
function orthogonalPath(
  x1: number, y1: number,
  x2: number, y2: number,
): string {
  const dx = x2 - x1;
  const dy = y2 - y1;
  if (Math.abs(dx) > Math.abs(dy)) {
    // 水平主导：走 3 段
    const mx1 = x1 + dx * 0.3;
    const mx2 = x1 + dx * 0.7;
    return `M ${x1} ${y1} L ${mx1} ${y1} Q ${(mx1 + mx2) / 2} ${(y1 + y2) / 2} ${mx2} ${y2} L ${x2} ${y2}`;
  } else {
    // 垂直主导
    const my1 = y1 + dy * 0.3;
    const my2 = y1 + dy * 0.7;
    return `M ${x1} ${y1} L ${x1} ${my1} Q ${(x1 + x2) / 2} ${(my1 + my2) / 2} ${x2} ${my2} L ${x2} ${y2}`;
  }
}

export default function WiringPanel({ wiring }: WiringPanelProps) {
  const { t } = useTranslation();
  const svgRef = useRef<SVGSVGElement>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });
  const [hoveredConn, setHoveredConn] = useState<number | null>(null);

  const svgWidth = 800;
  const svgHeight = 550;
  const padding = 70;

  // 力导向布局
  const positions = useMemo(() => {
    return forceLayout(wiring.components, wiring.connections, svgWidth, svgHeight, padding);
  }, [wiring.components, wiring.connections, svgWidth, svgHeight, padding]);

  const sizes = useMemo(() => {
    const s: Record<string, { w: number; h: number }> = {};
    for (const comp of wiring.components) {
      s[comp.id] = {
        w: Math.max((comp.name.length * 7) + 24, 70),
        h: Math.max(comp.pins.length * 18 + 16, 44),
      };
    }
    return s;
  }, [wiring.components]);

  // 鼠标滚轮缩放
  const handleWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY > 0 ? 0.9 : 1.1;
    setZoom(z => Math.max(0.2, Math.min(3, z * factor)));
  }, []);

  // 拖拽平移
  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (e.button === 0) {
      setDragging(true);
      setDragStart({ x: e.clientX, y: e.clientY });
      setPanStart({ x: pan.x, y: pan.y });
    }
  }, [pan]);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (dragging) {
      const dx = e.clientX - dragStart.x;
      const dy = e.clientY - dragStart.y;
      setPan({ x: panStart.x + dx, y: panStart.y + dy });
    }
  }, [dragging, dragStart, panStart]);

  const handleMouseUp = useCallback(() => {
    setDragging(false);
  }, []);

  // 鼠标离开 SVG 时取消拖拽
  useEffect(() => {
    const handleGlobalUp = () => setDragging(false);
    window.addEventListener('mouseup', handleGlobalUp);
    return () => window.removeEventListener('mouseup', handleGlobalUp);
  }, []);

  const resetView = useCallback(() => {
    setZoom(1);
    setPan({ x: 0, y: 0 });
  }, []);

  if (!wiring.components.length) {
    return (
      <div className="panel">
      <div className="panel-header">{t('panel.wiringDiagram')}</div>
        <div className="panel-body">
          <p style={{ color: 'var(--color-text-secondary)' }}>{t('wiring.noData')}</p>
        </div>
      </div>
    );
  }

  return (
    <div className="panel">
      <style>{
          `@keyframes wiring-pulse {
            0%, 100% { opacity: 0.6; }
            50% { opacity: 1; }
          }
          .wiring-component-group:hover .wiring-component-rect {
            stroke-width: 2px !important;
          }
          .wiring-connection {
            transition: stroke-width 0.2s ease, opacity 0.2s ease;
          }
          .wiring-svg {
            background: var(--bg);
          }`
        }</style>
      <div className="panel-header">
        <span>{t('panel.wiringDiagram')}</span>
        <div style={{ display: 'flex', gap: 6 }}>
          <button
            className="btn btn-secondary"
            style={{ padding: '2px 8px', fontSize: '0.75rem' }}
            onClick={() => setZoom(z => Math.min(3, z * 1.3))}
            title="放大"
          >
            +
          </button>
          <button
            className="btn btn-secondary"
            style={{ padding: '2px 8px', fontSize: '0.75rem' }}
            onClick={() => setZoom(z => Math.max(0.2, z / 1.3))}
            title="缩小"
          >
            −
          </button>
          <button
            className="btn btn-secondary"
            style={{ padding: '2px 8px', fontSize: '0.75rem' }}
            onClick={resetView}
            title="重置视图"
          >
            ↺
          </button>
          <span style={{ fontSize: '0.7rem', color: 'var(--text-secondary)', alignSelf: 'center' }}>
            {Math.round(zoom * 100)}%
          </span>
        </div>
      </div>
      <div
        className="panel-body"
        style={{ padding: 0, overflow: 'hidden', cursor: dragging ? 'grabbing' : 'grab' }}
      >
        <svg
          ref={svgRef}
          className="wiring-svg"
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          preserveAspectRatio="xMidYMid meet"
          style={{
            width: '100%',
            height: '100%',
            minHeight: 420,
            transform: `scale(${zoom}) translate(${pan.x / zoom}px, ${pan.y / zoom}px)`,
            transformOrigin: 'center center',
          }}
          onWheel={handleWheel}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
        >
          <defs>
            {wiring.connections.map((conn, idx) => {
              return (
                <filter key={idx} id={"glow-" + idx}>
                  <feGaussianBlur stdDeviation="3" result="blur" />
                  <feMerge>
                    <feMergeNode in="blur" />
                    <feMergeNode in="SourceGraphic" />
                  </feMerge>
                </filter>
              );
            })}
            {/* Component drop shadow */}
            <filter id="component-shadow" x="-10%" y="-10%" width="130%" height="130%">
              <feDropShadow dx="0" dy="2" stdDeviation="3" flood-color="#000" flood-opacity="0.25" />
            </filter>
            {/* Pin glow */}
            <filter id="pin-glow">
              <feGaussianBlur stdDeviation="1.5" result="blur" />
              <feMerge>
                <feMergeNode in="blur" />
                <feMergeNode in="SourceGraphic" />
              </feMerge>
            </filter>
            {/* Component type gradients */}
            <linearGradient id="grad-sensor" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#3b82f6" stop-opacity="0.15" />
              <stop offset="100%" stop-color="#1d4ed8" stop-opacity="0.05" />
            </linearGradient>
            <linearGradient id="grad-actuator" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#f59e0b" stop-opacity="0.15" />
              <stop offset="100%" stop-color="#d97706" stop-opacity="0.05" />
            </linearGradient>
            <linearGradient id="grad-display" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#10b981" stop-opacity="0.15" />
              <stop offset="100%" stop-color="#059669" stop-opacity="0.05" />
            </linearGradient>
            <linearGradient id="grad-module" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#8b5cf6" stop-opacity="0.15" />
              <stop offset="100%" stop-color="#7c3aed" stop-opacity="0.05" />
            </linearGradient>
            <linearGradient id="grad-default" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#64748b" stop-opacity="0.1" />
              <stop offset="100%" stop-color="#475569" stop-opacity="0.03" />
            </linearGradient>
            <linearGradient id="grad-generic" x1="0%" y1="0%" x2="100%" y2="100%">
              <stop offset="0%" stop-color="#14b8a6" stop-opacity="0.15" />
              <stop offset="100%" stop-color="#0d9488" stop-opacity="0.05" />
            </linearGradient>
          </defs>
          {/* 网格背景 */}
          <pattern id="grid" width="20" height="20" patternUnits="userSpaceOnUse">
            <path d="M 20 0 L 0 0 0 20" fill="none" stroke="var(--border)" strokeWidth="0.5" opacity="0.3" />
          </pattern>
          <rect width={svgWidth} height={svgHeight} fill="url(#grid)" />

          {/* 连线 */}
          {wiring.connections.map((conn, idx) => {
            const [fromCompId, fromPinLabel] = conn.from.split(':');
            const [toCompId, toPinLabel] = conn.to.split(':');
            const fromComp = wiring.components.find(c => c.id === fromCompId);
            const toComp = wiring.components.find(c => c.id === toCompId);

            if (!fromComp || !toComp) return null;

            const fromPos = positions.get(fromCompId);
            const toPos = positions.get(toCompId);
            if (!fromPos || !toPos) return null;
            const fromSize = sizes[fromCompId];
            const toSize = sizes[toCompId];
            if (!fromSize || !toSize) return null;

            const fromPin = fromComp.pins.find(p => p.label === fromPinLabel);
            const toPin = toComp.pins.find(p => p.label === toPinLabel);

            if (!fromPin || !toPin) return null;

            const x1 = fromPos.x + fromPin.x * fromSize.w;
            const y1 = fromPos.y + fromPin.y * fromSize.h;
            const x2 = toPos.x + toPin.x * toSize.w;
            const y2 = toPos.y + toPin.y * toSize.h;

            const color = conn.color || COLORS[conn.type] || '#4488ff';
            const dash = conn.type === 'wire' ? '4,3' : conn.type === 'signal' ? '6,4' : '';

            return (
              <g key={idx}>
                {/* 高亮光晕（hover 时） */}
                {hoveredConn === idx && (
                  <path
                    d={orthogonalPath(x1, y1, x2, y2)}
                    stroke={color}
                    strokeWidth={6}
                    fill="none"
                    opacity={0.2}
                    filter={`url(#glow-${idx})`}
                  />
                )}
                {/* 连线路径 */}
                <path
                  className="wiring-connection"
                  d={orthogonalPath(x1, y1, x2, y2)}
                  stroke={color}
                  strokeWidth={hoveredConn === idx ? 2.5 : 1.8}
                  strokeDasharray={dash}
                  fill="none"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  style={{
                    transition: 'stroke-width 0.15s ease, opacity 0.15s ease',
                    cursor: 'pointer',
                    opacity: hoveredConn !== null && hoveredConn !== idx ? 0.25 : 1,
                  }}
                  onMouseEnter={() => setHoveredConn(idx)}
                  onMouseLeave={() => setHoveredConn(null)}
                >
                  <title>{`${fromComp.name}:${fromPinLabel} → ${toComp.name}:${toPinLabel} (${conn.type})`}</title>
                </path>
                {/* 端点标记 */}
                <circle cx={x1} cy={y1} r={3} fill={color} opacity={0.7} />
                <circle cx={x2} cy={y2} r={3} fill={color} opacity={0.7} />
              </g>
            );
          })}

          {/* 组件 */}
          {wiring.components.map(comp => {
            const pos = positions.get(comp.id);
            if (!pos) return null;

            const w = sizes[comp.id].w;
            const h = sizes[comp.id].h;
            const x = pos.x - w / 2;
            const y = pos.y - h / 2;

            return (
              <g key={comp.id} className="wiring-component-group">
                {/* 组件主体 */}
                <rect
                  className="wiring-component-rect"
                  x={x}
                  y={y}
                  width={w}
                  height={h}
                  rx={8}
                  ry={8}
                  fill={comp.type === "sensor" ? "url(#grad-sensor)" : comp.type === "actuator" ? "url(#grad-actuator)" : comp.type === "display" ? "url(#grad-display)" : comp.type === "module" ? "url(#grad-module)" : comp.type === "generic" ? "url(#grad-generic)" : "url(#grad-default)"}
                  stroke={comp.type === "sensor" ? "#3b82f644" : comp.type === "actuator" ? "#f59e0b44" : comp.type === "display" ? "#10b98144" : comp.type === "module" ? "#8b5cf644" : comp.type === "generic" ? "#14b8a644" : "#64748b44"}
                  strokeWidth={1.5}
                  filter="url(#component-shadow)"
                  style={{ transition: "stroke-width 0.15s, filter 0.15s" }}
                />
                {/* 类型指示条 */}
                <rect
                  x={x}
                  y={y + 4}
                  width={4}
                  height={h - 8}
                  rx={2}
                  ry={2}
                  fill={comp.type === "sensor" ? "#3b82f6" : comp.type === "actuator" ? "#f59e0b" : comp.type === "display" ? "#10b981" : comp.type === "module" ? "#8b5cf6" : comp.type === "generic" ? "#14b8a6" : "#64748b"}
                  opacity={0.5}
                />
                <text
                  className="wiring-component-text"
                  x={pos.x}
                  y={y + 18}
                  textAnchor="middle"
                  fill="var(--text-primary)"
                  fontSize={11}
                  fontWeight={600}
                  style={{ pointerEvents: 'none' }}
                >
                  {comp.name.length > 14 ? comp.name.slice(0, 12) + '…' : comp.name}
                </text>
                <text
                  x={pos.x}
                  y={y + 30}
                  textAnchor="middle"
                  fill="var(--text-muted)"
                  fontSize={8}
                  style={{ pointerEvents: 'none' }}
                >
                  {comp.type}
                </text>

                {/* 引脚 */}
                {comp.pins.map((pin, pi) => {
                  const px = x + pin.x * w;
                  const py = y + pin.y * h;
                  const pColor = getPinColor(pin.label);
                  return (
                    <g key={pi}>
                      <circle
                        className="wiring-pin"
                      cx={px}
                      cy={py}
                      r={4}
                      fill={pColor}
                      stroke="var(--bg)"
                      strokeWidth={2}
                      filter="url(#pin-glow)"
                      style={{ cursor: "pointer", transition: "r 0.15s" }}
                      onMouseEnter={(e) => e.currentTarget.setAttribute("r", "5.5")}
                      onMouseLeave={(e) => e.currentTarget.setAttribute("r", "4")}
                    >
                      <title>{`${comp.name}:${pin.label}`}</title>
                    </circle>
                      <text
                        x={px}
                        y={py - 8}
                        textAnchor="middle"
                        fill={pColor}
                        fontSize={7}
                        fontWeight={500}
                        style={{ pointerEvents: 'none' }}
                      >
                        {pin.label}
                      </text>
                    </g>
                  );
                })}
              </g>
            );
          })}

          {/* 空状态提示 */}
          {wiring.connections.length === 0 && wiring.components.length > 0 && (
            <text
              x={svgWidth / 2}
              y={svgHeight - 20}
              textAnchor="middle"
              fill="var(--text-muted)"
              fontSize={12}
              fontStyle="italic"
            >
              {t('wiring.noConnections') || 'No connections defined'}
            </text>
          )}
        
        
        </svg>

        {/* 图例 */}
        <div
          style={{
            display: 'flex',
            flexWrap: 'wrap',
            gap: 14,
            padding: '10px 14px',
            borderTop: '1px solid var(--border)',
            fontSize: '0.75rem',
            color: 'var(--text-secondary)',
            background: 'rgba(0,0,0,0.02)',
            alignItems: 'center',
          }}
        >
          {Object.entries(COLORS).map(([type, color]) => (
            <span key={type} style={{ display: 'flex', alignItems: 'center', gap: 6, padding: '2px 8px', background: color + '10', borderRadius: 4 }}>
              <span style={{ width: 14, height: 3, background: color, borderRadius: 2, display: 'inline-block' }} />
              <span style={{ fontWeight: 500, textTransform: 'capitalize' }}>{type}</span>
            </span>
          ))}
          <span style={{ marginLeft: 'auto', fontSize: '0.65rem', color: 'var(--text-muted)' }}>
            {wiring.components.length} 个组件 · {wiring.connections.length} 条连线
            <span style={{ marginLeft: 12 }}>🖱 滚轮缩放 · 拖拽平移</span>
          </span>
        </div>
      </div>
    </div>
  );
}