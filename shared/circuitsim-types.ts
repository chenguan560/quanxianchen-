// ============================================================
// CircuitSim — 电路仿真独立数据类型
// 与 HardwareForge 主项目类型解耦，避免污染 shared/types.ts
// ============================================================

import { ChatSuggestion, type CircuitSimMode } from './types';

/** 仿真项目 */
export interface CircuitSimProject {
  id: string;
  title: string;
  description: string;
  createdAt: string;
  prompt?: string;
  info: CircuitSimInfo;
  schematic: CircuitSchematic;
  components: SimComponent[];
  analysis: SimAnalysis[];
  netlist: string;
}

/** 项目概览 */
export interface CircuitSimInfo {
  summary: string;
  circuitType: string;
  difficulty: 'beginner' | 'intermediate' | 'advanced';
  estimatedTime: string;
  tags: string[];
}

/** 电路原理图 */
export interface CircuitSchematic {
  nodes: SchematicNode[];
  wires: SchematicWire[];
}

/** 原理图节点（元件/符号） */
export interface SchematicNode {
  id: string;
  name: string;
  type: 'resistor' | 'capacitor' | 'inductor' | 'diode' | 'transistor'
       | 'opamp' | 'ic' | 'power' | 'gnd' | 'source' | 'meter'
       | 'switch' | 'led' | 'transformer' | 'potentiometer' | 'other';
  value: string;            // e.g. "10kΩ", "100nF", "5V"
  package?: string;         // e.g. "0805", "TO-92", "DIP-8"
  x: number;
  y: number;
  rotation: number;         // degrees
  pins: { id: string; label: string; x: number; y: number }[];
  metadata?: Record<string, string>;
}

/** 原理图连线 */
export interface SchematicWire {
  id: string;
  from: string;             // "nodeId:pinId"
  to: string;               // "nodeId:pinId"
  color?: string;
  netName?: string;         // optional net label
}

/** 元件清单（带详细规格） */
export interface SimComponent {
  id: string;
  name: string;
  type: SchematicNode['type'];
  value: string;
  quantity: number;
  package?: string;
  datasheet?: string;
  description: string;
  price?: number;
}

/** 仿真分析结果 */
export interface SimAnalysis {
  id: string;
  type: 'dc' | 'ac' | 'transient' | 'noise' | 'sweep' | 'custom';
  label: string;
  description: string;
  /** 待测节点列表 */
  probes: string[];
  /** 仿真参数 */
  parameters: Record<string, string | number>;
  /** 数据点（离散采样） */
  data?: {
    x: number[];
    y: number[];
    label: string;
    unit: string;
    color?: string;
  }[];
  /** 分析结论（AI 生成） */
  conclusion?: string;
}

/** 导航标签 */
export type CircuitSimTab = 'info' | 'schematic' | 'components' | 'analysis' | 'netlist';

// ============================================================
// API 请求 / 响应
// ============================================================

export interface CircuitSimGenerateRequest {
  prompt: string;
}

export interface CircuitSimGenerateResponse {
  success: boolean;
  project?: CircuitSimProject;
  error?: string;
}

export interface CircuitSimModifyRequest {
  message: string;
  mode?: CircuitSimMode;
}

export interface CircuitSimModifyResponse {
  success: boolean;
  message: string;
  changes?: string[];
  project?: CircuitSimProject;
  suggestions?: ChatSuggestion[];
}

export interface CircuitSimChatRequest {
  message: string;
  messages?: { role: string; text: string }[];
}

export interface CircuitSimChatResponse {
  success: boolean;
  reply: string;
  suggestions?: ChatSuggestion[];
}
