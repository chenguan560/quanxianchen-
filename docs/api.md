# HardwareForge API 文档

## 基础信息

- **Base URL:** `http://localhost:3001/api`
- **Content-Type:** `application/json`
- **CORS 源:** 默认允许 `http://localhost:3001`

---

## 健康检查

### `GET /api/health`

返回服务器运行状态。

**响应:**

```json
{ "status": "ok", "timestamp": "2026-01-01T00:00:00.000Z" }
```

---

## 项目 CRUD

### `GET /api/projects`

获取项目列表（摘要信息，不含完整版本数据）。

**查询参数:**

| 参数     | 类型     | 说明                         |
| -------- | -------- | ---------------------------- |
| `search` | `string` | 按标题模糊匹配（大小写不敏感） |
| `sort`   | `string` | 排序字段：`createdAt`（默认）或 `title` |

**响应:**

```json
{
  "success": true,
  "projects": [
    {
      "id": "uuid",
      "title": "项目标题",
      "prompt": "创建提示词",
      "createdAt": "ISO 时间戳",
      "versionCount": 3,
      "currentVersionLabel": "v3.0"
    }
  ]
}
```

---

### `GET /api/projects/:id`

获取完整项目数据（含所有版本及当前快照）。

**响应:**

```json
{
  "success": true,
  "project": { /* HardwareProject */ }
}
```

---

### `PATCH /api/projects/:id/title`

更新项目标题。

**请求体:**

```json
{ "title": "新标题" }
```

**限流:** `projectWriteLimiter`

---

### `DELETE /api/projects/:id`

删除项目文件。

---

## 项目生成

### `POST /api/generate`

基于 prompt 创建新项目（生成第一个版本）。

**请求体:**

```json
{ "prompt": "描述你的硬件项目" }
```

**响应:** 完整的 `HardwareProject`，包含初始版本。

---

### `POST /api/projects/:id/modify`

基于当前版本进行迭代修改，自动创建新版本。

**请求体:**

```json
{
  "message": "修改描述",
  "mode": "轻量版 | 标准版 | 专业版"
}
```

**响应:** 包含 `newVersionCreated: true`、`changes` 列表、`suggestions` 和建议消息。

---

## 版本管理

### `GET /api/projects/:id/versions`

获取项目的所有版本摘要列表。

**响应:**

```json
{
  "success": true,
  "versions": [
    {
      "versionId": "uuid",
      "versionLabel": "v1.0",
      "createdAt": "ISO 时间戳",
      "prompt": "创建提示词",
      "parentVersionId": null,
      "isCurrent": true,
      "modificationDescription": "初始版本",
      "affectedModules": ["info", "bom", "wiring", "mech", "instructions", "part"]
    }
  ]
}
```

---

### `POST /api/projects/:id/versions`

创建空白快照版本（不修改内容，仅创建副本作为备份点）。

**请求体:**

```json
{ "label": "my-snapshot" }
```

`label` 可选，不传则自动生成 `v{num}.0`。

---

### `POST /api/projects/:id/versions/rollback`

回退到指定版本（创建一个包含目标版本数据的新版本，历史不丢失）。

**请求体:**

```json
{ "versionId": "目标版本ID" }
```

**响应:**

```json
{
  "success": true,
  "project": { /* 完整项目 */ },
  "rolledBackTo": "目标版本ID",
  "newVersionId": "新创建的版本ID"
}
```

---

### `POST /api/projects/:id/versions/diff`

对比两个版本的差异。

**请求体:**

```json
{
  "fromVersionId": "版本A",
  "toVersionId": "版本B"
}
```

**响应:**

```json
{
  "success": true,
  "diff": {
    "info": { "from": { ... }, "to": { ... } },
    "bom": { "from": { ... }, "to": { ... } }
  },
  "from": { "versionId": "...", "versionLabel": "v1.0" },
  "to": { "versionId": "...", "versionLabel": "v2.0" }
}
```

对比的模块包括：`info`、`bom`、`wiring`、`mech`、`instructions`、`part`、`pcb`、`firmware`。

---

### `POST /api/projects/:id/versions/fork`

从指定版本分叉出一个新项目（目前保留在同一项目内作为新版本）。

**请求体:**

```json
{
  "fromVersionId": "源版本ID",
  "newLabel": "v2-fork",
  "prompt": "分叉原因描述"
}
```

---

## 项目内对话（修改上下文）

### `GET /api/projects/:id/chat/history`

获取当前项目的对话历史。

**响应:**

```json
{
  "success": true,
  "messages": [ /* ChatMessage[] */ ]
}
```

---

### `POST /api/projects/:id/chat`

向对话发送消息，触发 AI 回复。AI 回复可附带项目修改建议。

**请求体:**

```json
{ "message": "用户消息" }
```

---

### `DELETE /api/projects/:id/chat/history`

清空当前项目的对话历史。

---

## 导出

### `GET /api/projects/:id/export/html`

导出为 HTML 文档（含 Bootstrap 样式）。

### `GET /api/projects/:id/export/markdown`

导出为 Markdown 文档。

### `GET /api/projects/:id/export/json`

导出为 JSON 数据文件。

---

## 设置

### `GET /api/settings`

获取当前设置（API Key 已脱敏）。

### `PUT /api/settings`

更新设置。

---

## 爬虫采集

### `GET /api/scrape/health`

Firecrawl 采集通道健康检查（需登录）。未配置 API key 时三项均为 `false`，不发任何网络请求。

**响应:**

```json
{ "enabled": false, "configured": false, "reachable": false }
```

### `GET /api/scrape/amazon-threads`

搜索 Amazon 紧固件（需登录）。

**查询参数:**

| 参数       | 类型     | 说明                 |
| ---------- | -------- | -------------------- |
| `q`        | `string` | 搜索关键词（必填）   |
| `category` | `string` | 分类过滤（可选）     |
| `limit`    | `number` | 结果数量（默认 20）  |

### `POST /api/scrape/crawler/tools/:name`

调用内置爬虫工具（自研 Scrapy-mcp 通道，需登录）。请求体为工具参数对象，未注册的工具返回 404。

| 工具名           | 说明                                   |
| ---------------- | -------------------------------------- |
| `crawl`          | 抓取单页（CSS/XPath 提取或全文）       |
| `scrape_page`    | 按内置 spider 模板抓取商品页           |
| `search_and_crawl` | 搜索引擎检索后抓取结果页             |
| `extract_schema` | 提取页面 JSON-LD / OpenGraph 结构化数据 |
| `list_spiders`   | 列出可用 spider（无参数）              |

**示例（crawl）:**

```json
{
  "url": "https://example.com/product",
  "selector": "h1.title",
  "selectorType": "css",
  "format": "json"
}
```

**响应:** `{ "ok": true, "content": "...", "data": { ... } }`，失败时 `ok` 为 `false` 且 HTTP 400。

---

## 通用响应格式

- **成功:** `{ "success": true, ...data }`
- **失败:** `{ "success": false, "error": "错误信息" }`
- **限流 (429):** `{ "success": false, "error": "Too many requests, please try again later." }`
