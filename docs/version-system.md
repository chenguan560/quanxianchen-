# HardwareForge 版本系统

## 概述

HardwareForge 的版本系统借鉴了 Git 的设计思想，为硬件项目提供完整的版本历史管理。每次对项目的修改都会创建一个**不可变的历史快照**，用户可以随时查看、对比、回退或分叉任意历史版本。

---

## 核心概念

### 1. 项目 (HardwareProject)

每个项目包含：
- **`id`** — UUID v4，也是磁盘上的文件名
- **`title`** — 项目标题
- **`prompt`** — 初始生成提示词
- **`createdAt`** — 创建时间
- **`versions[]`** — 版本列表（按时间顺序排列）
- **`currentVersionIndex`** — 当前工作版本在列表中的索引
- **顶层字段** (`info`, `bom`, `wiring`, `mech`, `instructions`, `part`, `pcb`, `firmware`) — 始终与 `versions[currentVersionIndex]` 保持同步

### 2. 版本 (ProjectVersion)

每个版本是不可变的数据快照，包含：

| 字段 | 类型 | 说明 |
|------|------|------|
| `versionId` | `string` | UUID v4，全局唯一 |
| `versionLabel` | `string` | 用户可读的标签，如 `v1.0`、`v2.0` |
| `createdAt` | `string` | ISO 8601 时间戳 |
| `prompt` | `string` | 创建此版本时使用的 AI prompt |
| `parentVersionId` | `string\|null` | 父版本 ID（第一个版本为 `null`） |
| `modificationDescription` | `string` | 人类可读的变更描述（由 AI 自动生成） |
| `affectedModules` | `string[]` | 本次变更影响到的模块列表（如 `["mech", "bom"]`） |
| `info`, `bom`, `wiring`, `mech`, `instructions`, `part` | (各模块类型) | 完整数据快照 |
| `pcb?` | `PCBLayout` | PCB 布局数据（可选） |
| `firmware?` | `Firmware` | 固件/代码数据（可选） |

### 3. 数据模块

一个项目的完整数据由以下模块组成，每个版本均包含全部模块的独立快照：

| 模块 | 类型 | 说明 |
|------|------|------|
| `info` | `ProjectInfo` | 项目摘要、功能列表、组件列表、复杂度 |
| `bom` | `BOM` | 物料清单（带价格和购买链接） |
| `wiring` | `Wiring` | 接线图（组件、引脚、连接） |
| `mech` | `Mech` | 机械结构（外壳尺寸、组件位置） |
| `instructions` | `Instructions` | 组装说明（分步指导） |
| `part` | `Part` | 替代零件选项 |
| `pcb` | `PCBLayout`（可选） | PCB 布局设计 |
| `firmware` | `Firmware`（可选） | 参考代码/固件 |

---

## 版本生命周期

```
v1.0 (初始) ──→ v2.0 (修改) ──→ v3.0 (修改)
                    │
                    └──→ v2.1 (从 v2.0 分叉) ──→ ...
                                    │
                                    └──→ v4.0 (回退到 v1.0 后再修改)
```

- **每个版本都是不可变的** — 创建后不会修改
- **版本之间通过 `parentVersionId` 形成有向无环图（DAG）**
- **`currentVersionIndex`** 指向当前"工作版本"，用户看到的所有数据都是该版本的快照
- 修改操作会**创建新版本**并推进 `currentVersionIndex`

---

## 关键操作

### 创建项目 (`POST /api/generate`)

1. 生成 UUID、设定标题和时间戳
2. 构建初始版本（v1.0），包含 AI 返回的全套模块数据
3. `currentVersionIndex = 0`
4. 同步顶层字段
5. 持久化到磁盘

### 修改项目 (`POST /api/projects/:id/modify`)

1. 读取当前项目，定位 `currentVersionIndex`
2. 将当前版本数据作为上下文发送给 AI
3. AI 返回修改后的各模块数据
4. **创建新版本**（`versionId` 新生成，`parentVersionId` 指向当前版本）
5. AI 自动填充 `modificationDescription` 和 `affectedModules`
6. `currentVersionIndex` 指向新版本
7. 同步顶层字段并持久化

### 创建快照 (`POST /api/projects/:id/versions`)

不修改数据，单纯将当前版本数据复制为新版本作为备份点。适合做重大修改前的手动存档。

### 回退 (`POST /api/projects/:id/versions/rollback`)

1. 找到目标版本
2. 将目标版本的所有模块数据深拷贝
3. **创建新版本**（`parentVersionId` 指向目标版本，而非当前版本）
4. 新版本成为 `currentVersionIndex`
5. **历史不会丢失** — 回退本质是"基于旧数据创建新版本"

### 分叉 (`POST /api/projects/:id/versions/fork`)

1. 找到源版本
2. 将源版本数据深拷贝为新版本
3. 新版本的 `parentVersionId` 指向源版本
4. 适用于"尝试不同的设计方向"

### 版本对比 (`POST /api/projects/:id/versions/diff`)

对两个版本的各模块进行逐字段 deep compare，返回差异结构：

```json
{
  "模块名": {
    "from": { /* 旧值 */ },
    "to":   { /* 新值 */ }
  }
}
```

只包含有差异的模块。`pcb` 和 `firmware` 在双方均不存在时跳过。

---

## 数据流

### 读路径

```
GET /api/projects/:id
       ↓
readProject(id)
       ↓
从磁盘读取 JSON → migrateProject(迁移到最新格式)
       ↓
返回 HardwareProject（顶层字段即 currentVersion）
```

### 写路径

```
PATCH/POST → 修改数据
       ↓
createNewVersion(project, data)
       ↓
1. 深拷贝当前版本数据
2. 应用修改
3. 生成新 UUID 和 versionLabel
4. 设置 parentVersionId
5. push 到 project.versions
6. currentVersionIndex = 最新
7. syncTopLevelFields(project)
8. saveProject(project) → 写入磁盘
```

### 同步机制

`syncTopLevelFields()` 确保项目的顶层字段始终与当前版本一致：

```typescript
project.info = project.versions[currentVersionIndex].info;
project.bom  = project.versions[currentVersionIndex].bom;
// ... 其余模块同理
```

---

## 安全与校验

### UUID 校验（防路径穿越）

- `readProject()` 和 `saveProject()` 均使用正则校验 UUID v4 格式
- 非 UUID 格式直接返回 `null` 或抛出异常
- 杜绝 `../../../etc/passwd` 等路径穿越攻击

### 数据版本迁移

- `migrateProject()` 在每次读取时自动执行
- 确保旧格式项目能被平滑升级到最新结构
- 新增字段会获得默认值

---

## 存储结构

```
server/data/
  ├── {project-id}.json    # 每个项目一个文件
  └── ...
```

每个 JSON 文件包含完整的 `HardwareProject` 对象（所有版本及当前状态）。

---

## 前端集成要点

1. **当前工作数据** — 直接使用 `project.info`、`project.bom` 等顶层字段，无需关心版本
2. **版本历史** — 通过 `versionList` API 获取摘要，展示时间线
3. **回退/对比** — 通过版本 API 完成，前端只需传递 `versionId`
4. **修改操作** — 发送修改请求后，用返回的最新 `project` 替换整个状态
5. **不可变性** — 所有历史版本只读，不要尝试修改 `versions[]` 中的已有条目

---

## 常见问题

**Q: 修改后旧版本会丢失吗？**  
A: 不会。每次修改都创建新版本，旧版本永久保留在 `versions[]` 中。

**Q: 回退和撤销有什么区别？**  
A: 回退是创建包含旧数据的新版本，历史不丢失；撤销会丢失历史。HardwareForge 使用回退模式。

**Q: 版本数量会无限增长吗？**  
A: 当前不做限制。每个版本都是完整快照（非增量存储），可按需添加定期清理策略。

**Q: 一个项目最多支持多少次修改？**  
A: 无硬性限制。所有版本存储在单个 JSON 文件中，受磁盘空间和单次读写性能限制。
