#!/usr/bin/env node

/**
 * kill-port.js — 跨平台端口清理脚本（双模：CLI 调用 / require 导入）
 *
 * Windows: netstat + taskkill
 * Linux/macOS: lsof + kill -9
 */

const { execSync } = require('child_process');
const os = require('os');

/**
 * 校验端口号合法性，防止命令注入（port 会被拼入 shell 命令）。
 * 返回 true 表示合法，否则打印错误并返回 false。
 */
function isValidPort(port) {
  if (typeof port === 'number') {
    return Number.isInteger(port) && port >= 1 && port <= 65535;
  }
  if (typeof port === 'string' && /^\d+$/.test(port)) {
    const n = Number(port);
    return Number.isInteger(n) && n >= 1 && n <= 65535;
  }
  return false;
}

function killPort(port) {
  if (!isValidPort(port)) {
    console.error(`[kill-port] Invalid port: ${port}（必须是 1-65535 的整数）`);
    return [];
  }
  const isWin = os.platform() === 'win32';
  const killed = [];
  const portNum = Number(port);

  try {
    if (isWin) {
      let stdout;
      try {
        stdout = execSync(`netstat -ano | findstr :${portNum}`, {
          encoding: 'utf8',
          timeout: 5000,
        });
      } catch (err) {
        // netstat 失败（命令不存在/超时）与无匹配需要区分，前者应提示而非静默
        if (err && typeof err === 'object' && err.signal === 'SIGTERM') {
          console.error(`[kill-port] netstat timed out for port ${portNum}`);
        } else if (err && typeof err === 'object' && err.status == null) {
          console.error(`[kill-port] netstat failed: ${err.message || err}`);
        }
        return killed;
      }
      const pids = new Set();
      // 仅匹配本地地址列（第 2 列）的精确端口，避免 `:30010` 之类子串
      // 以及 Foreign Address 为 `xxx:3001` 的「本机连接远程端口」连接行被误杀
      const portSuffix = `:${portNum}`;
      for (const line of stdout.split('\n')) {
        const parts = line.trim().split(/\s+/);
        if (parts.length < 5) continue;
        const localAddr = parts[1];
        if (!localAddr.endsWith(portSuffix)) continue;
        const pid = parts[4];
        if (pid && pid !== '0') pids.add(pid);
      }
      for (const pid of pids) {
        try {
          execSync(`taskkill /PID ${pid} /F`, { timeout: 3000 });
          killed.push(pid);
        } catch (err) {
          console.warn(`[kill-port] Failed to kill PID ${pid}: ${err?.message || err}`);
        }
      }
    } else {
      let stdout;
      try {
        stdout = execSync(`lsof -ti:${portNum} 2>/dev/null`, {
          encoding: 'utf8',
          timeout: 5000,
        });
      } catch (err) {
        if (err && typeof err === 'object' && err.signal === 'SIGTERM') {
          console.error(`[kill-port] lsof timed out for port ${portNum}`);
        } else if (err && typeof err === 'object' && err.status == null) {
          console.error(`[kill-port] lsof failed: ${err.message || err}`);
        }
        // lsof 退出码 1 表示无匹配，属正常情况，不提示
        return killed;
      }
      const pids = stdout.trim().split('\n').filter(Boolean);
      if (pids.length > 0) {
        try {
          execSync(`kill -9 ${pids.join(' ')}`, { timeout: 3000 });
          killed.push(...pids);
        } catch (err) {
          console.error(`[kill-port] Failed to kill PIDs ${pids.join(', ')}: ${err?.message || err}`);
        }
      }
    }
  } catch (err) {
    console.error(`[kill-port] Unexpected error: ${err?.message || err}`);
  }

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
