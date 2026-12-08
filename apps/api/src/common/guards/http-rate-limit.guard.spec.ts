import type { ExecutionContext } from '@nestjs/common';
import { Reflector } from '@nestjs/core';
import type { RedisService } from '@infra/redis/redis.service';
import { AdvisoryController } from '@modules/security-services/advisory/advisory.controller';
import { PricingController } from '@modules/security-services/pricing/pricing.controller';
import { HttpRateLimitGuard, SkipHttpRateLimit } from './http-rate-limit.guard';

function fixture(handler: (...args: never[]) => unknown = () => undefined) {
  const rateLimit = jest.fn().mockResolvedValue({ allowed: true });
  const setHeader = jest.fn();
  const guard = new HttpRateLimitGuard(new Reflector(), { rateLimit } as unknown as RedisService);
  const context = {
    getType: () => 'http', getHandler: () => handler, getClass: () => class Endpoint {},
    switchToHttp: () => ({ getRequest: () => ({ ip: '::ffff:192.0.2.10' }), getResponse: () => ({ setHeader }) }),
  } as unknown as ExecutionContext;
  return { rateLimit, guard, context, setHeader };
}

describe('HTTP rate limits', () => {
  it('shares the global budget by IP and sets Retry-After when exhausted', async () => {
    const { rateLimit, guard, context, setHeader } = fixture();
    rateLimit.mockResolvedValueOnce({ allowed: false, retryAfterMs: 5100 });
    await expect(guard.canActivate(context)).rejects.toMatchObject({ status: 429 });
    expect(rateLimit).toHaveBeenCalledWith('http:rate:global:192.0.2.10', 300, 60_000);
    expect(setHeader).toHaveBeenCalledWith('Retry-After', 6);
  });

  it.each([
    [PricingController.prototype.estimate, 'pricing-estimate'],
    [AdvisoryController.prototype.evaluate, 'advisor-evaluate'],
  ] as const)('charges a separate limit for the public estimate or advisory route', async (handler, scope) => {
    const { rateLimit, guard, context } = fixture(handler);
    await expect(guard.canActivate(context)).resolves.toBe(true);
    expect(rateLimit).toHaveBeenNthCalledWith(2, `http:rate:${scope}:192.0.2.10`, 60, 60_000);
  });

  it('fails closed for application routes and lets exempt health checks report Redis outages', async () => {
    const { rateLimit, guard, context } = fixture();
    rateLimit.mockRejectedValueOnce(new Error('Unavailable'));
    await expect(guard.canActivate(context)).rejects.toMatchObject({ status: 503 });
    const exempt = () => undefined;
    SkipHttpRateLimit()(exempt);
    const check = fixture(exempt);
    await expect(check.guard.canActivate(check.context)).resolves.toBe(true);
    expect(check.rateLimit).not.toHaveBeenCalled();
  });
});
