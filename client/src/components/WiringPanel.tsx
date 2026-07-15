import { useMemo } from 'react';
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

export default function WiringPanel({ wiring }: WiringPanelProps) {
  const { t } = useTranslation();
  const svgWidth = 600;
  const svgHeight = 400;
  const padding = 60;
  const usableW = svgWidth - padding * 2;
  const usableH = svgHeight - padding * 2;

  // Layout components on a grid
  const layout = useMemo(() => {
    const positions: Record<string, { x: number; y: number }> = {};
    const sizes: Record<string, { w: number; h: number }> = {};
    const count = wiring.components.length;
    const cols = Math.ceil(Math.sqrt(count));
    const rows = Math.ceil(count / cols);
    const cellW = usableW / cols;
    const cellH = usableH / rows;

    wiring.components.forEach((comp, idx) => {
      const col = idx % cols;
      const row = Math.floor(idx / cols);
      positions[comp.id] = {
        x: padding + col * cellW + cellW / 2,
        y: padding + row * cellH + cellH / 2,
      };
      sizes[comp.id] = {
        w: Math.max(comp.width * 30, 60),
        h: Math.max(comp.height * 20, 40),
      };
    });

    return { positions, sizes };
  }, [wiring.components, usableW, usableH]);

  const positions = layout.positions;
  const sizes = layout.sizes;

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
      <div className="panel-header">{t('panel.wiringDiagram')}</div>
      <div className="panel-body" style={{ padding: 0 }}>
        <svg
          className="wiring-svg"
          viewBox={`0 0 ${svgWidth} ${svgHeight}`}
          preserveAspectRatio="xMidYMid meet"
        >
          {/* Connections (draw first so they're behind) */}
          {wiring.connections.map((conn, idx) => {
            const [fromCompId, fromPinLabel] = conn.from.split(':');
            const [toCompId, toPinLabel] = conn.to.split(':');
            const fromComp = wiring.components.find(c => c.id === fromCompId);
            const toComp = wiring.components.find(c => c.id === toCompId);

            if (!fromComp || !toComp) return null;

            const fromPos = positions[fromCompId];
            const toPos = positions[toCompId];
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

            // Bezier curve control point — adapt to connection direction
            const dx = Math.abs(x2 - x1);
            const dy = Math.abs(y2 - y1);
            const cx = dx > dy ? (x1 + x2) / 2 : (x1 + x2) / 2 + (x2 > x1 ? 20 : -20);
            const cy = dy > dx ? (y1 + y2) / 2 : (y1 + y2) / 2 + (y2 > y1 ? -20 : 20);

            const color = conn.color || COLORS[conn.type] || '#4488ff';
            const dash = conn.type === 'wire' ? '' : conn.type === 'signal' ? '5,3' : '';

            return (
              <path
                key={idx}
                className="wiring-connection"
                d={`M ${x1} ${y1} Q ${cx} ${cy} ${x2} ${y2}`}
                stroke={color}
                strokeDasharray={dash}
              >
                <title>{`${fromComp.name}:${fromPinLabel} → ${toComp.name}:${toPinLabel} (${conn.type})`}</title>
              </path>
            );
          })}

          {/* Components */}
          {wiring.components.map(comp => {
            const pos = positions[comp.id];
            if (!pos) return null;

            const w = Math.max(comp.width * 30, 60);
            const h = Math.max(comp.height * 20, 40);
            const x = pos.x - w / 2;
            const y = pos.y - h / 2;

            return (
              <g key={comp.id}>
                {/* Component body */}
                <rect
                  className="wiring-component-rect"
                  x={x}
                  y={y}
                  width={w}
                  height={h}
                  rx={4}
                />
                <text
                  className="wiring-component-text"
                  x={pos.x}
                  y={pos.y}
                >
                  {comp.name}
                </text>

                {/* Pins */}
                {comp.pins.map((pin, pi) => {
                  const px = x + pin.x * w;
                  const py = y + pin.y * h;
                  return (
                    <g key={pi}>
                      <circle
                        className="wiring-pin"
                        cx={px}
                        cy={py}
                        r={4}
                      >
                        <title>{`${comp.name}:${pin.label}`}</title>
                      </circle>
                      <text
                        x={px}
                        y={py - 10}
                        textAnchor="middle"
                        fill="#94a3b8"
                        fontSize={8}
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
        </svg>
      </div>
    </div>
  );
}
