import { z } from 'zod';

/** Accepts boolean or 'true'/'1'/'false'/'0' strings (env vars are strings). */
const booleanish = z
  .union([z.boolean(), z.string()])
  .transform((value) =>
    typeof value === 'boolean' ? value : ['true', '1'].includes(value.trim().toLowerCase()),
  );

/** Durations used by JWT/OTP config: `15m`, `30d`, `120s`, `2h`. */
const durationString = z
  .string()
  .regex(/^[1-9]\d*(s|m|h|d)$/, { message: 'must be a duration like 15m, 30d, 120s, 2h' });

const localOrigins = 'http://localhost:3001,http://localhost:3002';
const signingSecret = z.string().min(32, 'must be at least 32 characters')
  .refine((secret) => secret.trim() === secret, 'must not have leading or trailing whitespace');
const developmentSecret = /^(dev-|homental-docker-|unit-test-|di-smoke-|replace[-_]|change[-_]me)/i;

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
export const envSchema = z
  .object({
    NODE_ENV: z.enum(['development', 'test', 'production']).default('development'),
    PORT: z.coerce.number().int().min(1).max(65535).default(3000),
    DATABASE_URL: z
      .string()
      .refine((value) => /^postgres(ql)?:\/\//.test(value) && !!urlOrNull(value)?.hostname, {
        message: 'must be a PostgreSQL connection string (postgresql://...)',
      }),
    REDIS_URL: z
      .string()
      .refine((value) => /^rediss?:\/\//.test(value) && !!urlOrNull(value)?.hostname, {
        message: 'must be a Redis connection string (redis://...)',
      }),
    CORS_ORIGINS: z.string().optional(),

    JWT_ACCESS_SECRET: signingSecret,
    JWT_REFRESH_SECRET: signingSecret,
    JWT_ACCESS_TTL: durationString.default('15m'),
    JWT_REFRESH_TTL: durationString.default('30d'),

    OTP_TTL_SECONDS: z.coerce.number().int().min(30).max(600).default(120),
    OTP_MAX_ATTEMPTS: z.coerce.number().int().min(1).max(10).default(5),
    OTP_DEV_ECHO: booleanish.default(false),
  })
  .superRefine((env, ctx) => {
    const issue = (key: keyof typeof env, message: string) =>
      ctx.addIssue({ code: z.ZodIssueCode.custom, path: [key], message });
    const production = env.NODE_ENV === 'production';
    const origins = (env.CORS_ORIGINS ?? (production ? '' : localOrigins)).split(',');
    if (origins.some((origin) => !isOrigin(origin.trim(), production))) {
      issue('CORS_ORIGINS', production ? 'provide explicit HTTPS origins' : 'provide HTTP or HTTPS origins');
    }
    if (env.JWT_ACCESS_SECRET === env.JWT_REFRESH_SECRET) {
      issue('JWT_REFRESH_SECRET', 'must differ from JWT_ACCESS_SECRET');
    }
    if (!production) return;

    for (const key of ['JWT_ACCESS_SECRET', 'JWT_REFRESH_SECRET'] as const) {
      const secret = env[key].trim();
      if (secret.length < 32 || developmentSecret.test(secret) || /^(.)\1+$/.test(secret)) {
        issue(key, 'provide a dedicated production signing secret');
      }
    }
    if (!hasProductionCredentials(env.DATABASE_URL)) {
      issue('DATABASE_URL', 'provide a database name and explicit production credentials');
    }
    if (env.OTP_DEV_ECHO) {
      issue('OTP_DEV_ECHO', 'OTP_DEV_ECHO=true is forbidden when NODE_ENV=production');
    }
  })
  .transform((env) => ({ ...env, CORS_ORIGINS: env.CORS_ORIGINS ?? localOrigins }));

export type Env = z.infer<typeof envSchema>;

export class EnvironmentConfigurationError extends Error {}

export function loadEnv(source: Record<string, string | undefined> = process.env): Env {
  const result = envSchema.safeParse(source);
  if (!result.success) {
    const details = result.error.issues
      .map((issue) => `  • ${issue.path.join('.') || '(root)'}: ${issue.message}`)
      .join('\n');
    throw new EnvironmentConfigurationError(`Invalid environment configuration — fix these and restart:\n${details}`);
  }
  return result.data;
}
