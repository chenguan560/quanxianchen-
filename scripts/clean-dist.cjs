#!/usr/bin/env node

/**
 * clean-dist.cjs — 构建前清理 client/dist（跨平台）。
 *
 * 注意：本机实测 node 的 fs.rmSync 递归删除 client/dist 会进程级异常退出
 * （退出码 127，且发生在用户态 try/catch 无法捕获的层面），vite 自带
 * emptyDir 同样依赖 fs 删除，故在 vite.config.ts 中已关闭。
 * 因此这里不调用 fs 删除，而是交由平台原生命令完成：
 *   win32    -> cmd /c rd /s /q
 *   其他平台 -> rm -rf
 */

const { spawnSync } = require('node:child_process');
const path = require('node:path');

const distDir = path.resolve(__dirname, '..', 'client', 'dist');

function removeDir() {
  const args =
    process.platform === 'win32'
      ? ['/c', 'rd', '/s', '/q', distDir]
      : ['-rf', distDir];
  const cmd = process.platform === 'win32' ? 'cmd' : 'rm';

  const res = spawnSync(cmd, args, {
    stdio: ['ignore', 'pipe', 'pipe'],
    shell: false,
  });

  if (res.error) {
    throw res.error;
  }
  return res.status;
}

try {
  const status = removeDir();
  if (status === 0) {
    console.log(`[clean-dist] removed ${distDir}`);
  } else {
    console.warn(`[clean-dist] warn: exit ${status}, dist may be incomplete`);
  }
} catch (err) {
  // 清理失败只残留旧产物，不阻断 vite 构建
  console.warn(`[clean-dist] warn: failed to remove ${distDir}: ${err.message}`);
}