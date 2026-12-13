import net from 'node:net';
import { execSync, spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

function checkPort(host, port, timeoutMs = 1000) {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let settled = false;
    const finish = (ok) => {
      if (settled) return;
      settled = true;
      socket.destroy();
      resolve(ok);
    };
    socket.setTimeout(timeoutMs);
    socket.once('connect', () => finish(true));
    socket.once('timeout', () => finish(false));
    socket.once('error', () => finish(false));
    socket.connect(port, host);
  });
}

function sleep(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function main() {
  if (await checkPort('127.0.0.1', 5432)) {
    console.log('[FUELVERSE] PostgreSQL is ready on 127.0.0.1:5432');
    return;
  }

  console.log('[FUELVERSE] PostgreSQL not reachable on 127.0.0.1:5432. Checking Docker container...');
  let dockerReady = false;
  try {
    execSync('docker info', { stdio: 'ignore', timeout: 5000 });
    dockerReady = true;
  } catch {
    const localAppData = process.env.LOCALAPPDATA || '';
    const candidates = [
      path.join(localAppData, 'Programs', 'DockerDesktop', 'Docker Desktop.exe'),
      'C:\\Program Files\\Docker\\Docker\\Docker Desktop.exe',
    ];
    const exe = candidates.find((p) => p && fs.existsSync(p));
    if (exe) {
      console.log('[FUELVERSE] Starting Docker Desktop in background...');
      const child = spawn(exe, [], { detached: true, stdio: 'ignore' });
      child.unref();
    }
  }

  for (let i = 0; i < 25; i++) {
    if (!dockerReady) {
      try {
        execSync('docker info', { stdio: 'ignore', timeout: 3000 });
        dockerReady = true;
      } catch {
        // Still booting
      }
    }
    if (dockerReady) {
      try {
        execSync('docker start fuelverse-postgres', { stdio: 'ignore', timeout: 5000 });
      } catch {
        try {
          execSync('docker compose up -d postgres', { stdio: 'ignore', timeout: 10000 });
        } catch {
          // Wait and retry
        }
      }
    }
    if (await checkPort('127.0.0.1', 5432)) {
      console.log('[FUELVERSE] PostgreSQL is now ready on 127.0.0.1:5432');
      return;
    }
    await sleep(1500);
  }

  console.warn('[FUELVERSE] Warning: PostgreSQL did not respond on 127.0.0.1:5432. Ensure Docker Desktop / PostgreSQL is running.');
}

main().catch(() => undefined);
