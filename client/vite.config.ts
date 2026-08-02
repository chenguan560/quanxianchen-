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
    emptyOutDir: true,
  },
});
