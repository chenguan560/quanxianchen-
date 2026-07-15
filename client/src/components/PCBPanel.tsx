import { useState, useCallback, useRef, useMemo } from 'react';
import { useTranslation } from 'react-i18next';
import type { PCBLayout, PCBComponent, PCBTrace } from '../types';

interface PCBPanelProps {
  pcb: PCBLayout;
  standalone?: boolean;
}

// Palette per package family
const PKG_COLOR: Record<string, string> = {
  DIP: '#4a9eff',
  SOIC: '#66bb6a',
  QFP: '#ffa726',
  '0603': '#ef5350',
  '0805': '#ef5350',
  '1206': '#ef5350',
  'TO-': '#ab47bc',
};

function pkgColor(pkg: string): string {
  for (const [prefix, c] of Object.entries(PKG_COLOR)) {
    if (pkg.startsWith(prefix)) return c;
  }
  return '#888';
}

/** Generate pad positions from package type */
function genPads(comp: PCBComponent) {
  const { x, y, width: w, height: h, package: pkg } = comp;
  const pads: { cx: number; cy: number; drill: boolean }[] = [];

  if (pkg.startsWith('DIP')) {
    const n = Math.max(2, Math.floor((parseInt(pkg.split('-')[1]) || 8) / 2));
    const p = h / (n + 1);
    for (let i = 0; i < n; i++) {
      pads.push({ cx: x + 2, cy: y + p * (i + 1), drill: true });
      pads.push({ cx: x + w - 2, cy: y + p * (i + 1), drill: true });
    }
  } else if (pkg.startsWith('SOIC')) {
    const n = Math.max(2, Math.floor((parseInt(pkg.split('-')[1]) || 8) / 2));
    const p = h / (n + 1);
    for (let i = 0; i < n; i++) {
      pads.push({ cx: x + 1.8, cy: y + p * (i + 1), drill: false });
      pads.push({ cx: x + w - 1.8, cy: y + p * (i + 1), drill: false });
    }
  } else if (pkg.startsWith('QFP')) {
    const n = Math.max(2, Math.floor((parseInt(pkg.split('-')[1]) || 32) / 4));
    const ph = w / (n + 1);
    const pv = h / (n + 1);
    for (let i = 0; i < n; i++) {
      pads.push({ cx: x + ph * (i + 1), cy: y + 1.8, drill: false });
      pads.push({ cx: x + ph * (i + 1), cy: y + h - 1.8, drill: false });
    }
    for (let i = 0; i < n; i++) {
      pads.push({ cx: x + 1.8, cy: y + pv * (i + 1), drill: false });
      pads.push({ cx: x + w - 1.8, cy: y + pv * (i + 1), drill: false });
    }
  } else if (['0603', '0805', '1206'].includes(pkg)) {
    const pw = w * 0.28;
    pads.push({ cx: x + pw / 2, cy: y + h / 2, drill: false });
    pads.push({ cx: x + w - pw / 2, cy: y + h / 2, drill: false });
  } else if (pkg.startsWith('TO-')) {
    const p = w / 4;
    for (let i = 1; i <= 3; i++) pads.push({ cx: x + p * i, cy: y + h + 2.5, drill: true });
  }
  return pads;
}

export default function PCBPanel({ pcb, standalone = true }: PCBPanelProps) {
  const { t } = useTranslation();
  const svgRef = useRef<SVGSVGElement>(null);
  const [zoom, setZoom] = useState(1);
  const [pan, setPan] = useState({ x: -20, y: -20 });
  const [dragging, setDragging] = useState(false);
  const dragStart = useRef({ x: 0, y: 0, px: 0, py: 0 });

  const handleWheel = useCallback((e: React.WheelEvent) => {
    e.preventDefault();
    const factor = e.deltaY > 0 ? 0.9 : 1.1;
    setZoom(z => Math.min(8, Math.max(0.3, z * factor)));
  }, []);

  const handleMouseDown = useCallback((e: React.MouseEvent) => {
    if (e.button === 0) {
      setDragging(true);
      dragStart.current = { x: e.clientX, y: e.clientY, px: pan.x, py: pan.y };
    }
  }, [pan]);

  const handleMouseMove = useCallback((e: React.MouseEvent) => {
    if (!dragging) return;
    const dx = e.clientX - dragStart.current.x;
    const dy = e.clientY - dragStart.current.y;
    setPan({ x: dragStart.current.px + dx, y: dragStart.current.py + dy });
  }, [dragging]);

  const handleMouseUp = useCallback(() => setDragging(false), []);

  const vbW = pcb.width + 40;
  const vbH = pcb.height + 40;
  const vbX = -20;
  const vbY = -20;

  const tracesByLayer = useMemo(() => {
    const top: PCBTrace[] = [];
    const bottom: PCBTrace[] = [];
    pcb.traces.forEach(tr => {
      if (tr.layer === 'top') top.push(tr);
      else bottom.push(tr);
    });
    return { top, bottom };
  }, [pcb.traces]);

  if (!pcb.components?.length && !pcb.traces?.length) {
    if (!standalone) return null;
    return (
      <div className="panel">
        <div className="panel-header">{t('panel.pcbLayout')}</div>
        <div className="panel-body">
          <p style={{ color: 'var(--color-text-secondary)' }}>{t('pcb.noData')}</p>
        </div>
      </div>
    );
  }

  const panelContent = (
    <>
      {standalone && (
        <div className="panel-header">
          <span>{t('panel.pcbLayout')}</span>
          <div style={{ display: 'flex', gap: 4, alignItems: 'center' }}>
            <span style={{ fontSize: 11, color: 'var(--color-text-secondary)', marginRight: 4 }}>
              {pcb.width}×{pcb.height}mm · {pcb.layers}L
            </span>
            <button className="btn btn-secondary" style={{ padding: '2px 8px', fontSize: 12 }}
              onClick={() => { setZoom(1); setPan({ x: 0, y: 0 }); }}>
              {t('pcb.resetView')}
            </button>
          </div>
        </div>
      )}
      <div className="panel-body" style={{ padding: 0, overflow: 'hidden' }}>
        <svg
          ref={svgRef}
          style={{ width: '100%', height: 480, cursor: dragging ? 'grabbing' : 'grab', background: '#1a1a2e' }}
          viewBox={`${pan.x} ${pan.y} ${vbW / zoom} ${vbH / zoom}`}
          preserveAspectRatio="xMidYMid meet"
          onWheel={handleWheel}
          onMouseDown={handleMouseDown}
          onMouseMove={handleMouseMove}
          onMouseUp={handleMouseUp}
          onMouseLeave={handleMouseUp}
        >
          <defs>
            <filter id="glow"><feGaussianBlur stdDeviation="0.5" result="coloredBlur"/><feMerge><feMergeNode in="coloredBlur"/><feMergeNode in="SourceGraphic"/></feMerge></filter>
            <pattern id="gridTop" width={10} height={10} patternUnits="userSpaceOnUse">
              <path d="M 10 0 L 0 0 0 10" fill="none" stroke="#2a2a4a" strokeWidth={0.5}/>
            </pattern>
            <pattern id="gridBottom" width={10} height={10} patternUnits="userSpaceOnUse">
              <path d="M 10 0 L 0 0 0 10" fill="none" stroke="#2a2a3a" strokeWidth={0.5}/>
            </pattern>
          </defs>

          {/* Board outline */}
          <rect
            x={0} y={0} width={pcb.width} height={pcb.height}
            fill="#0d0d1a" stroke="#4a6a8a" strokeWidth={1.5} rx={3}
          />
          {/* Mounting holes */}
          <circle cx={6} cy={6} r={3} fill="#0d0d1a" stroke="#4a6a8a" strokeWidth={0.8} />
          <circle cx={pcb.width - 6} cy={6} r={3} fill="#0d0d1a" stroke="#4a6a8a" strokeWidth={0.8} />
          <circle cx={6} cy={pcb.height - 6} r={3} fill="#0d0d1a" stroke="#4a6a8a" strokeWidth={0.8} />
          <circle cx={pcb.width - 6} cy={pcb.height - 6} r={3} fill="#0d0d1a" stroke="#4a6a8a" strokeWidth={0.8} />

          {/* Bottom traces */}
          <rect x={0} y={0} width={pcb.width} height={pcb.height} fill="url(#gridBottom)" opacity={0.4} />
          {tracesByLayer.bottom
            .filter(tr => {
              const [fromC] = tr.from.split(':');
              const [toC] = tr.to.split(':');
              const fComp = pcb.components.find(c => c.id === fromC);
              const tComp = pcb.components.find(c => c.id === toC);
              return fComp && tComp;
            })
            .map((tr, i) => {
              const [fromC] = tr.from.split(':');
              const [toC] = tr.to.split(':');
              const fComp = pcb.components.find(c => c.id === fromC)!;
              const tComp = pcb.components.find(c => c.id === toC)!;
              const x1 = fComp.x + fComp.width / 2;
              const y1 = fComp.y + fComp.height / 2;
              const x2 = tComp.x + tComp.width / 2;
              const y2 = tComp.y + tComp.height / 2;
              return (
                <line key={`trb-${i}`} x1={x1} y1={y1} x2={x2} y2={y2}
                  stroke={tr.color || '#6a8a6a'} strokeWidth={tr.width || 0.5}
                  strokeDasharray="4,3" opacity={0.7}
                >
                  <title>{`${tr.from} → ${tr.to} (bottom)`}</title>
                </line>
              );
            })}

          {/* Bottom components */}
          {pcb.components.filter(c => c.layer === 'bottom').map(comp => (
            <g key={comp.id}>{renderPads(comp)}</g>
          ))}
          {pcb.components.filter(c => c.layer === 'bottom').map(comp => (
            <g key={`body-${comp.id}`}>{renderBody(comp)}</g>
          ))}

          {/* Top traces */}
          <rect x={0} y={0} width={pcb.width} height={pcb.height} fill="url(#gridTop)" opacity={0.4} />
          {tracesByLayer.top
            .filter(tr => {
              const [fromC] = tr.from.split(':');
              const [toC] = tr.to.split(':');
              const fComp = pcb.components.find(c => c.id === fromC);
              const tComp = pcb.components.find(c => c.id === toC);
              return fComp && tComp;
            })
            .map((tr, i) => {
              const [fromC] = tr.from.split(':');
              const [toC] = tr.to.split(':');
              const fComp = pcb.components.find(c => c.id === fromC)!;
              const tComp = pcb.components.find(c => c.id === toC)!;
              const x1 = fComp.x + fComp.width / 2;
              const y1 = fComp.y + fComp.height / 2;
              const x2 = tComp.x + tComp.width / 2;
              const y2 = tComp.y + tComp.height / 2;
              return (
                <line key={`trt-${i}`} x1={x1} y1={y1} x2={x2} y2={y2}
                  stroke={tr.color || '#6aaa6a'} strokeWidth={tr.width || 0.5}
                >
                  <title>{`${tr.from} → ${tr.to} (top)`}</title>
                </line>
              );
            })}

          {/* Top components */}
          {pcb.components.filter(c => c.layer === 'top').map(comp => (
            <g key={comp.id}>{renderPads(comp)}</g>
          ))}
          {pcb.components.filter(c => c.layer === 'top').map(comp => (
            <g key={`body-${comp.id}`}>{renderBody(comp)}</g>
          ))}

          {/* Layer legend */}
          <g transform={`translate(8, ${pcb.height + 6})`}>
            <rect x={0} y={0} width={10} height={5} fill="#6aaa6a" rx={1} />
            <text x={14} y={4} fontSize={6} fill="#94a3b8">{t('pcb.topLayer')}</text>
            <rect x={60} y={0} width={10} height={5} fill="#6a8a6a" rx={1} opacity={0.7} />
            <text x={74} y={4} fontSize={6} fill="#94a3b8">{t('pcb.bottomLayer')}</text>
          </g>
        </svg>
      </div>
    </>
  );

  if (standalone) {
    return <div className="panel">{panelContent}</div>;
  }
  return panelContent;

  function renderBody(comp: PCBComponent) {
    const color = pkgColor(comp.package);
    const cx = comp.x + comp.width / 2;
    const cy = comp.y + comp.height / 2;
    const isTH = comp.package.startsWith('DIP') || comp.package.startsWith('TO-');

    return (
      <g transform={`rotate(${comp.rotation || 0}, ${cx}, ${cy})`}>
        <rect
          x={comp.x} y={comp.y} width={comp.width} height={comp.height}
          fill={color} fillOpacity={0.25} stroke={color} strokeWidth={1.2}
          rx={isTH ? 2 : 0.5}
        />
        <text
          x={cx} y={cy} textAnchor="middle" dominantBaseline="central"
          fontSize={Math.min(comp.width, comp.height) * 1.1}
          fill="#e0e0e0" style={{ pointerEvents: 'none', fontFamily: 'monospace' }}
        >
          {comp.name}
        </text>
        {isTH && (
          <circle cx={comp.x + 3} cy={comp.y + 3} r={1.2} fill={color} />
        )}
      </g>
    );
  }

  function renderPads(comp: PCBComponent) {
    return genPads(comp).map((pad, i) => (
      <circle
        key={`${comp.id}-p${i}`}
        cx={pad.cx} cy={pad.cy}
        r={pad.drill ? 2.5 : 1.8}
        fill={comp.layer === 'top' ? '#ffd700' : '#c0c0c0'}
        stroke="#666" strokeWidth={0.4}
      >
        <title>{`${comp.name} P${i + 1}`}</title>
      </circle>
    ));
  }
}
