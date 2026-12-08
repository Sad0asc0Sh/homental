import {
  type CanActivate, type ExecutionContext, HttpException, HttpStatus, Injectable, ServiceUnavailableException, SetMetadata,
} from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import { RedisService } from '@infra/redis/redis.service';
import type { Request, Response } from 'express';

const HTTP_RATE_LIMIT = 'homental:http-rate-limit';
const WINDOW_MS = 60_000;
const DEFAULT_LIMIT = 300;

interface RouteLimit { name: string; limit: number }

export const HttpRateLimit = (name: string, limit: number) => SetMetadata(HTTP_RATE_LIMIT, { name, limit });
export const SkipHttpRateLimit = () => SetMetadata(HTTP_RATE_LIMIT, false);

@Injectable()
export class HttpRateLimitGuard implements CanActivate {
  constructor(private readonly reflector: Reflector, private readonly redis: RedisService) {}

  async canActivate(context: ExecutionContext): Promise<boolean> {
    if (context.getType() !== 'http') return true;
    const route = this.reflector.getAllAndOverride<RouteLimit | false>(HTTP_RATE_LIMIT, [context.getHandler(), context.getClass()]);
    if (route === false) return true;

    const http = context.switchToHttp();
    const request = http.getRequest<Request>();
    const address = (request.ip ?? request.socket.remoteAddress ?? 'unknown').replace(/^::ffff:/i, '');
    const response = http.getResponse<Response>();
    await this.check('global', DEFAULT_LIMIT, address, response);
    if (route) await this.check(route.name, route.limit, address, response);
    return true;
  }

  private async check(scope: string, limit: number, address: string, response: Response): Promise<void> {
    const result = await this.redis.rateLimit(`http:rate:${scope}:${address}`, limit, WINDOW_MS).catch(() => {
      throw new ServiceUnavailableException('سرویس موقتاً در دسترس نیست.');
    });
    if (result.allowed) return;
    const retryAfterSeconds = Math.ceil(result.retryAfterMs / 1000);
    response.setHeader('Retry-After', retryAfterSeconds);
    throw new HttpException({
      statusCode: HttpStatus.TOO_MANY_REQUESTS,
      message: 'تعداد درخواست‌ها بیش از حد مجاز است. لطفاً کمی بعد دوباره تلاش کنید.',
      retryAfterSeconds,
    }, HttpStatus.TOO_MANY_REQUESTS);
  }
}
