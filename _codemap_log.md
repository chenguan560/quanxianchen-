# CodeMap 记录（不提交 git）

## 2026-07-13 后端重构第二阶段完成

### 新建文件
| 文件 | 说明 |
|------|------|
| `server/middleware/rateLimiter.ts` | 全局限流 + 路由级别限流器 |
| `server/middleware/validate.ts` | 请求体校验中间件 |
| `server/utils/audit-logger.ts` | 审计日志写入 |
| `server/utils/migration.ts` | 数据迁移（旧项目 -> 新 schema） |
| `server/utils/project-helpers.ts` | 项目读取/保存/版本管理工具函数 |
| `server/validation/schemas.ts` | Zod 校验 schema |
| `server/services/ai.ts` | AI 请求封装，支持 SSE 流式输出和 Provider 切换 |
| `server/routes/chat.ts` | 对话/流式生成路由 |
| `server/routes/export.ts` | 导出路由 |
| `server/routes/generate.ts` | 生成路由 |
| `server/routes/projects.ts` | 项目 CRUD 路由 |
| `server/routes/settings.ts` | 设置路由 |
| `server/routes/versions.ts` | 版本管理路由 |
| `server/types.ts` | 全局类型定义 |

### 修改文件
| 文件 | 改动 |
|------|------|
| `server/index.ts` | 引入全局限流、proxy trust、审计日志、注册新路由 |
| `server/settings.json` | 默认 provider 改为 deepseek |

### 关键变更
- Express + TypeScript + ESM 后端，端口 3001
- 全局限流 100 req/15min，项目写操作 30 req/15min，AI 生成 20 req/min
- 审计日志写入 `server/data/audit.log`
- 数据迁移自动将旧结构（prompts/instructions flat 字段）迁移到新 schema
- 支持 Provider 切换：deepseek / openai / claude
- AI 调用支持流式 SSE 输出
