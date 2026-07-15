# Cloudflare Pages 部署指南
#
# 前置条件：
#   1. 代码已推送到 GitHub
#   2. 有 Cloudflare 账号 (https://dash.cloudflare.com)
#
# =====================
#  路线 A (推荐): 前端 → Cloudflare Pages，后端 → Render
# =====================
#
# 1. 登录 Cloudflare Dashboard → Workers & Pages → 创建
# 2. 选择 "Pages" 选项卡 → "连接到 Git"
# 3. 授权 GitHub → 选择 hardwareforge 仓库
# 4. 构建配置：
#    - 框架预设: Vite
#    - 构建命令: npm run build
#    - 输出目录: client/dist
#    - 环境变量:
#      - SPLIT_DEPLOY = true
# 5. 点击 "保存并部署"
# 6. 部署成功后，在 Pages 项目 → 自定义域名 → 添加你的域名
#
# 7. 更新前端 API 地址（指向 Render 后端）：
#    在 Cloudflare Pages → 环境变量中添加:
#    - VITE_API_BASE = https://your-app.onrender.com/api
#    （注意：前端 api.ts 中用 /api 相对路径，原设计是 SPA + 同域代理）
#    Cloudflare Pages 和 Render 是跨域的，需要：
#    a. 在 api.ts 中让 API_BASE 可被环境变量覆盖，或
#    b. 在 Cloudflare Pages 添加 Rewrite 规则代理 /api 到 Render
#
# =====================
#  路线 B (纯 Cloudflare): 全面迁移到 Workers + D1
# =====================
#
# 需要的工作量较大（1-2天重构）：
#   1. 将 Express 路由改为 Cloudflare Workers (使用 Hono 或 itty-router)
#   2. 将 JSON 文件存储迁移到 Cloudflare D1 (SQLite) 或 KV
#   3. 将文件导出改为基于 Response 的流式输出
#   4. 适配环境差异（fs → D1/KV, helmet → 手动 CSP）
#   5. 部署: wrangler deploy
#   6. 前端继续由 Pages 托管，后端由 Worker 处理 API
#   7. 使用同一个 Cloudflare 域名通过路由规则区分静态和 API
#
# =====================
#  补充: Cloudflare Tunnel（可选）
# =====================
# 如果你不想暴露服务器端口，也可以用 Cloudflare Tunnel 将 Render
# 后端通过 Cloudflare 反向代理，但这不是部署，只是网络层接入。

