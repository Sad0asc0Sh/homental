import { Controller, Get, HttpStatus, Res } from '@nestjs/common';
import type { Response } from 'express';
import { SkipHttpRateLimit } from '@common/guards/http-rate-limit.guard';
import type { HealthReport } from './health.service';
// Value import REQUIRED: with emitDecoratorMetadata, `import type` erases the
// DI token (design:paramtypes -> Object) and NestFactory.create crashes.
import { HealthService } from './health.service';

@Controller('health')
export class HealthController {
  constructor(private readonly healthService: HealthService) {}

  /** 200 when PostgreSQL(+PostGIS) AND Redis are reachable, 503 otherwise. */
  @Get()
  @SkipHttpRateLimit()
  async check(@Res({ passthrough: true }) response: Response): Promise<HealthReport> {
    const report = await this.healthService.check();
    response.status(report.healthy ? HttpStatus.OK : HttpStatus.SERVICE_UNAVAILABLE);
    return report;
  }
}
