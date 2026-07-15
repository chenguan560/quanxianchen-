import { useState, useMemo } from 'react';
import type { IndustrialProject } from '../../types';

interface WiringTabProps {
  project: IndustrialProject;
  onEnrichWiring?: () => void;
}

export default function WiringTab({ project, onEnrichWiring }: WiringTabProps) {
  const [activeFilter, setActiveFilter] = useState<string | null>(null);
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

  const viewBox = useMemo(() => {
    if (components.length === 0) return '0 0 500 500';
    const padding = 40;
    const minX = Math.min(...components.map((c) => c.x)) - padding;
    const minY = Math.min(...components.map((c) => c.y)) - padding;
    const maxX = Math.max(...components.map((c) => c.x + 92)) + padding;
    const maxY = Math.max(...components.map((c) => c.y + 48)) + padding;
    return `${minX} ${minY} ${maxX - minX} ${maxY - minY}`;
  }, [components]);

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
        </div>
      </div>

      <div className="ind-card wiring-main-card">
        <div className="ind-card-header">
          <span className="ind-card-title">布线拓扑图</span>
          <button className="btn-ind btn-ind-cyan" onClick={onEnrichWiring}>丰富布线</button>
        </div>
        <div className="wiring-canvas">
          <svg viewBox={viewBox}>
            {connections
              .filter((conn) => {
                if (!activeFilter) return true;
                const fromComp = components.find((c) => c.id === conn.from);
                const toComp = components.find((c) => c.id === conn.to);
                return fromComp?.type.includes(activeFilter) || toComp?.type.includes(activeFilter);
              })
              .map((conn, i) => {
              const fromComp = components.find((c) => c.id === conn.from);
              const toComp = components.find((c) => c.id === conn.to);
              if (!fromComp || !toComp) return null;
              const isPower = i % 3 === 0;
              return (
                <line
                  key={`${conn.from}-${conn.to}-${i}`}
                  x1={fromComp.x + 46}
                  y1={fromComp.y + 22}
                  x2={toComp.x}
                  y2={toComp.y + 22}
                  stroke={isPower ? '#F59E0B' : '#84CC16'}
                  strokeWidth="2.4"
                  strokeDasharray={isPower ? '6,5' : '0'}
                  opacity={0.9}
                />
              );
            })}

            {filteredComponents.map((comp) => (
              <g key={comp.id}>
                <rect
                  x={comp.x}
                  y={comp.y}
                  width={92}
                  height={44}
                  rx={10}
                  fill="var(--ind-surface)"
                  stroke="var(--ind-border)"
                  strokeWidth="1.5"
                />
                <circle
                  cx={comp.x + 14}
                  cy={comp.y + 14}
                  r={5}
                  fill={comp.type.includes('power') ? '#F59E0B' : '#60A5FA'}
                />
                <text
                  x={comp.x + 46}
                  y={comp.y + 25}
                  textAnchor="middle"
                  fontSize={11}
                  fill="var(--ind-text-primary)"
                  fontWeight={500}
                >
                  {comp.name}
                </text>
              </g>
            ))}
          </svg>
        </div>
      </div>
    </div>
  );
}
