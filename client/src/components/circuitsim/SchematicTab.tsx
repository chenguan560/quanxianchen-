// ============================================================
// SchematicTab — 原理图可视化（Canvas 绘制节点与连线）
// ============================================================

import { useRef, useEffect, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { CircuitSchematic, SchematicNode } from '../../types';
import { IconEmoji } from '../icons/IconEmoji';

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


/* ---------- 符号尺寸映射 ---------- */

/** 每种元件的绘制半尺寸（half-width, half-height） */
const SYMBOL_HALF_SIZE: Record<string, { w: number; h: number }> = {
  resistor:      { w: 24, h: 10 },
  capacitor:     { w: 14, h: 18 },
  inductor:      { w: 24, h: 14 },
  diode:         { w: 18, h: 16 },
  transistor:    { w: 18, h: 18 },
  opamp:         { w: 20, h: 18 },
  ic:            { w: 22, h: 22 },
  power:         { w: 16, h: 16 },
  gnd:           { w: 14, h: 16 },
  source:        { w: 16, h: 16 },
  meter:         { w: 16, h: 16 },
  switch:        { w: 24, h: 10 },
  led:           { w: 20, h: 18 },
  transformer:   { w: 24, h: 20 },
  potentiometer: { w: 24, h: 14 },
  other:         { w: 14, h: 14 },
};

/* ---------- 符号绘制函数 ---------- */

function drawResistor(ctx: CanvasRenderingContext2D) {
  const w = SYMBOL_HALF_SIZE.resistor.w;
  const amp = SYMBOL_HALF_SIZE.resistor.h * 0.85;
  const segs = 6;
  const segW = (w * 2) / segs;

  ctx.beginPath();
  ctx.moveTo(-w, 0);
  for (let i = 0; i < segs; i++) {
    const x = -w + (i + 1) * segW;
    ctx.lineTo(x, i % 2 === 0 ? amp : -amp);
  }
  ctx.lineTo(w, 0);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  // 引线
  ctx.beginPath();
  ctx.moveTo(-w - 6, 0);
  ctx.lineTo(-w, 0);
  ctx.moveTo(w, 0);
  ctx.lineTo(w + 6, 0);
  ctx.stroke();
}

function drawCapacitor(ctx: CanvasRenderingContext2D) {
  const h = SYMBOL_HALF_SIZE.capacitor.h;
  const gap = 5;
  ctx.beginPath();
  ctx.moveTo(-gap, -h);
  ctx.lineTo(-gap, h);
  ctx.moveTo(gap, -h);
  ctx.lineTo(gap, h);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2.8;
  ctx.stroke();
  // 引线
  ctx.beginPath();
  ctx.moveTo(-gap - 6, 0);
  ctx.lineTo(-gap, 0);
  ctx.moveTo(gap, 0);
  ctx.lineTo(gap + 6, 0);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.8;
  ctx.stroke();
}

function drawInductor(ctx: CanvasRenderingContext2D) {
  const w = SYMBOL_HALF_SIZE.inductor.w;
  const r = SYMBOL_HALF_SIZE.inductor.h * 0.8;
  const loops = 4;
  const loopW = (w * 2) / loops;

  ctx.beginPath();
  ctx.moveTo(-w, 0);
  for (let i = 0; i < loops; i++) {
    const cx = -w + (i + 0.5) * loopW;
    ctx.arc(cx, 0, r, Math.PI, 0, false);
  }
  ctx.lineTo(w, 0);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  // 引线
  ctx.beginPath();
  ctx.moveTo(-w - 6, 0);
  ctx.lineTo(-w, 0);
  ctx.moveTo(w, 0);
  ctx.lineTo(w + 6, 0);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.8;
  ctx.stroke();
}

function drawDiode(ctx: CanvasRenderingContext2D, color: string, fill = true) {
  const w = SYMBOL_HALF_SIZE.diode.w;
  const h = SYMBOL_HALF_SIZE.diode.h;
  // 三角形（阳极）
  ctx.beginPath();
  ctx.moveTo(-w * 0.5, 0);
  ctx.lineTo(w * 0.5, -h);
  ctx.lineTo(w * 0.5, h);
  ctx.closePath();
  if (fill) { ctx.fillStyle = color; ctx.fill(); }
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  // 阴极竖线
  ctx.beginPath();
  ctx.moveTo(w * 0.5 + 4, -h);
  ctx.lineTo(w * 0.5 + 4, h);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2.2;
  ctx.stroke();
  // 引线
  ctx.beginPath();
  ctx.moveTo(-w * 0.5 - 6, 0);
  ctx.lineTo(-w * 0.5, 0);
  ctx.moveTo(w * 0.5 + 4, 0);
  ctx.lineTo(w * 0.5 + 10, 0);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.8;
  ctx.stroke();
}

function drawLED(ctx: CanvasRenderingContext2D, color: string) {
  drawDiode(ctx, color, true);
  // 发光箭头
  const arrowX = SYMBOL_HALF_SIZE.led.w * 0.5 + 14;
  ctx.strokeStyle = 'rgba(255,200,50,0.7)';
  ctx.lineWidth = 1.5;
  for (let i = -1; i <= 1; i++) {
    ctx.beginPath();
    ctx.moveTo(arrowX, i * 4);
    ctx.lineTo(arrowX + 8, i * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(arrowX + 8, i * 2);
    ctx.lineTo(arrowX + 4, i * 4 + 4);
    ctx.stroke();
  }
}

function drawTransistor(ctx: CanvasRenderingContext2D, color: string) {
  const r = SYMBOL_HALF_SIZE.transistor.h * 0.85;
  // 圆圈
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  // NPN 内部符号
  const s = r * 0.6;
  // 基极引线（左）
  ctx.beginPath();
  ctx.moveTo(-r - 4, 0);
  ctx.lineTo(-r, 0);
  ctx.stroke();
  // 集电极（上右）
  ctx.beginPath();
  ctx.moveTo(0, -r);
  ctx.lineTo(0, -r + s * 0.3);
  ctx.stroke();
  // 发射极（下右）
  ctx.beginPath();
  ctx.moveTo(0, r);
  ctx.lineTo(0, r - s * 0.3);
  ctx.stroke();
  // 箭头（发射极）
  ctx.beginPath();
  ctx.moveTo(s * 0.3, r - s * 0.3);
  ctx.lineTo(0, r - s * 0.6);
  ctx.lineTo(s * 0.6, r - s * 0.3);
  ctx.fillStyle = '#fff';
  ctx.fill();
  // 集电极水平线
  ctx.beginPath();
  ctx.moveTo(-s * 0.4, -r + s * 0.3);
  ctx.lineTo(s * 0.4, -r + s * 0.3);
  ctx.stroke();
  // 基极到发射极连线
  ctx.beginPath();
  ctx.moveTo(-s * 0.4, -r + s * 0.3);
  ctx.lineTo(-s * 0.4, 0);
  ctx.lineTo(-r, 0);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function drawOpAmp(ctx: CanvasRenderingContext2D) {
  const w = SYMBOL_HALF_SIZE.opamp.w;
  const h = SYMBOL_HALF_SIZE.opamp.h;
  // 三角形
  ctx.beginPath();
  ctx.moveTo(-w, -h);
  ctx.lineTo(-w, h);
  ctx.lineTo(w, 0);
  ctx.closePath();
  ctx.fillStyle = 'rgba(26,188,156,0.3)';
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.stroke();
  // + / - 标记
  ctx.fillStyle = 'rgba(255,255,255,0.7)';
  ctx.font = '11px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('+', -w + 6, -h * 0.45);
  ctx.fillText('−', -w + 6, h * 0.45);
  // 引线
  ctx.beginPath();
  ctx.moveTo(-w - 6, -h);
  ctx.lineTo(-w, -h);
  ctx.moveTo(-w - 6, h);
  ctx.lineTo(-w, h);
  ctx.moveTo(w, 0);
  ctx.lineTo(w + 6, 0);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.8;
  ctx.stroke();
}

function drawPower(ctx: CanvasRenderingContext2D, color: string) {
  const r = SYMBOL_HALF_SIZE.power.w;
  // 圆圈
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.stroke();
  // + 号
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText('+', 0, 0);
  // 引线（向上）
  ctx.beginPath();
  ctx.moveTo(0, r);
  ctx.lineTo(0, r + 6);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.8;
  ctx.stroke();
}

function drawGND(ctx: CanvasRenderingContext2D) {
  const w = SYMBOL_HALF_SIZE.gnd.w;
  // 主竖线
  ctx.beginPath();
  ctx.moveTo(0, -SYMBOL_HALF_SIZE.gnd.h);
  ctx.lineTo(0, 0);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  // 三条横线
  const gaps = [0, 5, 10];
  const widths = [w * 2, w * 1.4, w * 0.8];
  for (let i = 0; i < 3; i++) {
    ctx.beginPath();
    ctx.moveTo(-widths[i], gaps[i]);
    ctx.lineTo(widths[i], gaps[i]);
    ctx.strokeStyle = '#fff';
    ctx.lineWidth = 2.2 - i * 0.3;
    ctx.stroke();
  }
}

function drawSource(ctx: CanvasRenderingContext2D, color: string) {
  const r = SYMBOL_HALF_SIZE.source.w;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.2;
  ctx.fill();
  ctx.globalAlpha = 1;
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.stroke();
  // 正弦波标记
  ctx.beginPath();
  const amp = r * 0.5;
  ctx.moveTo(-r * 0.5, amp);
  ctx.quadraticCurveTo(-r * 0.15, -amp, 0, 0);
  ctx.quadraticCurveTo(r * 0.15, amp, r * 0.5, -amp);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.5;
  ctx.stroke();
  // 引线
  ctx.beginPath();
  ctx.moveTo(0, -r - 4);
  ctx.lineTo(0, -r);
  ctx.moveTo(0, r);
  ctx.lineTo(0, r + 4);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function drawMeter(ctx: CanvasRenderingContext2D, node: SchematicNode) {
  const r = SYMBOL_HALF_SIZE.meter.w;
  ctx.beginPath();
  ctx.arc(0, 0, r, 0, Math.PI * 2);
  ctx.fillStyle = 'rgba(22,160,133,0.15)';
  ctx.fill();
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.stroke();
  // V 或 A
  const label = node.type === 'meter' ? (node.name?.includes('A') ? 'A' : 'V') : '?';
  ctx.fillStyle = '#fff';
  ctx.font = 'bold 13px sans-serif';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(label, 0, 0);
  // 引线
  ctx.beginPath();
  ctx.moveTo(0, -r - 4);
  ctx.lineTo(0, -r);
  ctx.moveTo(0, r);
  ctx.lineTo(0, r + 4);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function drawSwitch(ctx: CanvasRenderingContext2D) {
  const w = SYMBOL_HALF_SIZE.switch.w;
  const hGap = 6;
  // 左侧固定触点
  ctx.beginPath();
  ctx.moveTo(-w, 0);
  ctx.lineTo(-hGap, 0);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.stroke();
  // 右侧固定触点
  ctx.beginPath();
  ctx.moveTo(hGap, 0);
  ctx.lineTo(w, 0);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.stroke();
  // 可动刀（斜线）
  ctx.beginPath();
  ctx.moveTo(-hGap, 0);
  ctx.lineTo(hGap, -8);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2;
  ctx.stroke();
  // 引线
  ctx.beginPath();
  ctx.moveTo(-w - 6, 0);
  ctx.lineTo(-w, 0);
  ctx.moveTo(w, 0);
  ctx.lineTo(w + 6, 0);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function drawTransformer(ctx: CanvasRenderingContext2D) {
  const w = SYMBOL_HALF_SIZE.transformer.w;
  const coreGap = 4;
  const r = SYMBOL_HALF_SIZE.transformer.h * 0.35;
  const loops = 3;
  const loopW = (w - coreGap) / loops;
  // 初级线圈（左）
  ctx.beginPath();
  ctx.moveTo(-w, 0);
  for (let i = 0; i < loops; i++) {
    const cx = -w + (i + 0.5) * loopW;
    ctx.arc(cx, 0, r, Math.PI, 0, false);
  }
  ctx.lineTo(-coreGap, 0);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  // 次级线圈（右）
  ctx.beginPath();
  ctx.moveTo(coreGap, 0);
  for (let i = 0; i < loops; i++) {
    const cx = coreGap + (i + 0.5) * loopW;
    ctx.arc(cx, 0, r, Math.PI, 0, false);
  }
  ctx.lineTo(w, 0);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.8;
  ctx.stroke();
  // 铁芯
  const coreH = SYMBOL_HALF_SIZE.transformer.h * 1.1;
  ctx.beginPath();
  ctx.moveTo(-coreGap, -coreH);
  ctx.lineTo(-coreGap, coreH);
  ctx.moveTo(coreGap, -coreH);
  ctx.lineTo(coreGap, coreH);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 2.5;
  ctx.stroke();
  // 引线
  ctx.beginPath();
  ctx.moveTo(-w - 6, 0);
  ctx.lineTo(-w, 0);
  ctx.moveTo(w, 0);
  ctx.lineTo(w + 6, 0);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.5;
  ctx.stroke();
}

function drawPotentiometer(ctx: CanvasRenderingContext2D) {
  // 先画电阻符号
  drawResistor(ctx);
  // 箭头
  ctx.beginPath();
  ctx.moveTo(0, -SYMBOL_HALF_SIZE.potentiometer.h * 0.6);
  ctx.lineTo(0, -SYMBOL_HALF_SIZE.potentiometer.h * 0.6 - 8);
  // 箭头头部
  ctx.lineTo(-3, -SYMBOL_HALF_SIZE.potentiometer.h * 0.6 - 4);
  ctx.moveTo(0, -SYMBOL_HALF_SIZE.potentiometer.h * 0.6 - 8);
  ctx.lineTo(3, -SYMBOL_HALF_SIZE.potentiometer.h * 0.6 - 4);
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.8;
  ctx.stroke();
}

function drawIC(ctx: CanvasRenderingContext2D, color: string) {
  const w = SYMBOL_HALF_SIZE.ic.w;
  const h = SYMBOL_HALF_SIZE.ic.h;
  // 矩形
  ctx.fillStyle = color;
  ctx.globalAlpha = 0.3;
  ctx.fillRect(-w, -h, w * 2, h * 2);
  ctx.globalAlpha = 1;
  ctx.strokeStyle = '#fff';
  ctx.lineWidth = 1.8;
  ctx.strokeRect(-w, -h, w * 2, h * 2);
}

/**
 * 根据元件类型绘制对应电路符号（坐标系原点在中心，已应用旋转）
 */
function drawSymbol(ctx: CanvasRenderingContext2D, node: { type: string; name?: string }) {
  const color = NODE_COLORS[node.type] || '#bdc3c7';

  switch (node.type) {
    case 'resistor':
      drawResistor(ctx);
      break;
    case 'capacitor':
      drawCapacitor(ctx);
      break;
    case 'inductor':
      drawInductor(ctx);
      break;
    case 'diode':
      drawDiode(ctx, color);
      break;
    case 'led':
      drawLED(ctx, color);
      break;
    case 'transistor':
      drawTransistor(ctx, color);
      break;
    case 'opamp':
      drawOpAmp(ctx);
      break;
    case 'power':
      drawPower(ctx, color);
      break;
    case 'gnd':
      drawGND(ctx);
      break;
    case 'source':
      drawSource(ctx, color);
      break;
    case 'meter':
      drawMeter(ctx, node as SchematicNode);
      break;
    case 'switch':
      drawSwitch(ctx);
      break;
    case 'transformer':
      drawTransformer(ctx);
      break;
    case 'potentiometer':
      drawPotentiometer(ctx);
      break;
    case 'ic':
      drawIC(ctx, color);
      break;
    default:
      // 未知类型：画菱形
      const s = 12;
      ctx.beginPath();
      ctx.moveTo(0, -s);
      ctx.lineTo(s, 0);
      ctx.lineTo(0, s);
      ctx.lineTo(-s, 0);
      ctx.closePath();
      ctx.fillStyle = color;
      ctx.globalAlpha = 0.3;
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.strokeStyle = '#fff';
      ctx.lineWidth = 1.5;
      ctx.stroke();
      break;
  }
}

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

    for (const node of schematic.nodes) {
      const [cx, cy] = toScreen(node.x, node.y);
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

      // 元件电路符号（支持旋转）
      ctx.save();
      ctx.translate(cx, cy);
      ctx.rotate((node.rotation * Math.PI) / 180);
      drawSymbol(ctx, node);
      ctx.restore();

      // 标签（基于符号尺寸动态定位）
      const halfH = SYMBOL_HALF_SIZE[node.type]?.h || 14;
      const labelOffset = halfH + 6;
      ctx.fillStyle = '#e0e0e0';
      ctx.font = '12px sans-serif';
      ctx.textAlign = 'center';
      ctx.textBaseline = 'top';
      ctx.fillText(node.name, cx, cy + labelOffset);

      ctx.fillStyle = '#a0a0a0';
      ctx.font = '10px sans-serif';
      ctx.fillText(node.value, cx, cy + labelOffset + 14);

      // 元数据（如有）
      if (node.metadata && Object.keys(node.metadata).length > 0) {
        ctx.fillStyle = '#787878';
        ctx.font = '9px sans-serif';
        const entries = Object.entries(node.metadata);
        entries.forEach(([k, v], i) => {
          ctx.fillText(`${k}: ${v}`, cx, cy + labelOffset + 28 + i * 12);
        });
      }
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
          <div className="empty-icon"><IconEmoji name="plug" /></div>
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
