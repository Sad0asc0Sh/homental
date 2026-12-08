import { z } from 'zod';

export const DISPATCH_OPERATIONS_KEY = 'dispatch.operations';
export const DEFAULT_DISPATCH_OPERATIONS = { baseFeeToman: '180000', assignedTimeoutMinutes: 30 };

const toman = z.string().regex(/^(0|[1-9]\d{0,18})$/)
  .refine((value) => /^\d+$/.test(value) && BigInt(value) <= 9_223_372_036_854_775_807n);

export const dispatchOperationsSchema = z.object({
  baseFeeToman: toman.default(DEFAULT_DISPATCH_OPERATIONS.baseFeeToman),
  cancellationVisitFeeToman: toman.optional(),
  assignedTimeoutMinutes: z.number().int().min(1).max(1440).default(DEFAULT_DISPATCH_OPERATIONS.assignedTimeoutMinutes),
}).strict();

export function dispatchOperationsPolicy(value: unknown) {
  const parsed = dispatchOperationsSchema.safeParse(value);
  return parsed.success ? parsed.data : dispatchOperationsSchema.parse({});
}
