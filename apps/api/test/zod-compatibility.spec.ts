import { BadRequestException, InternalServerErrorException } from '@nestjs/common';
import { deliveryPolicySchema } from '@common/utils/delivery-policy';
import { envSchema, loadEnv } from '@config/env.schema';
import { parseB2BLines, snapshotB2BLines } from '@modules/partner-supply/b2b-supply-lines';
import {
  PLATFORM_CONFIG_DEFAULTS,
  validatePlatformConfig,
} from '@modules/admin-config/platform-config.schemas';
import {
  parseCatalogDocument,
  pricingSchemaZod,
  uiSchemaZod,
} from '@modules/security-services/catalog/catalog.schema';
import { parseManagedSplit } from '@modules/security-services/orders/managed-order-economics';
import { parseMeterReadings } from '@modules/security-services/orders/metered-adjustment-view';

const environment = {
  DATABASE_URL: 'postgresql://localhost/homental_fixture',
  REDIS_URL: 'redis://localhost',
  JWT_ACCESS_SECRET: 'test-only-access-fixture'.repeat(2),
  JWT_REFRESH_SECRET: 'test-only-refresh-fixture'.repeat(2),
};

describe('persisted JSON and environment contracts', () => {
  it('retains environment defaults, string coercion and unknown-key stripping', () => {
    const env = loadEnv({ ...environment, PORT: '3008', OTP_DEV_ECHO: '1', UNUSED_OPTION: 'ignored' });
    expect(env).toMatchObject({
      NODE_ENV: 'development', PORT: 3008, OTP_DEV_ECHO: true,
      OTP_TTL_SECONDS: 120, OTP_MAX_ATTEMPTS: 5, JWT_ACCESS_TTL: '15m', JWT_REFRESH_TTL: '30d',
      CORS_ORIGINS: 'http://localhost:3001,http://localhost:3002',
    });
    expect(env).not.toHaveProperty('UNUSED_OPTION');
    expect(loadEnv(environment).OTP_DEV_ECHO).toBe(false);
  });

  it('preserves the path and fail-fast behavior for a blank port', () => {
    const parsed = envSchema.safeParse({ ...environment, PORT: '' });
    expect(parsed.success).toBe(false);
    expect(parsed.error?.issues[0]?.path).toEqual(['PORT']);
    expect(() => loadEnv({ ...environment, PORT: '' })).toThrow(/PORT:/);
  });

  it('keeps pricing records and optional legacy fields alongside metered expressions', () => {
    const document = {
      $schema: 'fixture', currency: 'TOMAN', variables: { metres: 3, option: 'basic', enabled: true },
      hardware: {
        lineItems: [{
          ref: 'CABLE', labelFa: 'کابل', quantityCm: { var: 'metres' },
          unitPriceByOption: { variable: 'option', options: { basic: 123 } },
        }],
      },
      labor: { base: { labelFa: 'اجرت', amount: 0 }, perUnit: [], complexity: [] },
      dispatch: { base: { labelFa: 'اعزام', amount: 0 } },
      multipliersApplyTo: ['labor', 'dispatch'],
      range: { minAdjustPct: 0, maxAdjustPct: 0 },
    };
    expect(parseCatalogDocument(pricingSchemaZod, document, 'ساختار قیمت')).toEqual(document);
    expect(() => parseCatalogDocument(pricingSchemaZod, {
      ...document, multipliersApplyTo: ['hardware'],
    }, 'ساختار قیمت')).toThrow(/multipliersApplyTo\.0/);
  });

  it('keeps nested UI metadata and reports the same paths for invalid fields', () => {
    const field = { id: 'count', labelFa: 'تعداد', type: 'STEPPER', min: 2 };
    const step = { id: 'main', titleFa: 'اصلی', fields: [field] };
    const document = {
      $schema: 'fixture', titleFa: 'پیکربندی', properties: { custom: true },
      steps: [step],
    };
    expect(parseCatalogDocument(uiSchemaZod, document, 'ساختار فرم')).toEqual(document);
    const invalid = { ...document, steps: [{ ...step, fields: [{ ...field, type: 'INVALID' }] }] };
    expect(() => parseCatalogDocument(uiSchemaZod, invalid, 'ساختار فرم')).toThrow(/steps\.0\.fields\.0\.type/);
  });

  it('preserves strict platform configuration, optional priority fields and business refinements', () => {
    const { priorityThresholdBps: _priority, ...dispatch } = PLATFORM_CONFIG_DEFAULTS['dispatch.offer'] ?? {};
    expect(validatePlatformConfig('dispatch.offer', dispatch)).toEqual(dispatch);
    const split = PLATFORM_CONFIG_DEFAULTS['escrow.split'];
    expect(() => validatePlatformConfig('escrow.split', { ...split, extra: true })).toThrow(BadRequestException);
    expect(() => validatePlatformConfig('escrow.split', {
      platformCommissionRate: 0.7, warrantyReserveRate: 0.5,
    })).toThrow(/نرخ کمیسیون/);
  });

  it('reads historical UUID-shaped B2B snapshots and round-trips exact Toman strings', () => {
    const legacyId = '01234567-89ab-0000-0000-0123456789ab';
    const amount = '9007199254740993';
    const line = {
      lineKey: 'item', sellerOfferId: legacyId, sellerId: legacyId, sku: 'CABLE', titleFa: 'کابل',
      unit: 'METER', qty: 1, partnerUnitPrice: amount, lineTotal: amount,
    };
    const lines = parseB2BLines([line]);
    expect(lines[0]?.lineTotal).toBe(BigInt(amount));
    expect(snapshotB2BLines(lines)).toEqual([line]);
    expect(() => parseB2BLines([{ ...line, sellerOfferId: 'invalid' }])).toThrow(InternalServerErrorException);
  });

  it('preserves dynamic record keys in persisted managed revisions', () => {
    const value = {
      servicePackage: { price: '21', technicianPackageNet: '17', commission: '1', reserve: '1', freight: '1', allowance: '1' },
      shipments: [], meteredLabor: '0', total: '21', offerVersions: { 'offer-a': 1, 'offer-b': 3 },
    };
    expect(parseManagedSplit(value)).toMatchObject({ total: 21n, offerVersions: value.offerVersions });
    expect(() => parseManagedSplit({ ...value, offerVersions: { 'offer-a': '1' } })).toThrow(InternalServerErrorException);
  });

  it('preserves metered reading boundaries and string-valued freight', () => {
    const reading = { lineKey: 'cable', actualCm: 0, photoAssetId: 'asset' };
    expect(parseMeterReadings([{ ...reading, legacyNote: 'ignored' }])).toEqual([reading]);
    expect(() => parseMeterReadings([{ ...reading, actualCm: -1 }])).toThrow(InternalServerErrorException);
    const policy = { bikeMaxGrams: 1, bikeMaxCm3: 1, bikeToman: '0', carToman: '9007199254740993' };
    expect(deliveryPolicySchema.parse({ ...policy, legacyNote: 'ignored' })).toEqual(policy);
  });
});
