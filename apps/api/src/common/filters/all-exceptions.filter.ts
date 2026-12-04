import {
  ArgumentsHost,
  Catch,
  type ExceptionFilter,
  HttpException,
  HttpStatus,
  Logger,
} from '@nestjs/common';
import type { Request, Response } from 'express';
import { WalletShortfallException, type WalletShortfallBody } from '../errors/wallet-shortfall.exception';
import { MAX_VALIDATION_ISSUES } from '../validation/json-limits';

export interface HttpErrorBody {
  statusCode: number;
  message: string;
  error?: string;
  path?: string;
  timestamp: string;
}

interface NormalizedError {
  status: number;
  body: HttpErrorBody | WalletShortfallBody;
}

export const MAX_ERROR_MESSAGE_LENGTH = 2048;

/** Shared envelope builder used by every exception filter (Part A hotfix #2). */
export function buildErrorBody(
  status: number,
  message: string,
  path: string,
  error?: string,
): HttpErrorBody {
  const boundedMessage = message.length > MAX_ERROR_MESSAGE_LENGTH
    ? message.slice(0, MAX_ERROR_MESSAGE_LENGTH - 1) + '…'
    : message;
  return { statusCode: status, message: boundedMessage, error, path, timestamp: new Date().toISOString() };
}

/** Normalizes any thrown value into the standard error envelope. */
export function normalizeHttpException(exception: unknown, path: string): NormalizedError {
  if (exception instanceof WalletShortfallException) {
    return { status: HttpStatus.CONFLICT, body: exception.body };
  }
  if (exception instanceof HttpException) {
    const status = exception.getStatus();
    const res = exception.getResponse();
    let message: string = exception.message;
    let error: string | undefined;

    if (typeof res === 'string') {
      message = res;
    } else if (typeof res === 'object' && res !== null) {
      const body = res as Record<string, unknown>;
      if (typeof body['message'] === 'string') {
        message = body['message'];
      } else if (Array.isArray(body['message'])) {
        const messages: unknown[] = body['message'];
        message = messages.slice(0, MAX_VALIDATION_ISSUES)
          .filter((value): value is string => typeof value === 'string').join(' | ');
      }
      if (typeof body['error'] === 'string') error = body['error'];
    }
    return { status, body: buildErrorBody(status, message, path, error) };
  }

  return {
    status: HttpStatus.INTERNAL_SERVER_ERROR,
    body: buildErrorBody(
      HttpStatus.INTERNAL_SERVER_ERROR,
      'خطای غیرمنتظره‌ای در سرور رخ داد. لطفاً بعداً دوباره تلاش کنید.',
      path,
    ),
  };
}

/**
 * Last-resort filter: turns any uncaught error into a consistent envelope.
 * 5xx errors never leak internals to the client — they are logged instead.
 *
 * Registration order (bootstrap): registered BEFORE PrismaExceptionFilter on
 * purpose — Nest executes global filters in REVERSE registration order
 * (router-exception-filters.js does `filters.reverse()` + `.find()`), so this
 * catch-all runs last and Prisma errors never reach it.
 */
@Catch()
export class AllExceptionsFilter implements ExceptionFilter {
  private readonly logger = new Logger(AllExceptionsFilter.name);

  catch(exception: unknown, host: ArgumentsHost): void {
    const ctx = host.switchToHttp();
    const response = ctx.getResponse<Response>();
    const request = ctx.getRequest<Request>();
    const { status, body } = normalizeHttpException(exception, request.path);

    if (status >= 500) {
      this.logger.error(`Request failed: ${request.method} ${status}`);
    }
    response.status(status).json(body);
  }
}
