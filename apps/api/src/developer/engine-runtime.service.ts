import { spawn } from 'node:child_process';
import { existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';

export interface EngineProbeStatus {
  key: string;
  label: string;
  status: 'healthy' | 'unavailable' | 'not_configured' | 'degraded';
  configured: boolean;
  mode: 'http-daemon' | 'local-runtime' | 'unconfigured';
  latencyMs?: number;
  detail: string;
  runtimeMeta?: Record<string, unknown>;
}

const ALLOWED_ROUTES: Record<string, Set<string>> = {
  python: new Set([
    '/health',
    '/diagnostics',
    '/analyze/sales',
    '/analyze/tank-variance',
    '/forecast/demand',
    '/analyze/ops-telemetry',
    '/analyze/copilot',
    '/reports/technical',
    '/analyze/business-copilot',
  ]),
  native: new Set(['/health', '/diagnostics', '/compute/flow-metrics']),
  java: new Set(['/health', '/management/status', '/management/gc', '/hub/dispatch']),
};

@Injectable()
export class EngineRuntimeService {
  private readonly repoRoot = this.resolveRepoRoot();

  private resolveRepoRoot(): string {
    const cwd = process.cwd();
    if (existsSync(resolve(cwd, 'engines'))) return cwd;
    if (existsSync(resolve(cwd, '../../engines'))) return resolve(cwd, '../..');
    return cwd;
  }

  private getNativeBinaryPath(): string {
    const ext = process.platform === 'win32' ? '.exe' : '';
    return resolve(this.repoRoot, `engines/native-engine/bin/fuelverse-native-engine${ext}`);
  }

  private getPythonScriptPath(): string {
    return resolve(this.repoRoot, 'engines/python-engine/server.py');
  }

  private getJavaOutDir(): string {
    return resolve(this.repoRoot, 'engines/java-hub/out');
  }

  async probeEngine(key: string, label: string, configuredUrl?: string): Promise<EngineProbeStatus> {
    if (configuredUrl) {
      const started = Date.now();
      const probeUrl = /\/(health|diagnostics)\/?$/i.test(configuredUrl)
        ? configuredUrl
        : new URL('/health', configuredUrl).toString();
      try {
        const res = await fetch(probeUrl, { method: 'GET', signal: AbortSignal.timeout(2500), cache: 'no-store' });
        const data = (await res.json().catch(() => ({}))) as Record<string, unknown>;
        return {
          key,
          label,
          status: res.ok ? 'healthy' : 'unavailable',
          configured: true,
          mode: 'http-daemon',
          latencyMs: Date.now() - started,
          detail: res.ok ? `HTTP daemon healthy (${probeUrl})` : `HTTP ${res.status} from ${probeUrl}`,
          runtimeMeta: data,
        };
      } catch {
        // Fall through to local CLI check if available
      }
    }

    if (key === 'python' && existsSync(this.getPythonScriptPath())) {
      const started = Date.now();
      try {
        const out = await this.execCli('python', [this.getPythonScriptPath(), '--cli', '/health'], undefined, 8000);
        const parsed = JSON.parse(out) as { statusCode?: number; body?: Record<string, unknown> };
        const libs = parsed.body?.libraries as Record<string, string> | undefined;
        return {
          key,
          label,
          status: parsed.statusCode === 200 ? 'healthy' : 'degraded',
          configured: true,
          mode: 'local-runtime',
          latencyMs: Date.now() - started,
          detail: libs
            ? `Python ${parsed.body?.pythonVersion ?? ''} · NumPy ${libs.numpy} · Pandas ${libs.pandas}`
            : 'Python backend engine ready (local runtime)',
          runtimeMeta: parsed.body,
        };
      } catch (err) {
        return {
          key,
          label,
          status: 'unavailable',
          configured: true,
          mode: 'local-runtime',
          latencyMs: Date.now() - started,
          detail: err instanceof Error ? err.message : 'Python runtime check failed',
        };
      }
    }

    if (key === 'native' && existsSync(this.getNativeBinaryPath())) {
      const started = Date.now();
      try {
        const out = await this.execCli(this.getNativeBinaryPath(), ['--cli', '/health'], undefined, 2500);
        const parsed = JSON.parse(out) as { statusCode?: number; body?: Record<string, unknown> };
        return {
          key,
          label,
          status: parsed.statusCode === 200 ? 'healthy' : 'degraded',
          configured: true,
          mode: 'local-runtime',
          latencyMs: Date.now() - started,
          detail: `Compiled ${parsed.body?.standard ?? 'C++14'} (${parsed.body?.compiler ?? 'GCC'}) native binary ready`,
          runtimeMeta: parsed.body,
        };
      } catch (err) {
        return {
          key,
          label,
          status: 'unavailable',
          configured: true,
          mode: 'local-runtime',
          latencyMs: Date.now() - started,
          detail: err instanceof Error ? err.message : 'Native binary check failed',
        };
      }
    }

    if (key === 'java') {
      const outDir = this.getJavaOutDir();
      if (existsSync(resolve(outDir, 'com/fuelverse/hub/JavaHandlerHubServer.class'))) {
        const started = Date.now();
        try {
          const out = await this.execCli('java', ['-cp', outDir, 'com.fuelverse.hub.JavaHandlerHubServer', '--cli', '/health'], undefined, 4000);
          const body = JSON.parse(out) as Record<string, unknown>;
          return {
            key,
            label,
            status: 'healthy',
            configured: true,
            mode: 'local-runtime',
            latencyMs: Date.now() - started,
            detail: `Java ${body.javaVersion ?? ''} Handler Hub & Managing Engine ready`,
            runtimeMeta: body,
          };
        } catch {
          // Fall through
        }
      }
      return {
        key,
        label,
        status: configuredUrl ? 'unavailable' : 'not_configured',
        configured: Boolean(configuredUrl),
        mode: 'unconfigured',
        detail: configuredUrl
          ? `Java Handler Hub unreachable at ${configuredUrl}`
          : 'JDK 17+ / Java runtime not installed locally — install JDK or set JAVA_ENGINE_HEALTH_URL',
      };
    }

    return {
      key,
      label,
      status: configuredUrl ? 'unavailable' : 'not_configured',
      configured: Boolean(configuredUrl),
      mode: 'unconfigured',
      detail: configuredUrl ? `Health endpoint unreachable (${configuredUrl})` : 'Health URL not configured',
    };
  }

  async executeWorkload(
    engineKey: string,
    route: string,
    payload: Record<string, unknown>,
    configuredBaseUrl?: string | null,
  ): Promise<{ mode: string; latencyMs: number; result: unknown }> {
    const allowed = ALLOWED_ROUTES[engineKey];
    if (!allowed || !allowed.has(route)) {
      throw new BadRequestException(`Route "${route}" is not allowed for engine "${engineKey}".`);
    }

    const started = Date.now();
    if (configuredBaseUrl) {
      const base = configuredBaseUrl.replace(/\/health\/?$/, '').replace(/\/+$/, '');
      const targetUrl = new URL(route.startsWith('/') ? route : `/${route}`, base).toString();
      const isGet = route === '/health' || route === '/diagnostics' || route === '/management/status';
      try {
        const res = await fetch(targetUrl, {
          method: isGet ? 'GET' : 'POST',
          headers: isGet ? undefined : { 'Content-Type': 'application/json' },
          body: isGet ? undefined : JSON.stringify(payload),
          signal: AbortSignal.timeout(4500),
          cache: 'no-store',
        });
        const data = await res.json();
        return { mode: 'http-daemon', latencyMs: Date.now() - started, result: data };
      } catch {
        // Fall back to local runtime CLI if available
      }
    }

    const jsonInput = JSON.stringify(payload ?? {});

    if (engineKey === 'python' && existsSync(this.getPythonScriptPath())) {
      const out = await this.execCli('python', [this.getPythonScriptPath(), '--cli', route], jsonInput, 6000);
      const parsed = JSON.parse(out) as { statusCode: number; body: unknown };
      return { mode: 'local-runtime', latencyMs: Date.now() - started, result: parsed.body };
    }

    if (engineKey === 'native' && existsSync(this.getNativeBinaryPath())) {
      const out = await this.execCli(this.getNativeBinaryPath(), ['--cli', route], jsonInput, 3000);
      const parsed = JSON.parse(out) as { statusCode: number; body: unknown };
      return { mode: 'local-runtime', latencyMs: Date.now() - started, result: parsed.body };
    }

    if (engineKey === 'java' && existsSync(resolve(this.getJavaOutDir(), 'com/fuelverse/hub/JavaHandlerHubServer.class'))) {
      const out = await this.execCli(
        'java',
        ['-cp', this.getJavaOutDir(), 'com.fuelverse.hub.JavaHandlerHubServer', '--cli', route],
        jsonInput,
        5000,
      );
      return { mode: 'local-runtime', latencyMs: Date.now() - started, result: JSON.parse(out) };
    }

    throw new ServiceUnavailableException(
      `Engine "${engineKey}" runtime is not running or compiled on this host. Configure its health URL or compile/install its runtime.`,
    );
  }

  private execCli(command: string, args: string[], stdinText?: string, timeoutMs = 4000): Promise<string> {
    return new Promise((resolvePromise, rejectPromise) => {
      const child = spawn(command, args, { stdio: ['pipe', 'pipe', 'pipe'] });
      let stdout = '';
      let stderr = '';

      const timer = setTimeout(() => {
        child.kill();
        rejectPromise(new Error(`${command} timed out after ${timeoutMs}ms`));
      }, timeoutMs);

      child.stdout.on('data', (chunk) => {
        stdout += String(chunk);
      });
      child.stderr.on('data', (chunk) => {
        stderr += String(chunk);
      });
      child.on('error', (err) => {
        clearTimeout(timer);
        rejectPromise(err);
      });
      child.on('close', (code) => {
        clearTimeout(timer);
        if (code === 0) {
          resolvePromise(stdout.trim());
        } else {
          rejectPromise(new Error(stderr.trim() || `${command} exited with code ${code}`));
        }
      });

      if (stdinText !== undefined) {
        child.stdin.write(stdinText);
      }
      child.stdin.end();
    });
  }
}
