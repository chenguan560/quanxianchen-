import express from 'express';
import helmet from 'helmet';
import cors from 'cors';
import dotenv from 'dotenv';
import path from 'path';
import fs from 'fs';
import { fileURLToPath } from 'url';

import generateRoutes from './routes/generate.js';
import projectsRoutes from './routes/projects.js';
import versionsRoutes from './routes/versions.js';
import chatRoutes from './routes/chat.js';
import settingsRoutes from './routes/settings.js';
import exportRoutes from './routes/export.js';
import circuitsimRoutes from './routes/circuitsim.js';
import authRoutes from './routes/auth.js';
import scrapeRoutes from './routes/scrape.js';
import imageProxyRoutes from './routes/image-proxy.js';
import partsRoutes from './routes/parts.js';
import { globalLimiter, authLimiter } from './middleware/rateLimiter.js';
import { auditLog } from './utils/audit-logger.js';
import { requireAuth } from './middleware/auth.js';

dotenv.config();

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const app = express();
const PORT = parseInt(process.env.PORT || '3001', 10);
const HOST = process.env.HOST || '0.0.0.0';

// =====================
//  启动前准备
// =====================

// 确保 data 目录存在（Render/Railway 的持久卷挂载点）
const DATA_DIR = path.join(__dirname, 'data');
if (!fs.existsSync(DATA_DIR)) {
  fs.mkdirSync(DATA_DIR, { recursive: true });
  console.log(`[HardwareForge] Created data directory: ${DATA_DIR}`);
}

// =====================
//  Middleware
// =====================

app.use(helmet({
  crossOriginResourcePolicy: { policy: 'cross-origin' },
  contentSecurityPolicy: {
    directives: {
      // drei Text (troika-three-text) 的排版在 blob worker 中执行，且 worker 内部还需
      // importScripts(blob:) 加载排版代码（受 script-src 约束）：
      //  - worker-src/child-src: 放行 blob worker 创建
      //  - script-src: 追加 'blob:' 放行 worker 内 importScripts(blob)
      // 三者缺一都会导致 3D 部件视图标签文字不渲染。
      ...helmet.contentSecurityPolicy.getDefaultDirectives(),
      'worker-src': ["'self'", 'blob:'],
      'child-src': ["'self'", 'blob:'],
      'script-src': ["'self'", 'blob:'],
    },
  },
}));
app.use(cors({
  origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : ['http://localhost:3001'],
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  maxAge: 86400,
}));
// 请求体解析上限统一为 10MB（AI 对话历史、项目保存等大 JSON 场景）
// 超出时 body-parser 抛出 PayloadTooLargeError（status=413），由下方错误中间件转为友好提示
const BODY_LIMIT = '10mb';
app.use(express.json({ limit: BODY_LIMIT }));
app.use(express.urlencoded({ extended: true, limit: BODY_LIMIT }));

// 全局限流 + 代理信任（部署在 Nginx/Railway/Render 后时获取真实 IP）
app.set('trust proxy', 1);
app.use(globalLimiter);

// =====================
//  健康检查（部署平台需要）
// =====================

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

// =====================
//  API 路由（需要认证）
// =====================

app.use('/api/generate', requireAuth, generateRoutes);
app.use('/api/settings', requireAuth, settingsRoutes);
app.use('/api/circuitsim', requireAuth, circuitsimRoutes);
app.use('/api/scrape', requireAuth, scrapeRoutes);
app.use('/api/image-proxy', imageProxyRoutes);

// =====================
//  API 路由（无需认证）
// =====================

app.use('/api/auth', authLimiter, authRoutes);
app.use('/api/projects', projectsRoutes);
app.use('/api/projects', versionsRoutes);
app.use('/api/projects', chatRoutes);
app.use('/api/projects', exportRoutes);
app.use('/api/parts', partsRoutes);

// =====================
//  静态文件服务（仅在非分离部署模式下启用）
// =====================

const clientDist = path.join(__dirname, '..', 'client', 'dist');
const SPLIT_DEPLOY = process.env.SPLIT_DEPLOY === 'true';

if (!SPLIT_DEPLOY && fs.existsSync(clientDist)) {
  app.use(express.static(clientDist));
  app.get('*', (_req, res) => {
    res.sendFile(path.join(clientDist, 'index.html'));
  });
}

// =====================
//  全局错误中间件 — 兜底：确保永远不返回空响应体
// =====================

app.use((err: Error, _req: express.Request, res: express.Response, _next: express.NextFunction) => {
  console.error('[HardwareForge] Unhandled error:', err);
  const status = (err as any).status || (err as any).statusCode || 500;
  if (!res.headersSent) {
    // 请求体超过 10MB 上限 → 413 友好提示
    // 生产环境不暴露内部错误细节（详情已输出到日志）；非生产环境保留 err.message 便于调试
    const isProd = process.env.NODE_ENV === 'production';
    const error =
      status === 413
        ? '请求体超过 10MB 上限，请精简内容后重试'
        : (isProd ? '服务器内部错误' : (err.message || 'Internal Server Error'));
    res.status(status).json({
      error,
      success: false,
    });
  }
});

// =====================
//  启动服务器（含 EADDRINUSE 自动恢复 + 退避）
// =====================

const { execSync } = await import('child_process');
const { platform } = await import('os');

function killPort(port: number) {
  const isWin = platform() === 'win32';
  try {
    if (isWin) {
      const stdout = execSync(`netstat -ano | findstr :${port}`, {
        encoding: 'utf8', timeout: 5000,
      });
      const pids = new Set<string>();
      for (const line of stdout.split('\n')) {
        const parts = line.trim().split(/\s+/);
        const pid = parts[4];
        if (pid && pid !== '0') pids.add(pid);
      }
      for (const pid of pids) {
        try { execSync(`taskkill /PID ${pid} /F`, { timeout: 3000 }); } catch {}
      }
    } else {
      try {
        const stdout = execSync(`lsof -ti:${port} 2>/dev/null`, {
          encoding: 'utf8', timeout: 5000,
        });
        const pids = stdout.trim().split('\n').filter(Boolean);
        if (pids.length > 0) execSync(`kill -9 ${pids.join(' ')}`, { timeout: 3000 });
      } catch {}
    }
  } catch {}
}

function printBanner(host: string, port: number) {
  const divider = '='.repeat(56);
  const isDev = process.env.NODE_ENV !== 'production';
  const frontendLine = isDev
    ? `  🌐  前端入口（vite 代理 /api → 本端口）:  http://localhost:3001`
    : `  🌐  http://${host}:${port}`;
  console.log(`\n${divider}`);
  console.log(`  🔩  HardwareForge  Server`);
  console.log(`  📡  http://${host}:${port}`);
  console.log(`  🔗  http://${host}:${port}/api`);
  console.log(frontendLine);
  console.log(`  📁  ${DATA_DIR}`);
  console.log(`${divider}\n`);
}

function startServer(attempt = 1): void {
  const server = app.listen(PORT, HOST, () => {
    if (attempt === 1) {
      printBanner(HOST, PORT);
    } else {
      console.log(`[HardwareForge] Recovered on attempt ${attempt} — http://${HOST}:${PORT}`);
    }

    auditLog({
      timestamp: new Date().toISOString(),
      action: 'SETTINGS_CHANGE',
      result: 'SUCCESS',
      detail: 'Server started',
    });
  });

  server.on('error', (err: NodeJS.ErrnoException) => {
    if (err.code === 'EADDRINUSE' && attempt <= 3) {
      const delay = Math.min(1000 * Math.pow(2, attempt - 1), 4000);
      console.warn(
        `[HardwareForge] Port ${PORT} occupied (attempt ${attempt}/3), ` +
        `killing occupant and retrying in ${delay}ms...`
      );
      killPort(PORT);
      setTimeout(() => startServer(attempt + 1), delay);
    } else {
      console.error(`[HardwareForge] Fatal: ${err.message}`);
      process.exit(1);
    }
  });
}

startServer();

// 优雅退出
process.on('SIGTERM', () => {
  console.log('[HardwareForge] SIGTERM received, shutting down gracefully...');
  process.exit(0);
});
