// ============================================================
// Industrial Design Collaboration Platform — 独立数据类型
// 与 HardwareForge 主项目类型解耦，避免污染 shared/types.ts
// ============================================================

/** 工业设计项目 */
export interface IndustrialProject {
  id: string;
  title: string;
  description: string;
  createdAt: string;
  prompt?: string;
  generatedDescription?: string;
  tags?: string[];
  dimensions?: {
    width: number;
    height: number;
    depth: number;
  };
  info: IndustrialInfo;
  parts: IndustrialPart[];
  wiring: IndustrialWiring;
  mech: IndustrialMech;
  instructions: IndustrialInstruction[];
  tools?: string[];
  estimatedTime?: string;
  costSummary: IndustrialCostSummary;
}

/** 项目概览信息 */
export interface IndustrialInfo {
  summary: string;
  thumbnail: string;
  features: string[];
}

/** 零件条目 */
export interface IndustrialPart {
  id: string;
  name: string;
  qty: number;
  unitPrice: number;
  totalPrice: number;
  category: 'Electrical' | 'Mechanical';
  datasheet?: string;
  sources?: string[];
  added?: boolean;
}

/** 成本汇总 */
export interface IndustrialCostSummary {
  electricalCount: number;
  electricalCost: number;
  mechanicalCount: number;
  mechanicalCost: number;
  grandTotal: number;
}

/** 布线连接 */
export interface IndustrialWiring {
  components: { id: string; name: string; type: string; x: number; y: number }[];
  connections: { from: string; to: string; color: string }[];
}

/** 3D 机械布局（与 MechPanel 兼容） */
export interface IndustrialMech {
  components: {
    id: string;
    name: string;
    width: number;
    height: number;
    depth: number;
    position: { x: number; y: number; z: number };
    color?: string;
  }[];
  enclosure: { width: number; height: number; depth: number } | null;
}

/** 说明书步骤 */
export interface IndustrialInstruction {
  stepNumber: number;
  title: string;
  description: string;
  duration?: string;
  warnings?: string[];
}

/** 导航标签类型 */
export type IndustrialTab = 'info' | 'parts' | 'wiring' | 'mech' | 'instructions';

// ============================================================
// Phase 1 — 修改消息模型（仅保留工业设计特有类型）
// ============================================================

/** 修改请求体（客户端 → 服务端） */
export interface ModificationRequest {
  message: string;
  mode?: '轻量版' | '标准版' | '专业版';
}

/** 修改结果（服务端 → 客户端） */
export interface ModificationResult {
  success: boolean;
  message: string;
  changes?: string[];
  project?: any;   // 更新后的完整项目数据（由调用方 map）
  newVersionCreated?: boolean;
  suggestions?: import('./types').ChatSuggestion[];
}

/** 聊天响应（服务端 → 客户端） */
export interface ChatResponse {
  success: boolean;
  reply: string;
  suggestions?: import('./types').ChatSuggestion[];
}
