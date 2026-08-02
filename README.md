# HardwareForge

**硬件设计协作平台** — 支持 AI 驱动的项目生成、版本管理与多维度工业设计视图。

---

## 目录

- [技术栈](#技术栈)
- [项目结构](#项目结构)
- [快速开始](#快速开始)
- [API 文档](#api-文档)
- [核心概念](#核心概念)
  - [项目类型](#项目类型)
  - [版本系统](#版本系统)
  - [AI 集成](#ai-集成)
  - [Firecrawl 采集引擎（可选）](#firecrawl-采集引擎可选)
- [多语言支持](#多语言支持)
- [配置说明](#配置说明)

---

## 技术栈

| 层 | 技术 |
| --- | --- |
| **前端框架** | React 18 + TypeScript |
| **构建工具** | Vite |
| **路由** | react-router-dom |
| **3D 渲染** | Three.js (@react-three/fiber, @react-three/drei) |
| **国际化** | i18next + react-i18next |
| **后端** | Express.js + TypeScript |
| **运行时** | tsx (TypeScript 直接执行) |
| **存储** | 文件系统 JSON（`server/data/`） |
| **AI** | OpenAI 兼容 API（可配置 endpoint / model） |

---

## 项目结构

```
hardwareforge/
├── server/                          # Express.js 后端
│   ├── index.ts                     # 入口、中间件、静态文件托管
│   ├── routes/
│   │   ├── generate.ts              # POST /api/generate — AI 生成项目
│   │   ├── projects.ts              # 项目 CRUD + 版本管理 + 聊天/修改
│   │   └── settings.ts              # GET/PUT /api/settings
│   ├── services/
│   │   └── ai.ts                    # OpenAI 兼容 API 封装（生成/修改/聊天）
│   ├── utils/
│   │   └── migration.ts             # 项目数据结构迁移
│   ├── data/                        # JSON 文件数据库（.gitignore 中）
│   └── settings.json                # 服务器设置（.gitignore 中）
│
├── client/                          # React 前端
│   ├── index.html
│   ├── vite.config.ts
│   ├── tsconfig.json
│   └── src/
│       ├── main.tsx                 # 入口
│       ├── App.tsx                  # 路由 & 布局
│       ├── App.css
│       ├── api.ts                   # 所有后端 API 调用
│       ├── types.ts                 # 统一从 shared/ 导出
│       ├── pages/
│       │   ├── Home.tsx             # 首页 / 生成项目
│       │   ├── Projects.tsx         # 项目列表
│       │   ├── ProjectView.tsx      # 标准项目详情（BOM、布线、机械等）
│       │   ├── IndustrialPage.tsx   # 工业设计项目详情（独立界面）
│       │   └── Settings.tsx + .css  # 设置页面
│       ├── components/
│       │   ├── Header.tsx           # 顶部导航
│       │   ├── PromptInput.tsx      # 提示词输入框
│       │   ├── ErrorBoundary.tsx    # 错误边界
│       │   ├── VersionSwitcher.tsx  # 版本切换器
│       │   ├── InfoPanel.tsx        # 项目概览
│       │   ├── BOMPanel.tsx         # BOM 物料清单
│       │   ├── BOMTable.tsx         # BOM 表格视图
│       │   ├── WiringPanel.tsx      # 布线图（SVG 交互）
│       │   ├── MechPanel.tsx        # 3D 机械布局（React Three Fiber）
│       │   ├── InstructionsPanel.tsx # 装配说明
│       │   ├── PartPanel.tsx        # 替代零件
│       │   ├── PCBPanel.tsx         # PCB 布局
│       │   ├── FirmwarePanel.tsx    # 固件代码
│       │   ├── FirmwareAndPCBPanel.tsx # 固件+PCB 组合面板
│       │   ├── AssemblyInstructionsPanel.tsx # 装配说明
│       │   ├── AlternativePartsPanel.tsx # 替代零件面板
│       │   └── projectView/        # ProjectView 子组件
│       └── styles/
│           ├── industrial.css       # 工业设计页面样式
│           └── (App.css, Settings.css)
│
├── shared/                          # 前后端共享类型
│   ├── types.ts                     # 核心类型（HardwareProject, ProjectVersion 等）
│   └── industrial-types.ts          # 工业设计独立类型（IndustrialProject 等）
│
└── package.json                     # 根目录脚本
```

---

## 快速开始

### 前置条件

- Node.js >= 18
- npm >= 9

### 安装 & 启动

```bash
# 克隆后进入项目根目录
cd hardwareforge

# 安装所有依赖（server + client）
npm install

# 开发模式（同时启动 server 和 client）
npm run dev
```

`npm run dev` 会并行启动：
- **Client** (端口 3001，vite 前端入口) — `npm run dev:client`
- **Server** (内部端口 3101，由 vite 代理 `/api` 转发) — `npm run dev:server`

访问 **http://localhost:3001** 即可使用（前端与 API 统一在 3001，无需关心后端内部端口）。

### 其他脚本

```bash
npm run dev:server    # 仅启动后端
npm run dev:client    # 仅启动前端
npm run build         # 构建前端（输出到 client/dist）
npm run start         # 生产模式（server 托管前端静态文件）
```

### 配置 AI

首次使用时，需要进入设置页面（`http://localhost:3001/settings`）配置 API Key。支持自定义 endpoint 和模型（如 DeepSeek、OpenAI 等兼容 API）。

---

## API 文档

所有 API 路径以 `/api` 为前缀。

### 项目生成

| 方法 | 路径 | 说明 |
|------|------|------|
| `POST` | `/api/generate` | 根据提示词生成新项目 |

### 项目管理

| 方法 | 路径 | 说明 |
|------|------|------|
| `GET` | `/api/projects` | 获取项目列表（摘要） |
| `POST` | `/api/projects` | 创建新项目 |
| `GET` | `/api/projects/:id` | 获取项目详情 |
| `PATCH` | `/api/projects/:id/title` | 更新项目标题 |
| `DELETE` | `/api/projects/:id` | 删除项目 |

### 版本管理

| 方法 | 路径 | 说明 |
|------|------|------|
| `GET` | `/api/projects/:id/versions` | 获取版本列表 |
| `POST` | `/api/projects/:id/versions` | 从当前版本创建新版本 |
| `POST` | `/api/projects/:id/versions/:vid/switch` | 切换到指定版本 |
| `GET` | `/api/projects/:id/versions/:vid/diff` | 比较指定版本与当前版本的差异 |
| `POST` | `/api/projects/:id/snapshot` | 创建当前版本的快照 |
| `POST` | `/api/projects/:id/rollback` | 回退到指定版本（创建新版本） |
| `POST` | `/api/projects/:id/fork` | 从指定版本分叉 |

### AI 交互

| 方法 | 路径 | 说明 |
|------|------|------|
| `POST` | `/api/projects/:id/chat` | 发送聊天消息给 AI 助手 |
| `POST` | `/api/projects/:id/modify` | 发送修改指令，AI 执行并返回更新 |

### 导出 & 设置

| 方法 | 路径 | 说明 |
|------|------|------|
| `GET` | `/api/projects/:id/export?format=` | 导出项目（json / html / markdown） |
| `GET` | `/api/settings` | 获取设置（API Key 脱敏） |
| `PUT` | `/api/settings` | 更新设置 |

---

## 核心概念

### 项目类型

#### 标准硬件项目 (`HardwareProject`)

适用于通用硬件设计，包含以下模块：

| 模块 | 说明 |
|------|------|
| `info` | 项目概览、功能特性、复杂度 |
| `bom` | 物料清单（BOM），含价格与购买链接 |
| `wiring` | 布线图（元件 + 引脚 + 连接） |
| `mech` | 3D 机械布局（元件位置 + 外壳尺寸） |
| `instructions` | 装配说明步骤 |
| `part` | 替代零件推荐 |
| `pcb` | PCB 布局（元件 + 走线） |
| `firmware` | 固件代码（多文件、平台、库） |

数据通过 `ProjectVersion` 快照进行版本管理。项目视图为 `ProjectView`（统一面板布局）。

#### 工业设计项目 (`IndustrialProject`)

独立于主类型的工业设计场景，包含以下模块：

| 模块 | 说明 |
|------|------|
| `info` | 项目概览 + 缩略图 + 功能列表 |
| `parts` | 零件清单（电气/机械分类、单价/总价） |
| `wiring` | 布线连接（简化的坐标 + 连线） |
| `mech` | 机械布局（元件 + 3D 坐标） |
| `instructions` | 说明书步骤 |
| `costSummary` | 成本汇总（电气/机械数量与价格） |

数据以独立 JSON 文件存储（`data/industrial/`）。项目视图为 `IndustrialPage`（标签页布局）。

### 版本系统

每个 `HardwareProject` 包含一个版本数组 (`versions`) 和当前版本索引 (`currentVersionIndex`)。

- **创建版本** — 基于当前版本数据深拷贝，保存新的 `ProjectVersion`
- **切换版本** — 更新 `currentVersionIndex`，顶层字段同步为对应版本的数据
- **快照** — 为当前状态创建一个带标签的副本（不改变当前版本）
- **回退** — 基于旧版本数据创建新版本，保留回退记录
- **分叉** — 基于任意历史版本创建新分支版本，可附带新的修改提示词
- **比较** — 对比任意版本与当前版本的差异，按模块分组输出

所有版本修改都记录 `modificationDescription` 和 `affectedModules`，便于追溯变更历史。

### AI 集成

AI 服务通过 OpenAI 兼容 API 实现，支持以下能力：

1. **项目生成** — 根据自然语言描述生成完整的硬件项目结构
2. **项目修改** — 根据指令修改现有项目（支持轻量版 / 标准版 / 专业版模式）
3. **聊天助手** — 基于项目上下文的对话式 AI 辅助
4. **智能建议** — 在修改结果中附带可操作的后续建议

AI 配置（API Key、Base URL、Model、Temperature 等）通过设置页面管理，存储在 `server/settings.json`。

### Firecrawl 采集引擎（可选）

[Firecrawl](https://firecrawl.dev) 用于 JS 渲染页面的实时采集。**默认关闭**——不配置任何 firecrawl 环境变量时，系统行为与现状完全一致（现有直接抓取 + 本地兜底数据）。

**开启方式（三步）：**

1. 在 [firecrawl.dev](https://firecrawl.dev) 注册并获取 API Key；
2. 在 `.env` 中配置 `FIRECRAWL_ENABLED=true` 和 `FIRECRAWL_API_KEY=...`（完整变量清单见 `.env.example` 对应段落）；
3. 重启服务（`npm run dev` 或 `npm start`）。

**降级链：** firecrawl（JS 渲染）→ 现有 fetch+cheerio 直连 → 本地兜底数据；firecrawl 抓取成功时结果 `source` 为 `live`。

**自托管注意事项：**

- 官方 docker compose 全家桶（api + redis + playwright-service + worker）需要 Docker 与充足内存（建议 ≥4GB）；
- 无法运行在 Render 免费层 / Cloudflare Workers 等无 Docker 环境；
- 自托管对外提供服务需注意 AGPL-3.0 许可，使用云 API 可规避部署与许可问题。

**运行时验证：**

```bash
curl http://localhost:3001/api/scrape/health
```

返回采集引擎健康与启用状态（未启用时不影响现有采集功能）。

可配置变量（均在 `.env`，默认值见 `.env.example`）：`FIRECRAWL_ENABLED`（默认 false）、`FIRECRAWL_API_KEY`（启用必填）、`FIRECRAWL_API_URL`（默认云服务，自托管填 `http://localhost:3002`）、`FIRECRAWL_TIMEOUT_MS`（默认 20000）。

---

## 多语言支持

支持 5 种语言，通过 `i18next` 实现：

| 语言 | 代码 |
|------|------|
| 简体中文 | `zh-CN`（默认） |
| English | `en` |
| 日本語 | `ja` |
| 한국어 | `ko` |
| Nederlands | `nl` |

- 翻译文件位于 `client/src/i18n/locales/`
- 用户语言选择存储在 `localStorage`（key: `hardwareforge-lang`）
- `<html lang>` 属性随语言切换同步更新

---

## 配置说明

### 服务器设置 (`server/settings.json`)

```json
{
  "openaiApiKey": "sk-...",
  "openaiBaseUrl": "https://api.openai.com/v1",
  "openaiModel": "gpt-4",
  "openaiMaxTokens": 4096,
  "openaiTemperature": 0.7,
  "debugMode": false,
  "showPanelBorders": false,
  "showGridOverlay": false,
  "enablePerformanceMonitor": false,
  "theme": "dark",
  "autoSaveEnabled": true
}
```

- API Key 在 GET 响应中始终脱敏为 `********`
- PUT 请求传入 `********` 表示保留原 Key 不变
- 只允许白名单字段通过 API 更新

### 数据存储

- **项目文件**: `server/data/{projectId}.json`（标准项目）
- **工业设计文件**: `server/data/industrial/{projectId}.json`
- **设置文件**: `server/settings.json`
- 上述文件默认被 `.gitignore` 排除

### 迁移机制

`server/utils/migration.ts` 中的 `migrateProject()` 函数在每次读取项目时自动执行数据格式迁移，确保旧版本项目能够兼容当前代码结构。

---

## 开发说明

### 类型安全

- 所有数据类型定义位于 `shared/types.ts`，前后端通过 `import` 共享
- 工业设计相关类型位于 `shared/industrial-types.ts`，与主类型解耦
- `client/src/types.ts` 作为统一导出入口

### 后端路由

- 使用 Express `Router` 拆分模块
- 错误处理统一返回 `{ success: false, error: string }`

### 前端路由

- `/` — 首页（项目生成）
- `/projects` — 项目列表
- `/project/:id` — 项目详情
- `/settings` — 设置页面

### 设计系统

完整的色彩系统、排版、间距、交互模式等设计令牌详见 [DESIGN.md](./DESIGN.md)。

---

## License

MIT
