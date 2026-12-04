import { BadRequestException, PayloadTooLargeException, UnsupportedMediaTypeException } from '@nestjs/common';
import type { NestExpressApplication } from '@nestjs/platform-express';
import type { ErrorRequestHandler, RequestHandler } from 'express';
import { fitsJsonLimits, REQUEST_JSON_LIMITS } from '@common/validation/json-limits';

export const HTTP_BODY_LIMIT_BYTES = 100 * 1024;

const checkBodyShape: RequestHandler = (request, _response, next) => {
  if (!fitsJsonLimits(request.body, REQUEST_JSON_LIMITS)) {
    next(new PayloadTooLargeException('ساختار داده‌های درخواست از محدوده مجاز بیشتر است.'));
    return;
  }
  next();
};

const normalizeBodyParserError: ErrorRequestHandler = (error: unknown, _request, _response, next) => {
  if (!error || typeof error !== 'object' || !('type' in error)) {
    next(error);
    return;
  }
  switch (error.type) {
    case 'entity.too.large':
    case 'parameters.too.many':
    case 'querystring.parse.rangeError':
      next(new PayloadTooLargeException('اندازه یا ساختار درخواست از محدوده مجاز بیشتر است.'));
      return;
    case 'entity.parse.failed':
    case 'request.aborted':
    case 'request.size.invalid':
      next(new BadRequestException('بدنه درخواست معتبر نیست.'));
      return;
    case 'charset.unsupported':
    case 'encoding.unsupported':
      next(new UnsupportedMediaTypeException('رمزگذاری بدنه درخواست پشتیبانی نمی‌شود.'));
      return;
    default:
      next(error);
  }
};

export function registerRequestValidation(app: NestExpressApplication): void {
  app.useBodyParser('json', { limit: HTTP_BODY_LIMIT_BYTES });
  app.useBodyParser('urlencoded', {
    limit: HTTP_BODY_LIMIT_BYTES, extended: true, parameterLimit: 1000, depth: REQUEST_JSON_LIMITS.depth,
  });
  app.use(normalizeBodyParserError);
  app.use(checkBodyShape);
}
