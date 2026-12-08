import { Injectable, Logger, type OnApplicationShutdown } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { once } from 'node:events';
import Redis, { Command, type RedisOptions } from 'ioredis';
// Value import REQUIRED for NestJS DI metadata (see Part A hotfix #1).
import { AppConfigService } from '@config/app-config.service';

export interface NearbyTechnician {
  techId: string;
  distanceMeters: number;
  longitude: number;
  latitude: number;
}

export interface OrderLockAcquisition {
  acquired: boolean;
  /** Caller MUST persist this token; releasing requires the same token. */
  token: string | null;
  key: string;
}

export interface RedisPingResult {
  latencyMs: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  /** Milliseconds until the window resets (when `allowed` is false). */
  retryAfterMs: number;
}

export const GEO_TECH_KEY_PREFIX = 'homental:geo:technicians';
export const ORDER_LOCK_KEY_PREFIX = 'dispatch:order:lock';

/**
 * Compare-and-delete: release only succeeds for the holder's own token.
 * This is the Lua counterpart of `SET key token NX PX ttl`.
 */
const RELEASE_LOCK_SCRIPT =
  'if redis.call("GET", KEYS[1]) == ARGV[1] then return redis.call("DEL", KEYS[1]) else return 0 end';

const RATE_LIMIT_SCRIPT = `
  local count = redis.call('INCR', KEYS[1])
  local ttl = redis.call('PTTL', KEYS[1])
  if ttl < 0 then
    redis.call('PEXPIRE', KEYS[1], ARGV[1])
    ttl = tonumber(ARGV[1])
  end
  return {count, ttl}
`;

/** BigInt-safe JSON replacer — BigInt (Toman amounts) becomes a string (Invariant 13). */
export function bigIntSafeReplacer(_key: string, value: unknown): unknown {
  return typeof value === 'bigint' ? value.toString() : value;
}

/** Defensive parser for GEOSEARCH … WITHDIST WITHCOORD replies. */
export function parseGeoSearchResponse(raw: unknown): NearbyTechnician[] {
  if (!Array.isArray(raw)) return [];
  const results: NearbyTechnician[] = [];
  for (const row of raw) {
    if (!Array.isArray(row) || row.length < 3) continue;
    const [member, distance, coords] = row as unknown[];
    if (typeof member !== 'string' || typeof distance !== 'string' || !Array.isArray(coords)) {
      continue;
    }
    const lng = Number(coords[0]);
    const lat = Number(coords[1]);
    const distanceMeters = Number(distance);
    if (!Number.isFinite(lng) || !Number.isFinite(lat) || !Number.isFinite(distanceMeters)) {
      continue;
    }
    results.push({ techId: member, distanceMeters, longitude: lng, latitude: lat });
  }
  return results;
}

/**
 * Central pub/sub message router (Part A hotfix #3).
 *
 * Redis PUBLISH delivery emits `message` events as
 * `(receivedChannel, message)` — a per-subscribe `on('message', (msg) => …)`
 * listener receives the CHANNEL NAME as `msg`, corrupting every payload and
 * leaking messages across channels. The dispatcher attaches ONE listener per
 * subscriber client and routes each raw message strictly to the handlers
 * registered for its channel.
 */
export class PubSubDispatcher {
  private readonly handlers = new Map<string, Set<(message: string) => void>>();
  private readonly patternHandlers = new Map<string, Set<(channel: string, message: string) => void>>();

  register(channel: string, handler: (message: string) => void): void {
    let set = this.handlers.get(channel);
    if (!set) {
      set = new Set();
      this.handlers.set(channel, set);
    }
    set.add(handler);
  }

  /** Removes ALL handlers for the channel. Returns how many were removed. */
  unregisterChannel(channel: string): number {
    const set = this.handlers.get(channel);
    if (!set) return 0;
    this.handlers.delete(channel);
    return set.size;
  }

  dispatch(channel: string, message: string): void {
    const set = this.handlers.get(channel);
    if (!set) return;
    for (const handler of set) handler(message);
  }

  handlerCount(channel: string): number {
    return this.handlers.get(channel)?.size ?? 0;
  }

  // ── Pattern subscriptions (PSUBSCRIBE / pmessage) ──────────────────────────

  registerPattern(pattern: string, handler: (channel: string, message: string) => void): void {
    let set = this.patternHandlers.get(pattern);
    if (!set) {
      set = new Set();
      this.patternHandlers.set(pattern, set);
    }
    set.add(handler);
  }

  unregisterPattern(pattern: string): number {
    const set = this.patternHandlers.get(pattern);
    if (!set) return 0;
    this.patternHandlers.delete(pattern);
    return set.size;
  }

  dispatchPattern(pattern: string, channel: string, message: string): void {
    const set = this.patternHandlers.get(pattern);
    if (!set) return;
    for (const handler of set) handler(channel, message);
  }

  patternHandlerCount(pattern: string): number {
    return this.patternHandlers.get(pattern)?.size ?? 0;
  }
}

/**
 * Redis infrastructure — separate command & subscriber clients.
 *
 * `enableOfflineQueue: false` + `maxRetriesPerRequest: 1` make commands fail
 * fast when Redis is unreachable, which keeps /health truthful instead of
 * hanging. Dispatch lock helpers implement the per-order protocol of
 * Invariant 5: `SET dispatch:order:lock:{orderId} token NX PX ttlMs`.
 */
@Injectable()
export class RedisService implements OnApplicationShutdown {
  private readonly logger = new Logger(RedisService.name);
  readonly command: Redis;
  readonly subscriber: Redis;
  private readonly pubSub = new PubSubDispatcher();

  constructor(private readonly config: AppConfigService) {
    const options: RedisOptions = {
      maxRetriesPerRequest: 1,
      connectTimeout: 5_000,
      enableOfflineQueue: false,
      retryStrategy: (times: number) => Math.min(times * 200, 2_000),
    };
    this.command = new Redis(this.config.redisUrl, options);
    this.subscriber = new Redis(this.config.redisUrl, options);
    // 'error' MUST be handled or a down Redis crashes the process.
    this.command.on('error', () =>
      this.logger.error('Redis command client failed.'),
    );
    this.subscriber.on('error', () =>
      this.logger.error('Redis subscriber client failed.'),
    );
    // ONE central 'message' listener: signature is (receivedChannel, message).
    this.subscriber.on('message', (receivedChannel: string, message: string) => {
      this.pubSub.dispatch(receivedChannel, message);
    });
    // Central 'pmessage' listener for PSUBSCRIBE patterns.
    this.subscriber.on(
      'pmessage',
      (pattern: string, receivedChannel: string, message: string) => {
        this.pubSub.dispatchPattern(pattern, receivedChannel, message);
      },
    );
  }

  // ── GEO (dispatch technician index, city-scoped) ──────────────────────────

  private geoKey(citySlug: string): string {
    return `${GEO_TECH_KEY_PREFIX}:${citySlug}`;
  }

  async addTechLocation(citySlug: string, techId: string, lat: number, lng: number): Promise<void> {
    await this.command.geoadd(this.geoKey(citySlug), lng, lat, techId);
  }

  async removeTechLocation(citySlug: string, techId: string): Promise<void> {
    await this.command.zrem(this.geoKey(citySlug), techId);
  }

  async countOnlineTechs(citySlug: string): Promise<number> {
    return this.command.zcard(this.geoKey(citySlug));
  }

  async findNearbyTechs(
    citySlug: string,
    lat: number,
    lng: number,
    radiusMeters: number,
    limit: number,
  ): Promise<NearbyTechnician[]> {
    const raw = await this.command.sendCommand(
      new Command(
        'GEOSEARCH',
        [
          this.geoKey(citySlug),
          'FROMLONLAT',
          lng,
          lat,
          'BYRADIUS',
          radiusMeters,
          'm',
          'ASC',
          'COUNT',
          limit,
          'WITHDIST',
          'WITHCOORD',
        ],
        { replyEncoding: 'utf8' },
      ),
    );
    return parseGeoSearchResponse(raw);
  }

  // ── Atomic per-order locks (Invariant 5) ──────────────────────────────────

  orderLockKey(orderId: string): string {
    return `${ORDER_LOCK_KEY_PREFIX}:${orderId}`;
  }

  async acquireOrderLock(orderId: string, ttlMs: number): Promise<OrderLockAcquisition> {
    return this.acquireLock(this.orderLockKey(orderId), ttlMs);
  }

  async acquireLock(key: string, ttlMs: number): Promise<OrderLockAcquisition> {
    const token = randomUUID();
    const result = await this.command.set(key, token, 'PX', ttlMs, 'NX');
    if (result === 'OK') return { acquired: true, token, key };
    return { acquired: false, token: null, key };
  }

  async releaseOrderLock(orderId: string, token: string): Promise<boolean> {
    return this.releaseLock(this.orderLockKey(orderId), token);
  }

  async releaseLock(key: string, token: string): Promise<boolean> {
    const result = await this.command.eval(RELEASE_LOCK_SCRIPT, 1, key, token);
    return Number(result) === 1;
  }

  // ── Atomic fixed-window rate limiting ─────────────────────────────────────

  async rateLimit(key: string, limit: number, windowMs: number): Promise<RateLimitResult> {
    const [count, ttl] = await this.command.eval(RATE_LIMIT_SCRIPT, 1, key, windowMs) as [number, number];
    return {
      allowed: count <= limit,
      remaining: Math.max(0, limit - count),
      retryAfterMs: Math.max(1, ttl),
    };
  }

  // ── Pub/Sub (BigInt-safe, strictly per-channel routed) ────────────────────

  async publish<T>(channel: string, payload: T): Promise<void> {
    await this.command.publish(channel, JSON.stringify(payload, bigIntSafeReplacer));
  }

  async subscribe<T>(channel: string, handler: (payload: T) => void | Promise<void>): Promise<void> {
    await this.waitForSubscriber();
    const wrapped = (message: string): void => {
      let payload: T;
      try {
        payload = JSON.parse(message) as T;
      } catch {
        this.logger.warn('Discarded a malformed Redis pub/sub message.');
        return;
      }
      void Promise.resolve().then(() => handler(payload)).catch(() =>
        this.logger.error('Redis pub/sub handler failed.'),
      );
    };
    this.pubSub.register(channel, wrapped);
    if (this.pubSub.handlerCount(channel) === 1) {
      await this.subscriber.subscribe(channel);
    }
  }

  async unsubscribe(channel: string): Promise<void> {
    const removed = this.pubSub.unregisterChannel(channel);
    if (removed > 0) {
      await this.subscriber.unsubscribe(channel);
    }
  }

  /** Pattern subscription (e.g. `notifications:user:*`) for cross-instance bridges. */
  async subscribePattern(
    pattern: string,
    handler: (channel: string, message: string) => void | Promise<void>,
  ): Promise<void> {
    await this.waitForSubscriber();
    const wrapped = (channel: string, message: string): void => {
      void Promise.resolve().then(() => handler(channel, message)).catch(() =>
        this.logger.error('Redis pub/sub pattern handler failed.'),
      );
    };
    this.pubSub.registerPattern(pattern, wrapped);
    if (this.pubSub.patternHandlerCount(pattern) === 1) {
      await this.subscriber.psubscribe(pattern);
    }
  }

  async unsubscribePattern(pattern: string): Promise<void> {
    const removed = this.pubSub.unregisterPattern(pattern);
    if (removed > 0) {
      await this.subscriber.punsubscribe(pattern);
    }
  }

  private async waitForSubscriber(): Promise<void> {
    // Send SUBSCRIBE only after ioredis completes its ready check in normal mode.
    if (this.subscriber.status !== 'ready') {
      await once(this.subscriber, 'ready', { signal: AbortSignal.timeout(5000) });
    }
  }

  // ── Health & lifecycle ────────────────────────────────────────────────────

  async ping(): Promise<RedisPingResult> {
    const startedAt = Date.now();
    const reply = await this.command.ping();
    if (reply !== 'PONG') {
      throw new Error(`Unexpected Redis PING reply: ${String(reply)}`);
    }
    return { latencyMs: Date.now() - startedAt };
  }

  async onApplicationShutdown(): Promise<void> {
    // Closing the subscriber also removes all of its channel subscriptions.
    const close = async (client: Redis): Promise<void> => {
      try {
        await client.quit();
      } catch {
        // Never fully connected (quit hangs during reconnect) — force close.
        client.disconnect();
      }
    };
    await Promise.allSettled([close(this.command), close(this.subscriber)]);
  }
}
