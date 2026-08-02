#!/usr/bin/env node

/**
 * kill-port.js — 跨平台端口清理脚本（双模：CLI 调用 / require 导入）
 *
 * Windows: netstat + taskkill
 * Linux/macOS: lsof + kill -9
 */

const { execSync } = require('child_process');
const os = require('os');

function killPort(port) {
  const isWin = os.platform() === 'win32';
  const killed = [];

  try {
    if (isWin) {
      const stdout = execSync(`netstat -ano | findstr :${port}`, {
        encoding: 'utf8',
        timeout: 5000,
      });
      const pids = new Set();
      for (const line of stdout.split('\n')) {
        const parts = line.trim().split(/\s+/);
        const pid = parts[4];
        if (pid && pid !== '0') pids.add(pid);
      }
      for (const pid of pids) {
        try {
          execSync(`taskkill /PID ${pid} /F`, { timeout: 3000 });
          killed.push(pid);
        } catch { /* 进程可能已经结束 */ }
      }
    } else {
      try {
        const stdout = execSync(`lsof -ti:${port} 2>/dev/null`, {
          encoding: 'utf8',
          timeout: 5000,
        });
        const pids = stdout.trim().split('\n').filter(Boolean);
        if (pids.length > 0) {
          execSync(`kill -9 ${pids.join(' ')}`, { timeout: 3000 });
          killed.push(...pids);
        }
      } catch { /* lsof 无匹配 */ }
    }
  } catch { /* netstat/lsof 超时或无匹配 */ }

  return killed;
}

// CLI 模式
if (require.main === module) {
  const ports = process.argv.slice(2).length > 0 ? process.argv.slice(2) : ['3001'];
  for (const p of ports) {
    const killed = killPort(p);
    if (killed.length > 0) {
      console.log(`[kill-port] Port ${p}: killed PIDs ${killed.join(', ')}`);
    }
  }
}

module.exports = { killPort };