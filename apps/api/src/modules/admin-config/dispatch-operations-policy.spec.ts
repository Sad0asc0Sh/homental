import { DISPATCH_OPERATIONS_KEY, dispatchOperationsPolicy } from './dispatch-operations-policy';
import { validatePlatformConfig } from './platform-config.schemas';

it('defines a 30-minute SLA and a default dispatch base fee for existing databases', () => {
  expect(dispatchOperationsPolicy(undefined)).toEqual({ assignedTimeoutMinutes: 30, baseFeeToman: '180000' });
  expect(validatePlatformConfig(DISPATCH_OPERATIONS_KEY, { assignedTimeoutMinutes: 15, cancellationVisitFeeToman: '0' }))
    .toEqual({ assignedTimeoutMinutes: 15, baseFeeToman: '180000', cancellationVisitFeeToman: '0' });
});

it.each([{ assignedTimeoutMinutes: 0 }, { cancellationVisitFeeToman: '1.9' }, { baseFeeToman: '9223372036854775808' }])(
  'rejects invalid dispatch policy values %j', (value) => expect(() => validatePlatformConfig(DISPATCH_OPERATIONS_KEY, value)).toThrow(),
);
