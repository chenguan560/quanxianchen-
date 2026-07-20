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
}));
app.use(cors({
  origin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : ['http://localhost:3001', 'http://localhost:5173'],
  methods: ['GET', 'POST', 'PUT', 'PATCH', 'DELETE'],
  maxAge: 86400,
}));
app.use(express.json({ limit: '5mb' }));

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
//  启动服务器
// =====================

app.listen(PORT, HOST, () => {
  console.log(`[HardwareForge] Server running at http://${HOST}:${PORT}`);
  console.log(`[HardwareForge] API at http://${HOST}:${PORT}/api`);
  console.log(`[HardwareForge] Data directory: ${DATA_DIR}`);

  auditLog({
    timestamp: new Date().toISOString(),
    action: 'SETTINGS_CHANGE',
    result: 'SUCCESS',
    detail: 'Server started',
  });
});

// 优雅退出
process.on('SIGTERM', () => {
  console.log('[HardwareForge] SIGTERM received, shutting down gracefully...');
  process.exit(0);
});
