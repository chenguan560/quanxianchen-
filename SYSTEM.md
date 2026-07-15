# HardwareForge 系统架构文档

> 最后更新：2026-07-14
> 本文档描述整个项目的架构、目录结构、数据流和关键设计决策。

---

## 一、项目概述

HardwareForge 是一个基于 AI 的硬件设计协作平台，用户通过自然语言描述硬件项目，AI 自动生成完整的硬件设计规格（BOM、布线图、机械结构、PCB 布局、固件等），并支持通过对话进行迭代修改。

项目包含三个独立子系统：

| 子系统 | 路由前缀 | 说明 |
|--------|----------|------|
| **主项目 (HardwareForge)** | `/api/projects` | 核心硬件设计生成、修改、版本管理 |
| **工业设计协作平台** | `/api/industrial` | 工业设计专用的精简项目类型 |
| **电路仿真 (CircuitSim)** | `/api/circuitsim` | 电路仿真项目生成与仿真分析 |

---

## 二、目录结构

```
E:\crow5项目(第二版)/
├── package.json              # 根 package（monorepo 风格，单一 package）
├── tsconfig.json
├── SYSTEM.md                 # ← 本文档
├── server/                   # 后端 — Express + TypeScript
│   ├── index.ts              # 入口：Express app 初始化、CORS、路由挂载
│   ├── types.ts              # 仅 re-export shared/types
│   ├── settings.json         # 运行时配置（AI Keys、模型选择等）
│   ├── routes/               # 路由层
│   │   ├── generate.ts       # POST /api/generate — 生成新项目
│   │   ├── projects.ts       # GET/POST/DELETE /api/projects[/:id] — 项目 CRUD
│   │   ├── versions.ts       # 版本管理：列表/创建/修改/快照/回退/分叉/切换/差异
│   │   ├── chat.ts           # POST /api/projects/:id/chat — 对话式设计助手
│   │   ├── export.ts         # GET /api/projects/:id/export — 导出 JSON/HTML/Markdown
│   │   ├── settings.ts       # GET/PUT /api/settings — 配置管理
│   │   ├── industrial.ts     # 工业设计项目路由
│   │   ├── circuitsim-generate.ts  # CircuitSim 生成
│   │   ├── circuitsim-chat.ts      # CircuitSim 聊天
│   │   ├── circuitsim-modify.ts    # CircuitSim 修改
│   │   └── circuitsim-analysis.ts  # CircuitSim 仿真分析
│   ├── services/             # 业务逻辑层
│   │   ├── ai.ts             # 核心 AI 服务：generateProject / modifyProject + demo 回退
│   │   ├── circuitsim-ai.ts  # CircuitSim AI 生成/对话/修改服务
│   │   └── industrial-ai.ts  # 工业设计 AI 服务（规则引擎 + demo）
│   ├── middleware/           # Express 中间件
│   │   ├── validate.ts       # Zod schema 校验中间件
│   │   └── rateLimiter.ts    # 速率限制（全局 / 写入 / 生成 / 设置）
│   ├── validation/           # Zod 校验 schema 定义
│   │   └── schemas.ts        # 所有路由的 body 校验规则
│   ├── utils/                # 工具函数
│   │   ├── project-helpers.ts # 项目数据读写、版本创建、顶层字段同步
│   │   ├── migration.ts      # 旧格式 → 新格式（版本化）迁移
│   │   ├── audit-logger.ts   # 审计日志（JSONL 追加写入）
│   │   └── debug-routes.ts   # 调试路由（仅开发环境）
│   └── logs/                 # 审计日志存储目录（自动创建）
│       └── audit.log
├── client/                   # 前端 — React + Vite
│   ├── vite.config.ts
│   ├── index.html
│   ├── public/
│   └── src/
│       ├── main.tsx          # React 入口
│       ├── App.tsx           # 路由定义
│       ├── api.ts            # 所有 API 调用封装
│       ├── types.ts          # re-export shared/types + circuitsim-types + industrial-types
│       ├── App.css           # 全局样式
│       ├── i18n.ts           # 国际化配置
│       ├── pages/            # 页面组件
│       │   ├── Home.tsx              # 首页：生成、历史列表
│       │   ├── Projects.tsx          # 项目列表页
│       │   ├── ProjectView.tsx       # 项目详情页（主项目）
│       │   ├── Settings.tsx          # 设置页
│       │   ├── IndustrialPage.tsx    # 工业设计项目页
│       │   └── CircuitSimPage.tsx    # 电路仿真项目页
│       ├── components/       # UI 组件
│       │   ├── Header.tsx
│       │   ├── ErrorBoundary.tsx
│       │   ├── Toast.tsx
│       │   ├── InfoPanel.tsx
│       │   ├── BOMPanel.tsx
│       │   ├── WiringPanel.tsx
│       │   ├── MechPanel.tsx
│       │   ├── PCBPanel.tsx
│       │   ├── FirmwarePanel.tsx
│       │   ├── FirmwareAndPCBPanel.tsx
│       │   ├── InstructionsPanel.tsx
│       │   ├── PartPanel.tsx
│       │   ├── VersionSwitcher.tsx
│       │   ├── ChatPanel.tsx
│       │   ├── GenerationProgress.tsx
│       │   ├── projectView/
│       │   │   └── EditableTitle.tsx
│       │   ├── industrial/
│       │   │   ├── IndustrialInfoPanel.tsx
│       │   │   ├── IndustrialPartsPanel.tsx
│       │   │   ├── IndustrialWiringPanel.tsx
│       │   │   ├── IndustrialMechPanel.tsx
│       │   │   ├── IndustrialInstructionsPanel.tsx
│       │   │   └── IndustrialChatPanel.tsx
│       │   └── circuitsim/
│       │       ├── CircuitSimNavbar.tsx
│       │       ├── CircuitSimChatPanel.tsx
│       │       ├── InfoTab.tsx
│       │       ├── SchematicTab.tsx
│       │       ├── ComponentsTab.tsx
│       │       ├── AnalysisTab.tsx
│       │       └── NetlistTab.tsx
│       └── hooks/            # 自定义 hooks
│           └── ...
└── shared/                   # 前后端共享类型（唯一数据源）
    ├── types.ts              # 主项目类型：HardwareProject, ProjectVersion, BOM 等
    ├── circuitsim-types.ts   # CircuitSim 独立类型
    └── industrial-types.ts   # 工业设计独立类型
```

---

## 三、后端架构

### 3.1 技术栈

- **运行时**: Node.js 20+ (TypeScript via tsx)
- **框架**: Express 4.21
- **校验**: Zod 3.25
- **AI SDK**: OpenAI SDK (兼容 OpenAI / DeepSeek / Moonshot / Anthropic)
- **存储**: 本地 JSON 文件 (无数据库依赖)

### 3.2 路由概览

#### 主项目 (HardwareForge)

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/generate` | 根据 prompt 生成新项目 |
| GET | `/api/projects` | 列出所有项目 |
| POST | `/api/projects` | 手动创建空项目 |
| GET | `/api/projects/:id` | 获取单个项目 |
| DELETE | `/api/projects/:id` | 删除项目 |
| PATCH | `/api/projects/:id/title` | 更新项目标题 |
| POST | `/api/projects/:id/chat` | 对话式设计助手 |
| GET | `/api/projects/:id/export` | 导出项目 (json/html/markdown) |
| GET | `/api/projects/:id/versions` | 版本列表 |
| POST | `/api/projects/:id/versions` | 创建新版本 |
| POST | `/api/projects/:id/modify` | AI + 规则引擎修改项目 |
| POST | `/api/projects/:id/versions/:vid/switch` | 切换当前版本 |
| GET | `/api/projects/:id/versions/:vid/diff` | 版本差异比较 |
| POST | `/api/projects/:id/snapshot` | 创建版本快照 |
| POST | `/api/projects/:id/rollback` | 回退到指定版本 |
| POST | `/api/projects/:id/fork` | 从指定版本分叉 |

#### 设置

| 方法 | 路径 | 说明 |
|------|------|------|
| GET | `/api/settings` | 获取设置（API Key 脱敏） |
| PUT | `/api/settings` | 更新设置 |

#### 工业设计

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/industrial/generate` | 生成工业设计项目 |
| GET | `/api/industrial/projects` | 列表 |
| GET | `/api/industrial/projects/:id` | 详情 |
| POST | `/api/industrial/projects/:id/modify` | 修改 |
| POST | `/api/industrial/projects/:id/chat` | 聊天 |

#### CircuitSim

| 方法 | 路径 | 说明 |
|------|------|------|
| POST | `/api/circuitsim/generate` | 生成电路仿真项目 |
| GET | `/api/circuitsim/projects` | 列表 |
| GET | `/api/circuitsim/projects/:id` | 详情 |
| POST | `/api/circuitsim/projects/:id/chat` | 聊天对话 |
| POST | `/api/circuitsim/projects/:id/modify` | 修改仿真 |
| POST | `/api/circuitsim/projects/:id/analysis` | 运行仿真分析 |

### 3.3 数据流

#### 生成流程 (generate)

```
用户输入 prompt
  → POST /api/generate
    → validate(generateSchema)
    → ai.generateProject(prompt)
      → sanitizeInput(prompt)          # 防注入清洗
      → getRuntimeConfig()             # 读取 settings.json → .env
      → 有 API Key? → OpenAI chat.completions → JSON parse
      → 无 API Key? → generateDemoProject()  # 返回硬编码 demo 数据
    → 包装为 HardwareProject 格式
    → project-helpers.saveProject()
    → auditLog('PROJECT_CREATE')
    → 返回完整 project 给前端
```

#### 修改流程 (modify)

```
用户输入修改指令
  → POST /api/projects/:id/modify
    → validate(modifySchema)
    → cloneCurrentVersionData(project)   # 深拷贝当前版本数据
    → 尝试 ai.modifyProject(currentData, instruction)
      → 有 API Key? → OpenAI 调用（传入完整项目 JSON + 修改指令）
      → 无 API Key? → 返回 null
    → 如果 AI 返回 null → 规则引擎
      → 关键字匹配（厚度/充电/成本等）→ 局部修改
      → 未匹配 → 返回建议列表
    → 如果 AI 有返回 → 计算 affectedModules（diff 对比）
    → createNewVersion(project, modifiedData, ...)  # 创建新版本
    → saveProject()
    → auditLog('AI_MODIFY')
    → 返回更新后的 project
```

#### 版本管理数据模型

```
HardwareProject {
  id, title, prompt, createdAt,
  currentVersionIndex: number,        # 指向 versions 数组的当前版本
  versions: ProjectVersion[],         # 所有版本
  info, bom, wiring, mech,           # 顶层字段 = 当前版本的副本
  instructions, part, pcb, firmware
}

ProjectVersion {
  versionId: string (UUID),
  versionLabel: string,
  createdAt: string,
  prompt: string,                     # 创建/修改时的指令
  parentVersionId: string | null,     # 父版本 ID（形成版本树）
  modificationDescription?: string,    # 变更描述
  affectedModules?: string[],          # 变更涉及的模块
  info, bom, wiring, mech,            # 完整项目数据快照
  instructions, part, pcb, firmware
}
```

关键规则：
- 顶层字段（`project.info/bom/wiring/...`）始终与 `versions[currentVersionIndex]` 保持同步
- `syncTopLevelFields()` 在每次切换版本、创建版本后调用
- `cloneCurrentVersionData()` 用于深拷贝当前版本数据供修改

### 3.4 AI 服务设计

**`services/ai.ts`**：
- `generateProject(prompt)` — 生成新项目，支持 AI/ demo 双模式
- `modifyProject(currentProject, instruction, mode?)` — 基于现有项目修改
- 配置读取优先级：`settings.json` → `.env` → 默认值
- 系统提示词中包含 `Prompt Injection Guard` 安全指令
- `sanitizeInput()` 清洗输入：拦截注入关键词、移除代码块、截断超长内容

**`services/circuitsim-ai.ts`**：
- 独立于主 AI 服务，使用专属 system prompt
- 生成结构化 JSON：info / schematic / components / analysis / netlist
- 分析数据包含 DC、AC、瞬态仿真等类型
- 使用 `response_format: { type: 'json_object' }` 确保 JSON 输出

### 3.5 安全机制

1. **Prompt 注入防护**（双重）：
   - System prompt 中的指令防护（告诉 AI 忽略用户越权指令）
   - `sanitizeInput()` 服务端清洗（正则匹配 + 代码块移除 + 长度截断）

2. **API Key 安全**：
   - settings 接口返回时始终脱敏（`********`）
   - 更新时如果传 `********` 保留原值

3. **SSRF 防护**：
   - Base URL 仅允许白名单域名（api.openai.com, api.deepseek.com 等）
   - 强制 HTTPS 协议

4. **速率限制** (express-rate-limit)：
   - 全局限制：100 req/15min
   - 写入操作：20 req/15min
   - AI 生成：5 req/15min
   - 设置接口：10 req/15min

5. **审计日志**：
   - 所有敏感操作写入 `logs/audit.log`（JSONL 格式）
   - 记录操作类型、时间戳、结果、资源 ID、详情

### 3.6 数据存储

项目存储在 `server/projects/` 目录下，每个项目一个 JSON 文件：
```
server/projects/<projectId>.json
```

文件包含完整的 `HardwareProject` 结构（含所有版本快照）。

---

## 四、前端架构

### 4.1 技术栈

- **框架**: React 18.3
- **路由**: React Router v6
- **构建**: Vite 5.4
- **国际化**: i18next + react-i18next
- **3D 渲染**: Three.js + @react-three/fiber + @react-three/drei
- **API 通信**: 原生 fetch（无 axios）

### 4.2 页面路由

| 路由 | 页面 | 说明 |
|------|------|------|
| `/` | Home | 生成新项目 + 最近项目列表 |
| `/projects` | Projects | 所有项目列表 |
| `/project/:id` | ProjectView | 主项目详情（info/BOM/wiring/mech/PCB/固件/版本） |
| `/settings` | Settings | API 配置、UI 配置 |
| `/industrial/:projectId` | IndustrialPage | 工业设计项目详情 |
| `/circuitsim/:projectId` | CircuitSimPage | 电路仿真项目详情 |

### 4.3 核心组件

- **ChatPanel / CircuitSimChatPanel / IndustrialChatPanel** — 对话面板，支持消息列表 + 建议按钮
- **VersionSwitcher** — 版本切换器，支持版本列表、切换、快照、回退、差异对比
- **InfoPanel / BOMPanel / WiringPanel / MechPanel / PCBPanel / FirmwarePanel** — 各模块展示面板
- **GenerationProgress** — 生成进度动画

### 4.4 API 层

所有 API 调用集中在 `client/src/api.ts`，统一处理请求构建、JSON 解析、错误处理。

---

## 五、共享类型系统

`shared/` 目录是类型定义的单一致数据源：

| 文件 | 用途 | 关键类型 |
|------|------|----------|
| `types.ts` | 主项目 | `HardwareProject`, `ProjectVersion`, `BOM`, `BOMItem`, `Wiring`, `Mech`, `PCBLayout`, `Firmware`, `ChatSuggestion`, `ModifyRequest/Response` |
| `circuitsim-types.ts` | 电路仿真 | `CircuitSimProject`, `CircuitSchematic`, `SchematicNode`, `SchematicWire`, `SimComponent`, `SimAnalysis` |
| `industrial-types.ts` | 工业设计 | `IndustrialProject`, `IndustrialPart`, `IndustrialWiring`, `IndustrialMech`, `ModificationRequest/Result`, `ChatResponse` |

`server/types.ts` 和 `client/src/types.ts` 都是简单的 re-export：
```
export * from '../shared/types';
```

---

## 六、关键设计决策

### 6.1 为什么用 JSON 文件存储而非数据库？

- 项目当前为 MVP/演示阶段，无用户系统和并发写需求
- JSON 文件便于调试、手动检查和直接编辑
- 每次写操作加载 → 修改 → 全量写回（适合小规模数据）
- 未来可迁移到 SQLite 或 PostgreSQL

### 6.2 为什么版本管理是全量快照而非 diff？

- AI 生成的项目数据各模块紧密耦合，增量 diff 容易产生不一致
- 全量快照在修改时提供完整上下文给 AI，生成质量更高
- 版本切换 O(1) — 只需切换 index + 同步顶层字段
- 当前项目数量和数据量较小，存储成本可接受

### 6.3 为什么主项目、工业设计、CircuitSim 三套独立类型？

- 三个子系统的数据结构差异较大（主项目有版本树、工业设计有成本汇总、CircuitSim 有仿真分析）
- 避免类型污染 — 各子系统独立演进
- 共享部分通过 `ChatSuggestion` 等交叉引用（使用 `import('./types').ChatSuggestion`）

### 6.4 规则引擎与 AI 的关系

- AI 修改优先：有 API Key 时始终尝试 AI 修改
- AI 失败/无 Key 时回退到规则引擎（基于关键字匹配的本地修改）
- 规则引擎当前支持：厚度修改、TYPE-C 添加、成本统计
- 规则引擎是兜底方案，确保无 AI Key 时功能仍然可用

---

## 七、配置说明

### 7.1 settings.json

```json
{
  "openaiApiKey": "sk-...",
  "openaiBaseUrl": "https://api.deepseek.com/v1",
  "openaiModel": "deepseek-v4-flash",
  "openaiModelPro": "deepseek-v4-pro",
  "openaiMaxTokens": 8192,
  "openaiTemperature": 0.7,
  "debugMode": false,
  "showPanelBorders": false,
  "showGridOverlay": false,
  "enablePerformanceMonitor": false,
  "theme": "dark",
  "autoSaveEnabled": true
}
```

### 7.2 .env 支持

```
OPENAI_API_KEY=sk-...
OPENAI_BASE_URL=https://api.deepseek.com/v1
OPENAI_MODEL=deepseek-chat
```

### 7.3 配置优先级

`settings.json` → `process.env` → 硬编码默认值

---

## 八、AI Models 策略

| 用途 | 默认模型 | 说明 |
|------|----------|------|
| 主项目生成/修改 | `deepseek-v4-flash` | 可通过 settings 更换 |
| 主项目 Pro 模式 | `deepseek-v4-pro` | 专业版使用更强大模型 |
| CircuitSim 生成 | `deepseek-chat` | 独立于主项目的配置 |

每个 AI 服务都有独立的 system prompt，包含：
- 角色定义（HardwareForge / HardwareForge CircuitSim）
- JSON 输出格式要求
- Prompt Injection Guard

---

## 九、开发指南

### 启动

```bash
npm run dev          # 同时启动 server + client
npm run dev:server   # 仅启动后端 (tsx watch)
npm run dev:client   # 仅启动前端 (vite)
npm run build        # 构建前端
npm run start        # 生产模式启动
```

### 添加新路由

1. 在 `shared/types.ts` 添加请求/响应类型（如果是新子系统则在对应文件添加）
2. 在 `server/validation/schemas.ts` 添加 Zod schema
3. 在 `server/routes/` 创建路由文件
4. 在 `server/index.ts` 挂载路由
5. 在 `client/src/api.ts` 添加 API 调用函数
6. 在 `client/src/pages/` 添加页面组件
7. 在 `client/src/App.tsx` 添加路由

### 添加新模块面板

1. 创建面板组件（如 `client/src/components/XxxPanel.tsx`）
2. 确保类型在 `shared/types.ts` 中定义
3. 在 `ProjectView.tsx` 中引入并渲染
4. 在版本 diff 逻辑中注册新字段

---

## 十、性能与限制

- **Prompt 最大长度**: 2000 字符（生成）/ 2000 字符（聊天）/ 5000 字符（CircuitSim）
- **AI 请求超时**: 120 秒
- **最大 tokens**: 默认 8192（可通过设置调整）
- **版本数量**: 无硬限制，但全量快照存储，建议定期清理
- **并发限制**: 速率限制中间件控制
