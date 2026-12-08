import { isIP } from 'node:net';
import { z } from 'zod';

/** Accepts boolean or 'true'/'1'/'false'/'0' strings (env vars are strings). */
const booleanish = z
  .preprocess((value) => typeof value === 'string' ? value.trim().toLowerCase() : value,
    z.union([z.boolean(), z.enum(['true', '1', 'false', '0'])]))
  .transform((value) => value === true || value === 'true' || value === '1');

const runtimeEnvSchema = z.object({
  NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
  APP_ENV: z.enum(['development', 'staging', 'production']).optional(),
  ALLOW_STAGING_PROVIDERS: booleanish.default(false),
  ALLOW_STAGING_SEED: booleanish.default(false),
}).transform((env) => ({
  ...env,
  APP_ENV: env.APP_ENV ?? (env.NODE_ENV === 'test' ? 'development' : env.NODE_ENV),
}));

export function localProvidersEnabled(env: z.output<typeof runtimeEnvSchema>): boolean {
  return (env.APP_ENV === 'development' && env.NODE_ENV !== 'production') ||
    (env.APP_ENV === 'staging' && env.ALLOW_STAGING_PROVIDERS);
}

/** Durations used by JWT/OTP config: `15m`, `30d`, `120s`, `2h`. */
const durationString = z
  .string()
  .regex(/^[1-9]\d*(s|m|h|d)$/, { message: 'must be a duration like 15m, 30d, 120s, 2h' });

const localOrigins = 'http://localhost:3001,http://localhost:3002';
const signingSecret = z.string().min(32, 'must be at least 32 characters')
  .refine((secret) => secret.trim() === secret, 'must not have leading or trailing whitespace');
const developmentSecret = /^(dev-|homental-docker-|unit-test-|di-smoke-|replace[-_]|change[-_]me)/i;
const databaseUrl = z.string()
  .refine((value) => /^postgres(ql)?:\/\//.test(value) && !!urlOrNull(value)?.hostname, {
    message: 'must be a PostgreSQL connection string (postgresql://...)',
  });
const emptyToUndefined = (value: unknown) => value === '' ? undefined : value;
const bootstrapEnvSchema = z.object({
  DATABASE_URL: databaseUrl,
  BOOTSTRAP_SUPER_ADMIN_PHONE: z.preprocess(emptyToUndefined,
    z.string().trim().regex(/^\+989\d{9}$/, 'use an Iranian mobile number in E.164 format').optional()),
});
const trustedProxies = z.string().default('').transform((value) => value.split(',').map((item) => item.trim()).filter(Boolean))
  .refine((addresses) => addresses.every((entry) => {
    const [address, prefix, extra] = entry.split('/');
    const family = isIP(address ?? '');
    return family !== 0 && extra === undefined && (prefix === undefined ||
      (/^\d{1,3}$/.test(prefix) && Number(prefix) > 0 && Number(prefix) <= (family === 4 ? 32 : 128)));
  }), 'provide comma-separated trusted proxy IP addresses or CIDRs');

function urlOrNull(value: string): URL | null {
  try {
    return new URL(value);
  } catch {
    return null;
  }
}

function isOrigin(value: string, production: boolean): boolean {
  const url = urlOrNull(value);
  return url !== null && url.origin === value &&
    (url.protocol === 'https:' || (!production && url.protocol === 'http:'));
}

function hasProductionCredentials(value: string): boolean {
  const database = urlOrNull(value);
  if (!database?.username || !database.password || !database.pathname.slice(1)) return false;
  try {
    const password = decodeURIComponent(database.password);
    return password.trim() !== '' && !/^(homental_dev|postgres|password|replace[-_].*|change[-_]me.*)$/i.test(password);
  } catch {
    return false;
  }
}

/**
 * Homental environment contract (Invariant 12).
 * All env access flows through here — parsed & validated once, fail fast.
 */
export const envSchema = z.intersection(runtimeEnvSchema, bootstrapEnvSchema.extend({
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    REDIS_URL: z
      .string()
      .refine((value) => /^rediss?:\/\//.test(value) && !!urlOrNull(value)?.hostname, {
        message: 'must be a Redis connection string (redis://...)',
      }),
    CORS_ORIGINS: z.string().optional(),
    TRUST_PROXY: trustedProxies,

    JWT_ACCESS_SECRET: signingSecret,
    JWT_REFRESH_SECRET: signingSecret,
    JWT_ACCESS_TTL: durationString.default('15m'),
    JWT_REFRESH_TTL: durationString.default('30d'),

    OTP_TTL_SECONDS: z.coerce.number().int().min(30).max(600).default(120),
    OTP_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(10).default(5),
    OTP_DEV_ECHO: booleanish.default(false),
    ENABLE_SWAGGER: z.preprocess(emptyToUndefined, booleanish.optional()),
  }))
  .superRefine((env, ctx) => {
    const issue = (key: keyof typeof env, message: string) =>
      ctx.addIssue({ code: 'custom', path: [key], message });
    const production = env.APP_ENV === 'production';
    const serverRuntime = production || env.NODE_ENV === 'production';
    const origins = (env.CORS_ORIGINS ?? (serverRuntime ? '' : localOrigins)).split(',');
    if (origins.some((origin) => !isOrigin(origin.trim(), serverRuntime))) {
      issue('CORS_ORIGINS', serverRuntime ? 'provide explicit HTTPS origins' : 'provide HTTP or HTTPS origins');
    }
    if (env.JWT_ACCESS_SECRET === env.JWT_REFRESH_SECRET) {
      issue('JWT_REFRESH_SECRET', 'must differ from JWT_ACCESS_SECRET');
    }
    if (production && env.ALLOW_STAGING_PROVIDERS) {
      issue('ALLOW_STAGING_PROVIDERS', 'staging providers are forbidden when APP_ENV=production');
    }
    if (env.OTP_DEV_ECHO && !localProvidersEnabled(env)) {
      issue('OTP_DEV_ECHO', production
        ? 'OTP echo is forbidden when APP_ENV=production'
        : 'OTP echo requires local development or a staging provider opt-in');
    }
    if (!serverRuntime) return;

    for (const key of ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET'] as const) {
      const secret = env[key].trim();
      if (secret.length < 32 || developmentSecret.test(secret) || /^(.)\1+$/.test(secret)) {
        issue(key, 'provide a dedicated production signing secret');
      }
    }
    if (!hasProductionCredentials(env.DATABASE_URL)) {
      issue('DATABASE_URL', 'provide a database name and explicit production credentials');
    }
  })
  .transform((env) => ({
    ...env,
    CORS_ORIGINS: env.CORS_ORIGINS ?? localOrigins,
    ENABLE_SWAGGER: env.ENABLE_SWAGGER ?? env.APP_ENV !== 'production',
  }));

export type Env = z.infer<typeof envSchema>;

export class EnvironmentConfigurationError extends Error {}

function parseEnv<Schema extends z.ZodType>(schema: Schema, source: NodeJS.ProcessEnv): z.output<Schema> {
  const result = schema.safeParse(source);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `  • ${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('\n');
    throw new EnvironmentConfigurationError(`Invalid environment configuration — fix these and restart:\n${details}`);
  }
  return result.data;
}

export function loadEnv(source: NodeJS.ProcessEnv = process.env): Env {
  return parseEnv(envSchema, source);
}

export function loadBootstrapEnv(source: NodeJS.ProcessEnv = process.env) {
  return parseEnv(bootstrapEnvSchema, source);
}

export function shouldRunPilotSeed(source: NodeJS.ProcessEnv = process.env, stagingOnly = false): boolean {
  const env = parseEnv(runtimeEnvSchema, source);
  if (stagingOnly) return env.APP_ENV === 'staging' && env.ALLOW_STAGING_SEED;
  if (env.APP_ENV === 'production' || (env.NODE_ENV === 'production' && env.APP_ENV === 'development')) {
    throw new EnvironmentConfigurationError('The Mashhad pilot seed is forbidden in production.');
  }
  if (env.APP_ENV === 'staging' && !env.ALLOW_STAGING_SEED) {
    throw new EnvironmentConfigurationError('Set ALLOW_STAGING_SEED=true to seed the staging database.');
  }
  return true;
}
