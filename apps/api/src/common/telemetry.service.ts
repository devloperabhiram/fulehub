import { Inject, Injectable, NestMiddleware } from '@nestjs/common';
import type { NextFunction, Request, Response } from 'express';
import { DatabaseService } from '../database/database.service';

export interface RequestMetricSample {
  id: string;
  traceId?: string;
  method: string;
  path: string;
  statusCode: number;
  latencyMs: number;
  timestamp: string;
  userId?: string;
}

export interface ErrorSample {
  id: string;
  source: string;
  severity: 'WARN' | 'ERROR' | 'FATAL';
  message: string;
  endpoint: string;
  stackTrace?: string;
  timestamp: string;
}

@Injectable()
export class TelemetryService {
  private readonly requests: RequestMetricSample[] = [];
  private readonly errors: ErrorSample[] = [];
  private readonly maxSamples = 250;
  private totalRequests = 0;
  private totalErrors = 0;

  constructor(@Inject(DatabaseService) private readonly database: DatabaseService) {}

  recordRequest(sample: Omit<RequestMetricSample, 'id' | 'timestamp'>): void {
    const entry: RequestMetricSample = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      timestamp: new Date().toISOString(),
      ...sample,
    };
    this.totalRequests += 1;
    if (sample.statusCode >= 500) this.totalErrors += 1;
    this.requests.unshift(entry);
    if (this.requests.length > this.maxSamples) this.requests.pop();

    // Persist asynchronously without blocking request completion
    void this.database
      .query(
        `INSERT INTO api_request_logs (method, path, status_code, latency_ms, user_id)
         VALUES ($1, $2, $3, $4, $5)`,
        [entry.method, entry.path.slice(0, 300), entry.statusCode, entry.latencyMs, entry.userId ?? null],
      )
      .catch(() => undefined);
  }

  recordError(sample: Omit<ErrorSample, 'id' | 'timestamp'>): void {
    const entry: ErrorSample = {
      id: `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`,
      timestamp: new Date().toISOString(),
      ...sample,
    };
    this.totalErrors += 1;
    this.errors.unshift(entry);
    if (this.errors.length > this.maxSamples) this.errors.pop();

    void this.database
      .query(
        `INSERT INTO system_error_logs (source, severity, message, stack_trace, endpoint)
         VALUES ($1, $2, $3, $4, $5)`,
        [entry.source, entry.severity, entry.message.slice(0, 1000), entry.stackTrace?.slice(0, 4000) ?? null, entry.endpoint],
      )
      .catch(() => undefined);
  }

  getLiveSnapshot() {
    const oneMinuteAgo = Date.now() - 60_000;
    const recentMinute = this.requests.filter((r) => Date.parse(r.timestamp) >= oneMinuteAgo);
    const sorted = [...this.requests].sort((a, b) => a.latencyMs - b.latencyMs);
    const avgLatencyMs = this.requests.length
      ? Math.round(this.requests.reduce((acc, r) => acc + r.latencyMs, 0) / this.requests.length)
      : 0;
    const p50LatencyMs = sorted.length
      ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.5))]?.latencyMs ?? 0
      : 0;
    const p95LatencyMs = sorted.length
      ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.95))]?.latencyMs ?? 0
      : 0;
    const p99LatencyMs = sorted.length
      ? sorted[Math.min(sorted.length - 1, Math.floor(sorted.length * 0.99))]?.latencyMs ?? 0
      : 0;
    const errorRatePct = this.requests.length
      ? Number(((this.requests.filter((r) => r.statusCode >= 500).length / this.requests.length) * 100).toFixed(2))
      : 0;
    const slowRequests = this.requests.filter((r) => r.latencyMs >= 250).slice(0, 20);

    return {
      totalRequests: this.totalRequests,
      totalErrors: this.totalErrors,
      requestsPerMinute: recentMinute.length,
      avgLatencyMs,
      p50LatencyMs,
      p95LatencyMs,
      p99LatencyMs,
      errorRatePct,
      slowRequests,
      recentRequests: this.requests.slice(0, 40),
      recentErrors: this.errors.slice(0, 25),
    };
  }
}

@Injectable()
export class TelemetryMiddleware implements NestMiddleware {
  constructor(@Inject(TelemetryService) private readonly telemetry: TelemetryService) {}

  use(req: Request, res: Response, next: NextFunction): void {
    const started = Date.now();
    res.on('finish', () => {
      const path = req.originalUrl || req.url;
      if (path.includes('/developer/monitoring') || path.includes('/health')) return;
      const traceId = (req.headers['x-trace-id'] as string | undefined) || `fv-${started.toString(36)}-${Math.random().toString(36).slice(2, 7)}`;
      const user = (req as Request & { user?: { id?: string } }).user;
      this.telemetry.recordRequest({
        traceId,
        method: req.method,
        path,
        statusCode: res.statusCode,
        latencyMs: Math.max(0, Date.now() - started),
        userId: user?.id,
      });
      if (res.statusCode >= 500) {
        this.telemetry.recordError({
          source: 'API',
          severity: 'ERROR',
          message: `HTTP ${res.statusCode} on ${req.method} ${path}`,
          endpoint: path,
        });
      }
    });
    next();
  }
}
