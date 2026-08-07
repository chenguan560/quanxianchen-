import { useState, useMemo, useCallback, useRef, useEffect } from 'react';
import type { IndustrialProject, IndustrialWiringComponent } from '../../types';
import { IconEmoji } from '../icons/IconEmoji';

interface WiringTabProps {
  project: IndustrialProject;
  onEnrichWiring?: () => void;
}

const COLORS: Record<string, string> = {
  power: '#F59E0B',
  gnd: '#6B7280',
  signal: '#60A5FA',
  wire: '#84CC16',
  data: '#A78BFA',
  control: '#F472B6',
};

/** 布线连接（与 shared/industrial-types.ts 中的结构一致） */
type WiringConnection = { from: string; to: string; color: string; type?: string };

function getLineColor(conn: WiringConnection): string {
  if (conn.color) return conn.color;
  return (conn.type && COLORS[conn.type]) || '#60A5FA';
}

/** 按连接类型返回虚线样式（优先 power/gnd → 粗虚，signal → 细虚，其余实线） */
function getLineDash(conn: WiringConnection): string {
  const t = conn.type;
  if (t === 'power' || t === 'gnd') return '6,4';
  if (t === 'signal') return '4,4';
  return '';
}

/** 力导向布局 */
function forceLayout(
  components: IndustrialProject['wiring']['components'],
  connections: IndustrialProject['wiring']['connections'],
  svgW: number,
  svgH: number,
  pad: number,
) {
  const pos = new Map<string, { x: number; y: number }>();
  if (components.length === 0) return pos;

  const cols = Math.ceil(Math.sqrt(components.length));
  const cellW = (svgW - pad * 2) / cols;
  const cellH = (svgH - pad * 2) / Math.ceil(components.length / cols);
  components.forEach((c, i) => {
    pos.set(c.id, {
      x: pad + (i % cols) * cellW + cellW / 2 + (Math.random() - 0.5) * 8,
      y: pad + Math.floor(i / cols) * cellH + cellH / 2 + (Math.random() - 0.5) * 8,
    });
  });

  if (components.length <= 1) return pos;

  const adj = new Map<string, Set<string>>();
  components.forEach(c => adj.set(c.id, new Set()));
  for (const conn of connections) {
    if (adj.has(conn.from) && adj.has(conn.to) && conn.from !== conn.to) {
      adj.get(conn.from)!.add(conn.to);
      adj.get(conn.to)!.add(conn.from);
    }
  }

  const vel = new Map<string, { vx: number; vy: number }>();
  components.forEach(c => vel.set(c.id, { vx: 0, vy: 0 }));
  const rep = 9000;
  const att = 0.015;
  const damp = 0.85;
  const iter = 80;

  for (let k = 0; k < iter; k++) {
    const forces = new Map<string, { fx: number; fy: number }>();
    components.forEach(c => forces.set(c.id, { fx: 0, fy: 0 }));

    for (let i = 0; i < components.length; i++) {
      for (let j = i + 1; j < components.length; j++) {
        const a = components[i].id;
        const b = components[j].id;
        const pa = pos.get(a)!;
        const pb = pos.get(b)!;
        let dx = pb.x - pa.x;
        let dy = pb.y - pa.y;
        let dist = Math.sqrt(dx * dx + dy * dy);
        if (dist < 1) dist = 1;
        const f = rep / (dist * dist);
        const fx = (dx / dist) * f;
        const fy = (dy / dist) * f;
        forces.get(a)!.fx -= fx;
        forces.get(a)!.fy -= fy;
        forces.get(b)!.fx += fx;
        forces.get(b)!.fy += fy;
      }
    }

    for (const [a, nbrs] of adj) {
      for (const b of nbrs) {
        const pa = pos.get(a)!;
        const pb = pos.get(b)!;
        const dx = pb.x - pa.x;
        const dy = pb.y - pa.y;
        const dist = Math.sqrt(dx * dx + dy * dy);
        const f = dist * att;
        const fx = (dx / (dist || 1)) * f;
        const fy = (dy / (dist || 1)) * f;
        forces.get(a)!.fx += fx;
        forces.get(a)!.fy += fy;
        forces.get(b)!.fx -= fx;
        forces.get(b)!.fy -= fy;
      }
    }

    const cx = svgW / 2;
    const cy = svgH / 2;
    for (const c of components) {
      const p = pos.get(c.id)!;
      const f = forces.get(c.id)!;
      f.fx += (cx - p.x) * 0.002;
      f.fy += (cy - p.y) * 0.002;
    }

    for (const c of components) {
      const id = c.id;
      const v = vel.get(id)!;
      const f = forces.get(id)!;
      v.vx = (v.vx + f.fx) * damp;
      v.vy = (v.vy + f.fy) * damp;
      const p = pos.get(id)!;
      p.x += v.vx;
      p.y += v.vy;
      p.x = Math.max(pad + 46, Math.min(svgW - pad - 46, p.x));
      p.y = Math.max(pad + 22, Math.min(svgH - pad - 22, p.y));
    }
  }
  return pos;
}

function getComponentColor(type: string): string {
  if (type.includes('sensor')) return '#60A5FA';
  if (type.includes('actuator')) return '#F59E0B';
  if (type.includes('power')) return '#EF4444';
  if (type.includes('display')) return '#34D399';
  if (type.includes('module')) return '#A78BFA';
  return '#6B7280';
}

export default function WiringTab({ project, onEnrichWiring }: WiringTabProps) {
  const [activeFilter, setActiveFilter] = useState<string | null>(null);
  const [hoveredConn, setHoveredConn] = useState<number | null>(null);
  const svgRef = useRef<SVGSVGElement>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: 0, y: 0 });
  const [dragging, setDragging] = useState(false);
  const [dragStart, setDragStart] = useState({ x: 0, y: 0 });
  const [panStart, setPanStart] = useState({ x: 0, y: 0 });

  const { components, connections } = project.wiring;

  const filteredComponents = useMemo(() => {
    if (!activeFilter) return components;
    return components.filter((c) => c.type.includes(activeFilter));
  }, [components, activeFilter]);

  const typeCounts = useMemo(() => ({
    sensor: components.filter((c) => c.type.includes('sensor')).length,
    actuator: components.filter((c) => c.type.includes('actuator')).length,
    module: components.filter((c) => c.type.includes('module')).length,
    display: components.filter((c) => c.type.includes('display')).length,
  }), [components]);

  // 力导向布局（静态初始位置）
  const svgW = 800;
  const svgH = 520;
  const pad = 60;
  const staticPositions = useMemo(() => {
    return forceLayout(components, connections, svgW, svgH, pad);
  }, [components, connections, svgW, svgH, pad]);

  // 节点拖拽覆盖位置
  const [overridePos, setOverridePos] = useState<Record<string, { x: number; y: number }>>({});
  const [dragNode, setDragNode] = useState<string | null>(null);
  const [dragOffset, setDragOffset] = useState({ x: 0, y: 0 });

  // 合并位置：优先拖拽覆盖
  const positions = useMemo(() => {
    const merged = new Map<string, { x: number; y: number }>();
    for (const [id, p] of staticPositions) {
      merged.set(id, overridePos[id] ?? p);
    }
    return merged;
  }, [staticPositions, overridePos]);

  const viewBox = useMemo(() => {
    return `0 0 ${svgW} ${svgH}`;
  }, []);

  // 计算动态 viewBox 包裹所有节点
  const dynamicViewBox = useMemo(() => {
    if (positions.size === 0) return viewBox;
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (const [, p] of positions) {
      minX = Math.min(minX, p.x - 56);
      minY = Math.min(minY, p.y - 32);
      maxX = Math.max(maxX, p.x + 56);
      maxY = Math.max(maxY, p.y + 32);
    }
    const extra = 40;
    return `${minX - extra} ${minY - extra} ${maxX - minX + extra * 2} ${maxY - minY + extra * 2}`;
  }, [positions, viewBox]);

  // 交互控制（画布平移/缩放）
  const handleWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    setZoom(z => Math.max(0.2, Math.min(3, z * (e.deltaY > 0 ? 0.9 : 1.1))));
  }, []);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (e.button === 0 && !dragNode) {
      setDragging(true);
      setDragStart({ x: e.clientX, y: e.clientY });
      setPanStart({ x: pan.x, y: pan.y });
    }
  }, [pan, dragNode]);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (dragNode) {
      const svg = svgRef.current;
      if (!svg) return;
      const rect = svg.getBoundingClientRect();
      const scaleX = svgW / rect.width;
      const scaleY = svgH / rect.height;
      const x = (e.clientX - rect.left) * scaleX + dragOffset.x;
      const y = (e.clientY - rect.top) * scaleY + dragOffset.y;
      setOverridePos(prev => ({ ...prev, [dragNode]: { x, y } }));
    } else if (dragging) {
      setPan({ x: panStart.x + e.clientX - dragStart.x, y: panStart.y + e.clientY - dragStart.y });
    }
  }, [dragNode, dragging, dragOffset, dragStart, panStart, svgW, svgH]);

  const handleMouseUp = useCallback(() => { setDragging(false); setDragNode(null); }, []);

  useEffect(() => {
    const up = () => { setDragging(false); setDragNode(null); };
    window.addEventListener('mouseup', up);
    return () => window.removeEventListener('mouseup', up);
  }, []);

  const resetView = useCallback(() => { setZoom(1); setPan({ x: 0, y: 0 }); setOverridePos({}); }, []);

  // 节点拖拽启动
  const startNodeDrag = useCallback((e: React.MouseEvent, id: string) => {
    e.stopPropagation();
    const svg = svgRef.current;
    if (!svg) return;
    const rect = svg.getBoundingClientRect();
    const scaleX = svgW / rect.width;
    const scaleY = svgH / rect.height;
    const p = positions.get(id);
    if (!p) return;
    setDragNode(id);
    setDragOffset({ x: p.x - (e.clientX - rect.left) * scaleX, y: p.y - (e.clientY - rect.top) * scaleY });
  }, [positions, svgW, svgH]);

  return (
    <div className="wiring-layout">
      <div className="ind-card wiring-sidebar">
        <div className="ind-card-header">
          <span className="ind-card-title">示意图</span>
        </div>
        <div className="wiring-filter-list">
          <button
            className={`wiring-filter-chip sensor${activeFilter === 'sensor' ? ' active' : ''}`}
            onClick={() => setActiveFilter(f => f === 'sensor' ? null : 'sensor')}
          >
            传感器 ({typeCounts.sensor})
          </button>
          <button
            className={`wiring-filter-chip actuator${activeFilter === 'actuator' ? ' active' : ''}`}
            onClick={() => setActiveFilter(f => f === 'actuator' ? null : 'actuator')}
          >
            执行器 ({typeCounts.actuator})
          </button>
          <button
            className={`wiring-filter-chip module${activeFilter === 'module' ? ' active' : ''}`}
            onClick={() => setActiveFilter(f => f === 'module' ? null : 'module')}
          >
            模块 ({typeCounts.module})
          </button>
          <button
            className={`wiring-filter-chip display${activeFilter === 'display' ? ' active' : ''}`}
            onClick={() => setActiveFilter(f => f === 'display' ? null : 'display')}
          >
            展示 ({typeCounts.display})
          </button>
        </div>
        <div className="wiring-legend-stack">
          <div><span className="legend-dot sensor" /> 传感器</div>
          <div><span className="legend-dot power" /> 动力</div>
          <div><span className="legend-dot signal" /> 信号</div>
          <div><span className="legend-dot data" /> 数据</div>
        </div>
      </div>

      <div className="ind-card wiring-main-card">
        <div className="ind-card-header">
          <span className="ind-card-title">布线拓扑图</span>
          <div style={{ display: 'flex', gap: 6, alignItems: 'center' }}>
            <button className="btn-ind btn-ind-sm" onClick={() => setZoom(z => Math.min(3, z * 1.3))}>+</button>
            <button className="btn-ind btn-ind-sm" onClick={() => setZoom(z => Math.max(0.2, z / 1.3))}>−</button>
            <button className="btn-ind btn-ind-sm" onClick={resetView}>↺</button>
            <span style={{ fontSize: '0.7rem', color: 'var(--ind-text-secondary)', margin: '0 4px' }}>{Math.round(zoom * 100)}%</span>
            <button className="btn-ind btn-ind-cyan" onClick={onEnrichWiring}>丰富布线</button>
          </div>
        </div>
        {components.length === 0 ? (
          <div className="wiring-canvas wiring-empty">
            <div className="wiring-empty-content">
              <div className="wiring-empty-icon"><IconEmoji name="bolt" /></div>
              <p className="wiring-empty-text">尚未添加任何电气元件</p>
              <p className="wiring-empty-hint">点击"丰富布线"自动生成布线方案，或切换到设备清单添加元件</p>
            </div>
          </div>
        ) : (
        <div
          className="wiring-canvas"
          style={{ cursor: dragging ? 'grabbing' : 'grab' }}
        >
          <svg
            ref={svgRef}
            viewBox={dynamicViewBox}
            preserveAspectRatio="xMidYMid meet"
            style={{
              width: '100%',
              height: '100%',
              minHeight: 400,
              transform: `scale(${zoom}) translate(${pan.x / zoom}px, ${pan.y / zoom}px)`,
              transformOrigin: 'center center',
            }}
            onWheel={handleWheel}
            onMouseDown={handleMouseDown}
            onMouseMove={handleMouseMove}
            onMouseUp={handleMouseUp}
          >
            {/* 网格 */}
            <pattern id="ind-grid" width="20" height="20" patternUnits="userSpaceOnUse">
              <path d="M 20 0 L 0 0 0 20" fill="none" stroke="var(--ind-border)" strokeWidth="0.5" opacity="0.25" />
            </pattern>
            <rect width={svgW} height={svgH} fill="url(#ind-grid)" />

            {/* 连线 */}
            {connections
              .filter((conn) => {
                if (!activeFilter) return true;
                // 过滤模式下只显示「两端都可见」的连线：否则一端被隐藏时
                // 连线端点悬空，视觉上是断线/漂移
                const fromComp = components.find((c) => c.id === conn.from);
                const toComp = components.find((c) => c.id === conn.to);
                return (
                  fromComp?.type.includes(activeFilter) === true &&
                  toComp?.type.includes(activeFilter) === true
                );
              })
              .map((conn, i) => {
                const fromComp = components.find((c) => c.id === conn.from);
                const toComp = components.find((c) => c.id === conn.to);
                if (!fromComp || !toComp) return null;

                const fromPos = positions.get(conn.from);
                const toPos = positions.get(conn.to);
                if (!fromPos || !toPos) return null;

                const x1 = fromPos.x;
                const y1 = fromPos.y;
                const x2 = toPos.x;
                const y2 = toPos.y;

                const color = getLineColor(conn);
                const dash = getLineDash(conn);

                return (
                  <g key={`${conn.from}-${conn.to}-${i}`}>
                    {/* 高亮光晕 */}
                    {hoveredConn === i && (
                      <line
                        x1={x1} y1={y1} x2={x2} y2={y2}
                        stroke={color}
                        strokeWidth={6}
                        opacity={0.15}
                      />
                    )}
                    <line
                      x1={x1} y1={y1} x2={x2} y2={y2}
                      stroke={color}
                      strokeWidth={hoveredConn === i ? 2.8 : 2}
                      strokeDasharray={dash}
                      opacity={hoveredConn !== null && hoveredConn !== i ? 0.2 : 0.85}
                      style={{ transition: 'stroke-width 0.15s, opacity 0.15s', cursor: 'pointer' }}
                      onMouseEnter={() => setHoveredConn(i)}
                      onMouseLeave={() => setHoveredConn(null)}
                    >
                      <title>{`${fromComp.name} → ${toComp.name} (${conn.type || 'wire'})`}</title>
                    </line>
                    <circle cx={x1} cy={y1} r={3} fill={color} opacity={0.6} />
                    <circle cx={x2} cy={y2} r={3} fill={color} opacity={0.6} />
                  </g>
                );
              })}

            {/* 组件 */}
            {filteredComponents.map((comp) => {
              const pos = positions.get(comp.id);
              if (!pos) return null;
              const x = pos.x - 46;
              const y = pos.y - 22;
              const compColor = getComponentColor(comp.type);

              return (
                <g key={comp.id} className="wiring-component-group">
                  <rect
                    x={x}
                    y={y}
                    width={92}
                    height={44}
                    rx={10}
                    fill="var(--ind-surface)"
                    stroke={compColor}
                    strokeWidth="1.5"
                    style={{ transition: 'stroke-width 0.15s', cursor: 'move' }}
                    onMouseEnter={(e) => { e.currentTarget.style.strokeWidth = '2.5'; }}
                    onMouseLeave={(e) => { e.currentTarget.style.strokeWidth = '1.5'; }}
                    onMouseDown={(e) => startNodeDrag(e, comp.id)}
                  />
                  {/* 类型指示圆点 */}
                  <circle cx={x + 14} cy={y + 14} r={5} fill={compColor} />
                  {/* 组件名称 */}
                  <text
                    x={pos.x}
                    y={pos.y + 4}
                    textAnchor="middle"
                    fontSize={11}
                    fill="var(--ind-text-primary)"
                    fontWeight={500}
                    style={{ pointerEvents: 'none' }}
                  >
                    {comp.name.length > 12 ? comp.name.slice(0, 10) + '…' : comp.name}
                  </text>
                  {/* 类型标签 */}
                  <text
                    x={pos.x}
                    y={pos.y + 18}
                    textAnchor="middle"
                    fontSize={7}
                    fill="var(--ind-text-muted)"
                    style={{ pointerEvents: 'none' }}
                  >
                    {comp.type}
                  </text>
                </g>
              );
            })}
          </svg>
        </div>
        )}
      </div>
    </div>
  );
}
