// ============================================================
// SchematicTab — 原理图可视化（Canvas 绘制节点与连线）
// ============================================================

import { useRef, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { CircuitSchematic } from '../../types';

interface SchematicTabProps {
  schematic: CircuitSchematic;
  onRunAnalysis?: (analysisType: string, params?: Record<string, unknown>) => Promise<void>;
  analysisLoading?: string | null;
}

/* ---------- 元件颜色和类型前缀 ---------- */

const NODE_COLORS: Record<string, string> = {
  resistor: '#e74c3c',
  capacitor: '#3498db',
  inductor: '#2ecc71',
  diode: '#f39c12',
  transistor: '#9b59b6',
  opamp: '#1abc9c',
  ic: '#34495e',
  power: '#e67e22',
  gnd: '#95a5a6',
  source: '#e74c3c',
  meter: '#16a085',
  switch: '#f39c12',
  led: '#e74c3c',
  transformer: '#2c3e50',
  potentiometer: '#8e44ad',
  other: '#bdc3c7',
};

const TYPE_PREFIX: Record<string, string> = {
  resistor: 'R',
  capacitor: 'C',
  inductor: 'L',
  diode: 'D',
  transistor: 'Q',
  opamp: 'U',
  ic: 'U',
  power: 'V',
  gnd: 'GND',
  source: 'S',
  meter: 'M',
  switch: 'SW',
  led: 'LED',
  transformer: 'T',
  potentiometer: 'RP',
  other: 'X',
};

/* ---------- 主组件 ---------- */

export default function SchematicTab({ schematic, onRunAnalysis, analysisLoading }: SchematicTabProps) {
  const { t } = useTranslation();
  const canvasRef = useRef<HTMLCanvasElement>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  const hasContent = schematic.nodes.length > 0 || schematic.wires.length > 0;

  /* ---- Canvas 绘制逻辑 ---- */

  const draw = useCallback(() => {
    const canvas = canvasRef.current;
    const container = containerRef.current;
    if (!canvas || !container) return;

    const ctx = canvas.getContext('2d');
    if (!ctx) return;

    const dpr = window.devicePixelRatio || 1;
    const { width: cssW, height: cssH } = container.getBoundingClientRect();
    const W = cssW || 600;
    const H = Math.max(cssH || 500, 400);

    canvas.width = W * dpr;
    canvas.height = H * dpr;
    canvas.style.width = `${W}px`;
    canvas.style.height = `${H}px`;
    ctx.scale(dpr, dpr);

    // ---- 计算边界 ----

    const nodeMap = new Map<string, typeof schematic.nodes[0]>();
    let minX = Infinity;
    let minY = Infinity;
    let maxX = -Infinity;
    let maxY = -Infinity;

    for (const node of schematic.nodes) {
      nodeMap.set(node.id, node);
      minX = Math.min(minX, node.x);
      minY = Math.min(minY, node.y);
      maxX = Math.max(maxX, node.x);
      maxY = Math.max(maxY, node.y);

      for (const pin of node.pins) {
        const px = node.x + pin.x;
        const py = node.y + pin.y;
        minX = Math.min(minX, px);
        minY = Math.min(minY, py);
        maxX = Math.max(maxX, px);
        maxY = Math.max(maxY, py);
      }
    }

    const pad = 50;
    minX -= pad;
    minY -= pad;
    maxX += pad;
    maxY += pad;

    const contentW = maxX - minX || 1;
    const contentH = maxY - minY || 1;
    const scale = Math.min(W / contentW, H / contentH, 2);
    const offsetX = (W - contentW * scale) / 2 - minX * scale;
    const offsetY = (H - contentH * scale) / 2 - minY * scale;

    const toScreen = (x: number, y: number): [number, number] => [
      x * scale + offsetX,
      y * scale + offsetY,
    ];

    // ---- 清空 + 背景 ----

    ctx.fillStyle = '#1a1a2e';
    ctx.fillRect(0, 0, W, H);

    // 网格（装饰性）
    ctx.strokeStyle = 'rgba(255,255,255,0.04)';
    ctx.lineWidth = 1;
    const gridStep = 50;
    for (let x = 0; x < W; x += gridStep) {
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
    }
    for (let y = 0; y < H; y += gridStep) {
      ctx.beginPath();
      ctx.moveTo(0, y);
      ctx.lineTo(W, y);
      ctx.stroke();
    }

    // ---- 绘制连线 ----

    for (const wire of schematic.wires) {
      const [fromNodeId, fromPinId] = wire.from.split(':');
      const [toNodeId, toPinId] = wire.to.split(':');
      const fromNode = nodeMap.get(fromNodeId);
      const toNode = nodeMap.get(toNodeId);
      if (!fromNode || !toNode) continue;

      const fromPin = fromNode.pins.find(p => p.id === fromPinId);
      const toPin = toNode.pins.find(p => p.id === toPinId);
      if (!fromPin || !toPin) continue;

      const [x1, y1] = toScreen(fromNode.x + fromPin.x, fromNode.y + fromPin.y);
      const [x2, y2] = toScreen(toNode.x + toPin.x, toNode.y + toPin.y);

      ctx.beginPath();
      ctx.moveTo(x1, y1);
      ctx.lineTo(x2, y2);
      ctx.strokeStyle = wire.color || '#4a90d9';
      ctx.lineWidth = 2;
      ctx.stroke();

      // 网线名称
      if (wire.netName) {
        const mx = (x1 + x2) / 2;
        const my = (y1 + y2) / 2;
        ctx.fillStyle = '#7ec8e3';
        ctx.font = '11px monospace';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(wire.netName, mx, my - 4);
      }
    }

    // ---- 绘制元件 ----

    const nodeSize = 12;

    for (const node of schematic.nodes) {
      const [cx, cy] = toScreen(node.x, node.y);
      const color = NODE_COLORS[node.type] || '#bdc3c7';

      // 引脚
      for (const pin of node.pins) {
        const [px, py] = toScreen(node.x + pin.x, node.y + pin.y);

        ctx.beginPath();
        ctx.arc(px, py, 3, 0, Math.PI * 2);
        ctx.fillStyle = '#f1c40f';
        ctx.fill();
        ctx.strokeStyle = '#fff';
        ctx.lineWidth = 0.5;
        ctx.stroke();

        ctx.fillStyle = 'rgba(255,255,255,0.5)';
        ctx.font = '9px sans-serif';
        ctx.textAlign = 'center';
        ctx.textBaseline = 'bottom';
        ctx.fillText(pin.label, px, py - 5);
      }

      // 元件方块（支持旋转）
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((node.rotation * Math.PI) / 180);

      ctx.fillStyle = color;
      ctx.fillRect(-nodeSize, -nodeSize, nodeSize * 2, nodeSize * 2);
      ctx.strokeStyle = 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(-nodeSize, -nodeSize, nodeSize * 2, nodeSize * 2);

      // 类型缩写
      ctx.fillStyle = '#fff';
      ctx.font = 'bold 10px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(TYPE_PREFIX[node.type] || '?', 0, 0);

      ctx.restore();

      // 标签
      ctx.fillStyle = '#e0e0e0';
      ctx.font = '12px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(node.name, cx, cy + nodeSize + 4);

      ctx.fillStyle = '#a0a0a0';
      ctx.font = '10px sans-serif';
      ctx.fillText(node.value, cx, cy + nodeSize + 18);
    }
  }, [schematic, hasContent]);

  /* ---- 挂载 & 重绘 ---- */

  useEffect(() => {
    draw();
  }, [draw]);

  useEffect(() => {
    const onResize = () => draw();
    window.addEventListener('resize', onResize);
    return () => window.removeEventListener('resize', onResize);
  }, [draw]);

  /* ---- 空状态 ---- */

  if (!hasContent) {
    return (
      <div className="circuitsim-tab-content schematic-tab">
        <div className="empty-state">
          <div className="empty-icon">🔌</div>
          <h3>{t('circuitsim.schematic.noSchematic', '暂无原理图')}</h3>
          <p>{t('circuitsim.schematic.noSchematicHint', '请先在元件页添加电路元件，或通过聊天生成电路。')}</p>
        </div>
      </div>
    );
  }

  /* ---- 有内容 ---- */

  return (
    <div className="circuitsim-tab-content schematic-tab">
      <h2>{t('circuitsim.schematic.title', '电路原理图')}</h2>

      <div className="schematic-info-bar">
        <span>
          {t('circuitsim.schematic.nodeCount', '元件数')}: {schematic.nodes.length}
        </span>
        <span>
          {t('circuitsim.schematic.wireCount', '连线数')}: {schematic.wires.length}
        </span>
      </div>

      <div ref={containerRef} className="schematic-canvas-wrapper">
        <canvas ref={canvasRef} className="schematic-canvas" />
      </div>

      <div className="schematic-legend">
        <h3>{t('circuitsim.schematic.legend', '元件清单')}</h3>
        <div className="schematic-legend-list">
          {schematic.nodes.map(node => (
            <div key={node.id} className="schematic-legend-item">
              <span
                className="schematic-legend-color"
                style={{ backgroundColor: NODE_COLORS[node.type] || '#bdc3c7' }}
              />
              <span className="schematic-legend-name">{node.name}</span>
              <span className="schematic-legend-value">{node.value}</span>
              <span className="schematic-legend-type">{node.type}</span>
              {node.package && (
                <span className="schematic-legend-package">{node.package}</span>
              )}
            </div>
          ))}
        </div>
      </div>

      {/* 运行分析按钮 */}
      {onRunAnalysis && (
        <div className="schematic-analysis-bar">
          <button
            className="btn btn-primary"
            onClick={() => onRunAnalysis('tran')}
            disabled={analysisLoading === 'tran'}
          >
            {analysisLoading === 'tran'
              ? t('circuitsim.analysis.running', '分析中...')
              : t('circuitsim.analysis.runTransient', '运行瞬态分析')}
          </button>
          <button
            className="btn btn-secondary"
            onClick={() => onRunAnalysis('dc')}
            disabled={analysisLoading === 'dc'}
          >
            {analysisLoading === 'dc'
              ? t('circuitsim.analysis.running', '分析中...')
              : t('circuitsim.analysis.runDC', '运行直流分析')}
          </button>
          <button
            className="btn btn-secondary"
            onClick={() => onRunAnalysis('ac')}
            disabled={analysisLoading === 'ac'}
          >
            {analysisLoading === 'ac'
              ? t('circuitsim.analysis.running', '分析中...')
              : t('circuitsim.analysis.runAC', '运行交流分析')}
          </button>
        </div>
      )}
    </div>
  );
}
