import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import path from 'path';

export default defineConfig({
  root: 'client',
  plugins: [react()],
  resolve: {
    alias: {
      '@': path.resolve(__dirname, 'src'),
    },
  },
  server: {
    // 统一默认端口 3001：开发时前端入口 = http://localhost:3001（vite 代理 /api → 3101）
    port: 3001,
    proxy: {
      '/api': {
        // dev 模式下后端内部端口为 3101（见 package.json dev:server），
        // 生产模式由 server 在 3001 直接托管前端，不经过本代理
        target: process.env.VITE_DEV_API || 'http://localhost:3101',
        changeOrigin: true,
      },
    },
  },
  build: {
    outDir: 'dist',
    // 预清理由 scripts/clean-dist.cjs 在调用 vite 前完成（跨平台；本机 node fs 删除在该目录会异常退出，
    // vite 自带 emptyDir 依赖 fs 删除，故关闭后以脚本清空）
    emptyOutDir: false,
    // chunk 体积告警阈值 1000kB（3D 仿真 chunk 含 three.js，749KB 属预期，提升阈值避免误报）
    chunkSizeWarningLimit: 1000,
    rollupOptions: {
      output: {
        manualChunks(id) {
          if (!id.includes('node_modules')) return undefined;
          if (id.includes('three') || id.includes('@react-three')) return 'chunk-3d';
          if (id.includes('i18next') || id.includes('react-i18next')) return 'chunk-i18n';
          if (id.includes('@xyflow')) return 'chunk-flow';
          if (id.includes('react') || id.includes('react-dom') || id.includes('scheduler')) return 'chunk-react';
          return undefined;
        },
      },
    },
  },
});
