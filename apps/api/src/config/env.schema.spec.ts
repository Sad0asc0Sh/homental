import { loadBootstrapEnv, loadEnv, localProvidersEnabled, shouldRunPilotSeed } from './env.schema';

const validEnv = {
  DATABASE_URL: 'postgresql://homental:homental_dev@localhost:5432/homental',
  REDIS_URL: 'redis://localhost:6379',
  JWT_ACCESS_SECRET: 'unit-test-access-secret-0123456789abcdef',
  JWT_REFRESH_SECRET: 'unit-test-refresh-secret-0123456789abcde',
};
const productionEnv = {
  ...validEnv,
  NODE_ENV: 'production',
  DATABASE_URL: 'postgresql://fixture:fixture-isolated-password@postgres:5432/fixture',
  CORS_ORIGINS: 'https://customer.example.invalid, https://partners.example.invalid',
  JWT_ACCESS_SECRET: 'fixture-signing-key-for-access-token-only',
  JWT_REFRESH_SECRET: 'fixture-signing-key-for-refresh-token-only',
};

describe('loadEnv', () => {
  it('applies defaults for optional variables', () => {
    const env = loadEnv(validEnv);
    expect(env.PORT).toBe(3000);
    expect(env.NODE_ENV).toBe('development');
    expect(env.APP_ENV).toBe('development');
    expect(env.ALLOW_STAGING_PROVIDERS).toBe(false);
    expect(env.ENABLE_SWAGGER).toBe(true);
    expect(env.CORS_ORIGINS).toBe('http://localhost:3001,http://localhost:3002');
    expect(env.JWT_ACCESS_TTL).toBe('15m');
    expect(env.JWT_REFRESH_TTL).toBe('30d');
    expect(env.OTP_TTL_SECONDS).toBe(120);
    expect(env.OTP_MAX_ATTEMPTS).toBe(5);
    expect(env.OTP_DEV_ECHO).toBe(false);
  });

  it('coerces PORT to an integer', () => {
    const env = loadEnv({ ...validEnv, PORT: '8080' });
    expect(env.PORT).toBe(8080);
  });

  it('parses booleanish OTP_DEV_ECHO', () => {
    expect(loadEnv({ ...validEnv, OTP_DEV_ECHO: 'true' }).OTP_DEV_ECHO).toBe(true);
    expect(loadEnv({ ...validEnv, OTP_DEV_ECHO: '0' }).OTP_DEV_ECHO).toBe(false);
    expect(loadEnv({ ...validEnv, OTP_DEV_ECHO: 'false' }).OTP_DEV_ECHO).toBe(false);
  });

  it('rejects a non-PostgreSQL DATABASE_URL with a readable message', () => {
    expect(() => loadEnv({ ...validEnv, DATABASE_URL: 'mysql://localhost/app' })).toThrow(
      /DATABASE_URL/,
    );
  });

  it('rejects missing REDIS_URL', () => {
    const withoutRedis: Record<string, string> = { ...validEnv };
    delete withoutRedis.REDIS_URL;
    expect(() => loadEnv(withoutRedis)).toThrow(/REDIS_URL/);
  });

  it('rejects JWT secrets shorter than 32 characters', () => {
    expect(() =>
      loadEnv({ ...validEnv, JWT_ACCESS_SECRET: 'too-short' }),
    ).toThrow(/JWT_ACCESS_SECRET/);
  });

  it('rejects invalid JWT TTL formats', () => {
    expect(() => loadEnv({ ...validEnv, JWT_ACCESS_TTL: '15minutes' })).toThrow(
      /JWT_ACCESS_TTL/,
    );
  });

  it('fails fast when OTP_DEV_ECHO is enabled in production', () => {
    expect(() =>
      loadEnv({ ...validEnv, NODE_ENV: 'production', OTP_DEV_ECHO: 'true' }),
    ).toThrow(/OTP_DEV_ECHO/);
  });

  it('allows OTP_DEV_ECHO outside production', () => {
    const env = loadEnv({ ...validEnv, NODE_ENV: 'development', OTP_DEV_ECHO: 'true' });
    expect(env.OTP_DEV_ECHO).toBe(true);
  });

  it('accepts explicit production credentials, distinct signing keys, and HTTPS origins', () => {
    expect(loadEnv(productionEnv)).toMatchObject({ APP_ENV: 'production', ENABLE_SWAGGER: false });
    expect(loadEnv({ ...productionEnv, ENABLE_SWAGGER: 'true' }).ENABLE_SWAGGER).toBe(true);
  });

  it.each(['ALLOW_STAGING_PROVIDERS', 'OTP_DEV_ECHO'])('rejects production %s regardless of NODE_ENV', (key) => {
    expect(() => loadEnv({ ...productionEnv, NODE_ENV: 'development', APP_ENV: 'production', [key]: 'true' }))
      .toThrow(new RegExp(key));
  });

  it('requires a separate staging opt-in for local providers on the production runtime', () => {
    const staging = { ...productionEnv, APP_ENV: 'staging' };
    expect(loadEnv(staging)).toMatchObject({ APP_ENV: 'staging', ENABLE_SWAGGER: true });
    expect(localProvidersEnabled(loadEnv(staging))).toBe(false);
    expect(() => loadEnv({ ...staging, OTP_DEV_ECHO: 'true' })).toThrow(/OTP_DEV_ECHO/);
    const optedIn = loadEnv({ ...staging, ALLOW_STAGING_PROVIDERS: '1', OTP_DEV_ECHO: 'true', ENABLE_SWAGGER: 'false' });
    expect(localProvidersEnabled(optedIn)).toBe(true);
    expect(optedIn).toMatchObject({ OTP_DEV_ECHO: true, ENABLE_SWAGGER: false });
  });

  it('rejects invalid modes, boolean values and bootstrap phones', () => {
    expect(loadEnv({ ...validEnv, NODE_ENV: 'test' }).APP_ENV).toBe('development');
    expect(() => loadEnv({ ...validEnv, APP_ENV: 'test' })).toThrow(/APP_ENV/);
    expect(() => loadEnv({ ...validEnv, ALLOW_STAGING_PROVIDERS: 'yes' })).toThrow(/ALLOW_STAGING_PROVIDERS/);
    expect(() => loadBootstrapEnv({ ...validEnv, BOOTSTRAP_SUPER_ADMIN_PHONE: 'invalid' })).toThrow(/BOOTSTRAP_SUPER_ADMIN_PHONE/);
  });

  it('blocks direct production seeding and requires explicit consent for staging', () => {
    expect(() => shouldRunPilotSeed({ APP_ENV: 'production', ALLOW_STAGING_SEED: 'true' })).toThrow(/forbidden/);
    expect(() => shouldRunPilotSeed({ APP_ENV: 'staging' })).toThrow(/ALLOW_STAGING_SEED/);
    expect(shouldRunPilotSeed({ APP_ENV: 'staging', NODE_ENV: 'production', ALLOW_STAGING_SEED: 'true' })).toBe(true);
    expect(shouldRunPilotSeed({ NODE_ENV: 'test' })).toBe(true);
    expect(shouldRunPilotSeed({ APP_ENV: 'production', ALLOW_STAGING_SEED: 'true' }, true)).toBe(false);
    expect(shouldRunPilotSeed({ APP_ENV: 'staging' }, true)).toBe(false);
    expect(shouldRunPilotSeed({ APP_ENV: 'staging', ALLOW_STAGING_SEED: 'true' }, true)).toBe(true);
  });

  it('accepts explicit reverse proxy networks and rejects a trust-all value', () => {
    expect(loadEnv({ ...validEnv, TRUST_PROXY: '127.0.0.1, fd42::/64' }).TRUST_PROXY).toEqual(['127.0.0.1', 'fd42::/64']);
    expect(() => loadEnv({ ...validEnv, TRUST_PROXY: '0.0.0.0/0' })).toThrow(/TRUST_PROXY/);
    expect(() => loadEnv({ ...validEnv, TRUST_PROXY: 'true' })).toThrow(/TRUST_PROXY/);
  });

  it.each([
    ['JWT_ACCESS_SECRET', undefined],
    ['JWT_ACCESS_SECRET', 'homental-docker-access-secret-change-me-32chars'],
    ['JWT_REFRESH_SECRET', 'dev-refresh-secret-change-me-0123456789abcdef'],
    ['JWT_REFRESH_SECRET', productionEnv.JWT_ACCESS_SECRET],
    ['DATABASE_URL', validEnv.DATABASE_URL],
    ['DATABASE_URL', validEnv.DATABASE_URL.replace('homental_dev', '%68omental_dev')],
    ['DATABASE_URL', 'postgresql://postgres/fixture'],
    ['CORS_ORIGINS', undefined],
    ['CORS_ORIGINS', '*'],
    ['CORS_ORIGINS', 'http://localhost:3001'],
  ])('rejects an unsafe production %s', (key, value) => {
    expect(() => loadEnv({ ...productionEnv, [key]: value })).toThrow(new RegExp(key));
  });
});
