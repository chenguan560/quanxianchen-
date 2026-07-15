// ============================================================
// HardwareForge 共享类型定义 —— 唯一数据源
// Server 与 Client 均从本文件导出，禁止各自维护独立副本。
// ============================================================

// ===== Auth =====
export interface AuthUser {
  id: string;
  username: string;
  email: string;
  avatar?: string;
  createdAt: string;
}

export interface AuthResponse {
  success: boolean;
  token?: string;
  user?: AuthUser;
  error?: string;
}

export interface MeResponse {
  success: boolean;
  user?: AuthUser;
  error?: string;
}

// ===== Info =====
export interface ProjectInfo {
  summary: string;
  features: string[];
  components: string[];
  complexity: 'beginner' | 'intermediate' | 'advanced';
}

// ===== BOM =====

/** 供应商价格源 */
export interface PriceSource {
  supplier: 'digikey' | 'octopart' | 'mouser' | 'lcsc' | 'snapeda' | 'other';
  partNumber: string;
  price: number;
  currency: string;
  url: string;
  inStock: boolean;
  moq: number;
  updatedAt: string;
}

export interface BOMItem {
  id: string;
  name: string;
  quantity: number;
  category: string;
  price: number;
  purchaseLinks: string[];
  notes: string;
  /** 来自各供应商的实时/缓存价格（API 抓取后填充） */
  priceSources?: PriceSource[];
  /** 数据手册链接 */
  datasheetUrls?: string[];
  /** 3D 模型链接（Step/STL） */
  model3dUrl?: string;
}

export interface BOM {
  items: BOMItem[];
  totalCost: number;
}

// ===== Wiring =====
export interface WiringPin {
  label: string;
  x: number;
  y: number;
}

export interface WiringComponent {
  id: string;
  name: string;
  type: string;
  pins: WiringPin[];
  width: number;
  height: number;
}

export interface WiringConnection {
  from: string;
  to: string;
  type: 'wire' | 'power' | 'gnd' | 'signal';
  color: string;
}

export interface Wiring {
  components: WiringComponent[];
  connections: WiringConnection[];
}

// ===== Mech =====
export interface MechComponent {
  id: string;
  name: string;
  width: number;
  height: number;
  depth: number;
  position: { x: number; y: number; z: number };
  color?: string;
}

export interface Mech {
  components: MechComponent[];
  enclosure: { width: number; height: number; depth: number } | null;
}

// ===== Instructions =====
export interface InstructionStep {
  stepNumber: number;
  title: string;
  description: string;
  duration?: string;
  warnings?: string[];
}

export interface Instructions {
  steps: InstructionStep[];
  tools: string[];
  estimatedTime: string;
}

// ===== Part (alternatives) =====
export interface AlternativePart {
  forComponent: string;
  alternatives: { name: string; price: number; notes: string }[];
}

export interface Part {
  alternativeComponents: AlternativePart[];
}

// ===== PCB Layout =====
export interface PCBComponent {
  id: string;
  name: string;
  package: string;
  x: number;
  y: number;
  rotation: number;
  width: number;
  height: number;
  layer: 'top' | 'bottom';
}

export interface PCBTrace {
  from: string;
  to: string;
  layer: 'top' | 'bottom';
  width: number;
  color?: string;
}

export interface PCBLayout {
  width: number;
  height: number;
  layers: number;
  components: PCBComponent[];
  traces: PCBTrace[];
}

// ===== Firmware / Reference Code =====
export interface CodeFile {
  filename: string;
  language: string;
  content: string;
  description: string;
}

export interface Firmware {
  platform: string;
  language: string;
  files: CodeFile[];
  libraries?: string[];
  setupGuide?: string;
  // Legacy compatibility fields (used in export templates)
  mcu?: string;
  code?: string;
}

// ===== 版本系统 =====
export interface ProjectVersion {
  versionId: string;
  versionLabel: string;
  createdAt: string;
  prompt: string;
  parentVersionId: string | null;
  // === NEW FIELDS START ===
  /** 本次版本变更的人类可读描述（如 "将外壳厚度调整为 18mm"） */
  modificationDescription?: string;
  /** 本次版本影响的模块列表（如 ['mech', 'bom']） */
  affectedModules?: string[];
  // === NEW FIELDS END ===
  info: ProjectInfo;
  bom: BOM;
  wiring: Wiring;
  mech: Mech;
  instructions: Instructions;
  part: Part;
  pcb?: PCBLayout;
  firmware?: Firmware;
}

// ===== Full Project（含版本信息） =====
export interface HardwareProject {
  id: string;
  title: string;
  prompt: string;
  createdAt: string;
  currentVersionIndex: number;
  versions: ProjectVersion[];
  info: ProjectInfo;
  bom: BOM;
  wiring: Wiring;
  mech: Mech;
  instructions: Instructions;
  part: Part;
  pcb?: PCBLayout;
  firmware?: Firmware;
}

// ===== API Request =====
export interface GenerateRequest {
  prompt: string;
}

// ===== API Response（通用包装） =====
export interface GenerateResponse {
  success: boolean;
  project?: HardwareProject;
  error?: string;
}

export interface ProjectResponse {
  success: boolean;
  project?: HardwareProject;
  error?: string;
}

export interface ProjectsListResponse {
  success: boolean;
  projects: {
    id: string;
    title: string;
    prompt: string;
    createdAt: string;
    versionCount: number;
    currentVersionLabel: string;
  }[];
}

export interface ProjectVersionSummary {
  versionId: string;
  versionLabel: string;
  createdAt: string;
  prompt: string;
  parentVersionId: string | null;
  isCurrent: boolean;
  /** 本次版本变更的人类可读描述 */
  modificationDescription?: string;
  /** 本次版本影响的模块列表 */
  affectedModules?: string[];
}

export interface VersionListResponse {
  success: boolean;
  versions: ProjectVersionSummary[];
  error?: string;
}

// ===== 版本快照/回退/分叉 =====

// 版本快照/回退请求
export interface VersionSnapshotRequest {
  label?: string;
}

// 版本回退响应
export interface VersionRollbackResponse {
  success: boolean;
  project: HardwareProject;
  rolledBackTo: string;  // versionId
  newVersionId: string;   // 回退后创建的新版本 ID
  error?: string;
}

// 分叉请求
export interface VersionForkRequest {
  fromVersionId: string;
  newLabel?: string;
  prompt?: string;
}

// 修改请求（增强版）
export interface ModifyRequest {
  message: string;
  mode?: '轻量版' | '标准版' | '专业版';
}

export interface ModifyResponse {
  success: boolean;
  message: string;
  changes: string[];
  project: HardwareProject;
  newVersionCreated?: boolean;
  suggestions?: ChatSuggestion[];
}

export interface VersionDiffResponse {
  success: boolean;
  diff: Record<string, { from: any; to: any }>;
  from: { versionId: string; versionLabel: string };
  to: { versionId: string; versionLabel: string };
  error?: string;
}

// ===== Settings =====
export interface AppSettings {
  /** OpenAI API 配置 */
  openaiApiKey: string;
  openaiBaseUrl: string;
  /** 主用模型（兼容旧版，默认 flash） */
  openaiModel: string;
  /** 备用模型（pro） */
  openaiModelPro: string;
  openaiMaxTokens: number;
  openaiTemperature: number;

  /** UI 调试配置 */
  debugMode: boolean;
  showPanelBorders: boolean;
  showGridOverlay: boolean;
  enablePerformanceMonitor: boolean;

  /** 通用配置 */
  theme: 'dark' | 'light';
  autoSaveEnabled: boolean;
}

export interface SettingsResponse {
  success: boolean;
  settings: AppSettings;
  error?: string;
}

export interface SettingsUpdatePayload {
  openaiApiKey?: string;
  openaiBaseUrl?: string;
  openaiModel?: string;
  openaiModelPro?: string;
  openaiMaxTokens?: number;
  openaiTemperature?: number;
  debugMode?: boolean;
  showPanelBorders?: boolean;
  showGridOverlay?: boolean;
  enablePerformanceMonitor?: boolean;
  theme?: 'dark' | 'light';
  autoSaveEnabled?: boolean;
}

// ===== 聊天相关类型 =====
export interface ChatMessage {
  id: string;
  role: 'ai' | 'user';
  text: string;
  timestamp: string;
}

export interface ChatSuggestion {
  id: string;
  text: string;
  category?: 'dimension' | 'bom' | 'wiring' | 'mech' | 'pcb' | 'firmware' | 'general';
  autoApply?: boolean;
}
