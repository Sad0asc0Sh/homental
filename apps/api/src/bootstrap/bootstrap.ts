import type { INestApplication } from '@nestjs/common';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { DocumentBuilder, SwaggerModule } from '@nestjs/swagger';
import helmet from 'helmet';
import { AllExceptionsFilter } from '@common/filters/all-exceptions.filter';
import { PrismaExceptionFilter } from '@common/filters/prisma-exception.filter';
import { BigIntSerializerInterceptor } from '@common/interceptors/bigint-serializer.interceptor';
import { AppConfigService } from '@config/app-config.service';
import { RealtimeIoAdapter } from '@infra/realtime/realtime-io.adapter';
import { AppModule } from '../app.module';
import { registerRequestValidation } from './request-validation';

/**
 * Central application assembly (global pipes, filters, interceptors, security
 * middleware, OpenAPI docs, graceful shutdown). main.ts stays a thin shell.
 */
export async function bootstrap(): Promise<INestApplication> {
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    logger: ['error', 'warn', 'log'], abortOnError: false, bodyParser: false,
  });
  const config = app.get(AppConfigService);

  if (config.trustedProxies.length > 0) app.set('trust proxy', config.trustedProxies);
  app.use(helmet());
  app.enableCors({ origin: config.corsOrigins, credentials: true });
  registerRequestValidation(app);
  app.useWebSocketAdapter(new RealtimeIoAdapter(app, config.corsOrigins));

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      forbidNonWhitelisted: true,
      transform: true,
    }),
  );
  app.useGlobalInterceptors(new BigIntSerializerInterceptor());
  // Nest executes global filters in REVERSE registration order
  // (router-exception-filters.js: `filters.reverse()` + `.find()`).
  // Registering AllExceptionsFilter FIRST puts the Prisma-specific filter
  // at the front of the selection list; the catch-all runs last.
  app.useGlobalFilters(new AllExceptionsFilter(), new PrismaExceptionFilter());

  // Public health probe stays unprefixed; everything else is /api/v1/*.
  app.setGlobalPrefix('api/v1', { exclude: ['health'] });

  if (config.enableSwagger) {
    const swaggerConfig = new DocumentBuilder()
      .setTitle('Homental API')
      .setDescription('سامانه هومنتال — خدمات امنیت و آرامش (فاز ۱: مشهد)')
      .setVersion('0.1.0')
      .addBearerAuth()
      .build();
    SwaggerModule.setup('docs', app, SwaggerModule.createDocument(app, swaggerConfig));
  }

  app.enableShutdownHooks();
  return app;
}
