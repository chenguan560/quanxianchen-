// ============================================================
// HardwareForge 共享类型定义 —— 唯一数据源
// Server 与 Client 均从本文件导出，禁止各自维护独立副本。
// ============================================================

import type { IndustrialMechComponent, IndustrialMech } from './industrial-types';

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
  /** 零件图片 URL */
  imageUrl?: string;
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

/** 有效的接线图组件类型列表（统一约束，防止类型失控） */
export const WIRING_COMPONENT_TYPES = ['sensor', 'actuator', 'display', 'module', 'generic'] as const;
export type WiringComponentType = typeof WIRING_COMPONENT_TYPES[number];

/** 将任意字符串 normalize 为合法的组件类型，未知类型回退为 'module' */
export function normalizeWiringType(raw: string): WiringComponentType {
  if ((WIRING_COMPONENT_TYPES as readonly string[]).includes(raw)) return raw as WiringComponentType;
  return 'module';
}

export interface WiringComponent {
  id: string;
  name: string;
  /** 组件类型，由 WiringComponentType 统一约束，构造时用 normalizeWiringType 归一化 */
  type: WiringComponentType;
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

// ===== Mech (re-exported from industrial-types for unified 3D layout) =====
export type MechComponent = IndustrialMechComponent;
export type Mech = IndustrialMech;

// ===== Instructions =====
export interface InstructionStep {
  stepNumber: number;
  title: string;
  description: string;
  duration?: string;
  warnings?: string[];
  /** 该步骤的示意图片 URL */
  imageUrl?: string;
}

export interface Instructions {
  steps: InstructionStep[];
  tools: string[];
  estimatedTime: string;
}

// ===== Part (alternatives) =====
export interface AlternativePart {
  forComponent: string;
  alternatives: { name: string; price: number; notes: string; imageUrl?: string }[];
}

export interface Part {
  alternativeComponents: AlternativePart[];
  /** 项目中引用的零部件数据源（用于文档/聊天上下文） */
  sources?: PartSource[];
}

// ===== 多平台零部件数据源 =====
export interface PartSource {
  platform: 'amazon' | 'ebay' | 'baishitong' | 'taobao' | '1688' | 'digikey' | 'mouser' | 'lcsc' | 'other';
  title: string;
  price: number;
  currency: string;
  url: string;
  imageUrl?: string;
  /** 关键规格参数（如 "M3 x 6mm", "100pcs", "A2 Stainless"） */
  specs?: Record<string, string>;
  rating?: number;
  reviewCount?: number;
  inStock: boolean;
  category: string;
  brand?: string;
  /** 平台 SKU/ASIN */
  sku?: string;
  moq?: number;
  /** 数据抓取/更新时间 */
  updatedAt?: string;
}

export interface PartSearchResponse {
  success: boolean;
  query: string;
  results: PartSource[];
  /** 数据来源: 实时抓取/本地兜底/缓存 */
  source: 'live' | 'fallback' | 'cache';
  error?: string;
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

// ===== 项目核心模块（版本快照与完整项目共用） =====
export interface ProjectModules {
  info: ProjectInfo;
  bom: BOM;
  wiring: Wiring;
  mech: Mech;
  instructions: Instructions;
  part: Part;
}

// ===== Full Project（含版本信息） =====
export interface HardwareProject extends ProjectModules {
  id: string;
  title: string;
  prompt: string;
  createdAt: string;
  currentVersionIndex: number;
  versions: ProjectVersion[];
  pcb?: PCBLayout;
  firmware?: Firmware;
  manufacturingDeploy?: ManufacturingDeploy;
  firmwareDeploy?: FirmwareDeploy;
  publish?: PublishInfo;
  devOps?: DevOpsDeploy;
  /** 3D 机械布局预览缩略数据（与 Mech 兼容，用于列表/卡片渲染） */
  mechPreview?: MechPreview;
}

// ===== API Request =====
export interface GenerateRequest {
  prompt: string;
}

// ===== API Response（通用包装） =====
export interface BaseProjectResponse {
  success: boolean;
  project?: HardwareProject;
  error?: string;
}

export interface GenerateResponse extends BaseProjectResponse {}

export interface ProjectResponse extends BaseProjectResponse {}

export interface ProjectListItem {
  id: string;
  title: string;
  prompt: string;
  createdAt: string;
  versionCount: number;
  currentVersionLabel: string;
  /** 社区画廊字段（仅公开项目返回） */
  coverImage?: string;
  tags?: string[];
  authorName?: string;
  isPublished?: boolean;
  visibility?: 'private' | 'public' | 'link-only';
  publishedAt?: string;
  /** 3D 机械布局预览缩略数据（用于列表卡片实时渲染） */
  mechPreview?: MechPreview;
}

/** 3D 机械布局预览缩略数据（轻量化，随列表接口下发） */
export interface MechPreview {
  components: {
    id: string;
    name: string;
    width: number;
    height: number;
    depth: number;
    position: { x: number; y: number; z: number };
    color?: string;
    imageUrl?: string;
  }[];
  enclosure: { width: number; height: number; depth: number } | null;
}

export interface ProjectsListResponse {
  success: boolean;
  projects: ProjectListItem[];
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

// ===== 修改模式（业务模式，单一来源） =====
/** 支持的修改模式，client 与 server 共用，禁止散落硬编码中文字面量 */
export const SIM_MODES = ['轻量版', '标准版', '专业版'] as const;
export type CircuitSimMode = typeof SIM_MODES[number];

// 修改请求（增强版）
export interface ModifyRequest {
  message: string;
  /** 修改模式，由 SIM_MODES 统一约束 */
  mode?: CircuitSimMode;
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
  diff: Record<string, { from: unknown; to: unknown }>;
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

// ===== Manufacturing Deploy（生产部署） =====
/** Gerber 文件条目 */
export interface GerberFile {
  filename: string;
  layer: string;        // e.g. "TopLayer", "BottomLayer", "SilkScreen"
  content: string;      // Base64 or text content
}

/** 元件贴装文件（CPL / Pick-and-Place） */
export interface CPLItem {
  reference: string;    // e.g. "R1", "C3"
  value: string;
  package: string;
  x: number;
  y: number;
  rotation: number;
  side: 'top' | 'bottom';
}

/** 工厂对接信息 */
export interface FactoryInfo {
  name: string;
  address?: string;
  contact?: string;
  preferred: boolean;
}

export interface ManufacturingDeploy {
  gerberFiles: GerberFile[];
  bomExportUrl?: string;
  cplItems: CPLItem[];
  panelization?: string;       // Panelization notes / V-cut info
  factories: FactoryInfo[];
  notes?: string;
}

// ===== Firmware Deploy（固件部署） =====
export interface FirmwareDeploy {
  hexUrl?: string;
  binUrl?: string;
  sourceUrl?: string;
  targetMCU: string;
  flashTool: string;
  flashToolUrl?: string;
  protocol: 'uart' | 'swd' | 'jtag' | 'spi' | 'ota' | 'other';
  baudRate?: number;
  otaConfig?: {
    serverUrl?: string;
    firmwareVersion: string;
    autoUpdate: boolean;
    updateMethod: 'http' | 'mqtt' | 'ble' | 'custom';
  };
  programmingAdapter?: string;
  notes?: string;
}

// ===== Publish（项目发布） =====
export interface PublishInfo {
  publicUrl?: string;
  isPublished: boolean;
  publishedAt?: string;
  visibility: 'private' | 'public' | 'link-only';
  exportFormats: string[];    // e.g. ["pdf", "html", "markdown", "zip"]
  license?: string;
  archiveUrl?: string;
  versionTag?: string;
  /** 社区画廊封面图 URL */
  coverImage?: string;
  /** 社区搜索/筛选标签 */
  tags?: string[];
  /** 发布者显示名 */
  authorName?: string;
}

// ===== DevOps Deploy（DevOps 部署配置） =====
export interface DevOpsDeploy {
  containerImage?: string;
  containerTag?: string;
  dockerfileUrl?: string;
  ciConfigUrl?: string;
  ciPlatform?: 'github-actions' | 'gitlab-ci' | 'jenkins' | 'other';
  environmentVariables: { key: string; value: string; secret: boolean }[];
  deployTargets: {
    name: string;
    type: 'kubernetes' | 'docker' | 'serverless' | 'vps' | 'edge';
    url?: string;
    region?: string;
  }[];
  healthCheckEndpoint?: string;
  notes?: string;
}

// ===== Amazon 紧固件爬取 =====
export interface AmazonThreadResult {
  title: string;
  price: number;
  currency: string;
  url: string;
  imageUrl?: string;
  rating?: number;
  reviewCount?: number;
  inStock: boolean;
  category: string;
  brand?: string;
  asin?: string;
}

export interface AmazonSearchResponse {
  success: boolean;
  query: string;
  results: AmazonThreadResult[];
  source: 'live' | 'fallback';
  error?: string;
}

export interface AmazonCategoriesResponse {
  success: boolean;
  categories: string[];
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
