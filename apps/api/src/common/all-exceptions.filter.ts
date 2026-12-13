import { ArgumentsHost, Catch, ExceptionFilter, HttpException, HttpStatus, Logger } from '@nestjs/common';
import type { Request, Response } from 'express';

const DB_ERROR_CODES = new Set(['ECONNREFUSED', 'ENOTFOUND', 'ETIMEDOUT', 'ECONNRESET', 'EAI_AGAIN', '57P01', '57P03', '08001', '08006']);

export function isDatabaseUnavailableError(error: unknown): boolean {
  if (!error || typeof error !== 'object') return false;
  const err = error as { code?: unknown; message?: unknown; errors?: unknown[] };
  if (typeof err.code === 'string' && DB_ERROR_CODES.has(err.code)) return true;
  if (typeof err.message === 'string' && /ECONNREFUSED|connect ETIMEDOUT|database.*does not exist|Connection terminated/i.test(err.message)) {
    return true;
  }
  if (Array.isArray(err.errors)) {
    return err.errors.some((nested) => isDatabaseUnavailableError(nested));
  }
  return false;
}

@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();

    if (exception instanceof HttpException) {
      const status = exception.getStatus();
      const body = exception.getResponse();
      if (typeof body === 'string') {
        response.status(status).json({ statusCode: status, message: body });
        return;
      }
      response.status(status).json(body);
      return;
    }

    if (isDatabaseUnavailableError(exception)) {
      this.logger.error(
        `Database connection failed on ${request.method} ${request.url}. Ensure PostgreSQL is running (e.g. docker compose up -d postgres).`,
      );
      response.status(HttpStatus.SERVICE_UNAVAILABLE).json({
        statusCode: HttpStatus.SERVICE_UNAVAILABLE,
        message: 'Authentication and data services are temporarily unavailable. Please try again shortly.',
      });
      return;
    }

    const detail = exception instanceof Error ? exception.stack ?? exception.message : String(exception);
    this.logger.error(`Unhandled error on ${request.method} ${request.url}: ${detail}`);
    response.status(HttpStatus.INTERNAL_SERVER_ERROR).json({
      statusCode: HttpStatus.INTERNAL_SERVER_ERROR,
      message: 'Internal error. Please try again later.',
    });
  }
}
