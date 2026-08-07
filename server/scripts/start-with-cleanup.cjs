#!/usr/bin/env node

/**
 * start-with-cleanup.cjs — 启动前自动释放端口 + 等待可用 + 启动 tsx
 *
 * 依赖 kill-port.cjs 提供的 killPort()，消除重复。
 */

const { spawn, execSync } = require('child_process');
const net = require('net');
const path = require('path');
const { killPort } = require('./kill-port.cjs');

// 支持 --port <n> 覆盖环境变量（跨平台，避免依赖 cross-env）。
// 解析后从参数中剔除，避免 --port 被透传给 index.ts；main() 复用该数组
const cliArgs = process.argv.slice(2);
const portIdx = cliArgs.indexOf('--port');
if (portIdx !== -1 && cliArgs[portIdx + 1]) {
  process.env.PORT = cliArgs[portIdx + 1];
  cliArgs.splice(portIdx, 2);
}
const PORT = parseInt(process.env.PORT || '3001', 10);
if (!Number.isInteger(PORT) || PORT < 1 || PORT > 65535) {
  console.error(`[cleanup] Invalid PORT: ${process.env.PORT}`);
  process.exit(1);
}
const HOST = process.env.HOST || '0.0.0.0';
const TIMEOUT_MS = 10000;

function waitForPort(port, host, timeoutMs) {
  return new Promise((resolve, reject) => {
    const start = Date.now();
    function check() {
      const server = net.createServer();
      server.once('error', () => {
        server.close();
        if (Date.now() - start > timeoutMs) {
          reject(new Error(`Timeout waiting for port ${port} to be free`));
        } else {
          setTimeout(check, 200);
        }
      });
      server.once('listening', () => {
        server.close();
        resolve();
      });
      server.listen(port, host);
    }
    check();
  });
}

async function main() {
  console.log(`[cleanup] Checking port ${PORT}...`);
  const killed = killPort(PORT);
  if (killed.length > 0) {
    console.log(`[cleanup] Killed PIDs on port ${PORT}: ${killed.join(', ')}`);
  }

  try {
    await waitForPort(PORT, HOST, TIMEOUT_MS);
    console.log(`[cleanup] Port ${PORT} is free, launching server...`);
  } catch (err) {
    console.error(`[cleanup] ${err.message}, force-killing and retrying...`);
    const killedAgain = killPort(PORT);
    if (killedAgain.length === 0) {
      console.error(`[cleanup] WARNING: no process was killed for port ${PORT}`);
    }
    await waitForPort(PORT, HOST, TIMEOUT_MS);
  }

  const serverScript = path.join(__dirname, '..', 'index.ts');
  // 复用剔除 --port 后的 cliArgs，避免 --port 被透传给 index.ts（见文件头注释）
  const args = [...cliArgs];
  const useWatch = args[0] === '--watch';
  if (useWatch) args.shift();
  const tsxArgs = useWatch
    ? ['tsx', 'watch', serverScript, ...args]
    : ['tsx', serverScript, ...args];

  const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  // 以数组形式传参，避免空格/引号/shell 元字符被二次解释（命令注入面）
  const child = spawn(npxCmd, tsxArgs, {
    stdio: 'inherit',
    env: { ...process.env },
    shell: process.platform === 'win32',
  });

  child.on('error', (err) => {
    console.error('[cleanup] Failed to start server:', err);
    process.exit(1);
  });
  child.on('exit', (code) => process.exit(code ?? 0));

  // shell: true 时 child 是 shell 进程，直接 child.kill() 只杀 shell，
  // tsx/node 子进程会成孤儿继续占端口。改为向整个进程组发信号：
  // - Unix：process.kill(-pid, sig) 广播到进程组（spawn 默认同组）
  // - Windows：无进程组信号，退化为 taskkill /T 递归终止子树
  function killTree(signal) {
    if (process.platform === 'win32') {
      try {
        execSync(`taskkill /PID ${child.pid} /T /F`, { stdio: 'ignore' });
        return;
      } catch {
        /* taskkill 失败时回退到 child.kill() */
      }
    }
    try {
      process.kill(-child.pid, signal);
    } catch (err) {
      if (err.code !== 'ESRCH') child.kill(signal);
    }
  }
  process.on('SIGTERM', () => killTree('SIGTERM'));
  process.on('SIGINT', () => killTree('SIGINT'));
}

main().catch((err) => {
  console.error('[cleanup] Fatal:', err);
  process.exit(1);
});