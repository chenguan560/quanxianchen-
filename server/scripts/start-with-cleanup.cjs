#!/usr/bin/env node

/**
 * start-with-cleanup.cjs — 启动前自动释放端口 + 等待可用 + 启动 tsx
 *
 * 依赖 kill-port.cjs 提供的 killPort()，消除重复。
 */

const { spawn } = require('child_process');
const net = require('net');
const path = require('path');
const { killPort } = require('./kill-port.cjs');

// 支持 --port <n> 覆盖环境变量（跨平台，避免依赖 cross-env）
const args = process.argv.slice(2);
const portIdx = args.indexOf('--port');
if (portIdx !== -1 && args[portIdx + 1]) {
  process.env.PORT = args[portIdx + 1];
  args.splice(portIdx, 2);
}
const PORT = parseInt(process.env.PORT || '3001', 10);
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
  killPort(PORT);

  try {
    await waitForPort(PORT, HOST, TIMEOUT_MS);
    console.log(`[cleanup] Port ${PORT} is free, launching server...`);
  } catch (err) {
    console.error(`[cleanup] ${err.message}, force-killing and retrying...`);
    killPort(PORT);
    await waitForPort(PORT, HOST, TIMEOUT_MS);
  }

  const serverScript = path.join(__dirname, '..', 'index.ts');
  const args = process.argv.slice(2);
  const useWatch = args[0] === '--watch';
  if (useWatch) args.shift();
  const tsxArgs = useWatch
    ? ['tsx', 'watch', serverScript, ...args]
    : ['tsx', serverScript, ...args];

  const npxCmd = process.platform === 'win32' ? 'npx.cmd' : 'npx';
  const child = spawn(
    [npxCmd, ...tsxArgs].join(' '),
    {
      stdio: 'inherit',
      env: { ...process.env },
      shell: true,
    }
  );

  child.on('exit', (code) => process.exit(code ?? 0));
  process.on('SIGTERM', () => child.kill('SIGTERM'));
  process.on('SIGINT', () => child.kill('SIGINT'));
}

main().catch((err) => {
  console.error('[cleanup] Fatal:', err);
  process.exit(1);
});