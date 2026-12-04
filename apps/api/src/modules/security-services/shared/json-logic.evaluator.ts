import { BadRequestException, Injectable } from '@nestjs/common';
import {
  add_operation as addJsonLogicOperation,
  apply as jsonLogicApply,
  is_logic as isJsonLogic,
} from 'json-logic-js';
import { fitsJsonLimits } from '@common/validation/json-limits';

const RULE_LIMITS = { depth: 24, nodes: 512, entries: 128 };
const collectionOperators = new Set(['map', 'filter', 'reduce', 'all', 'some', 'none']);

// Called only after the bounded shape check. Object literals are inert in JSON Logic.
function safeOperators(value: unknown, inCollection = false): boolean {
  if (Array.isArray(value)) return value.every((item: unknown) => safeOperators(item, inCollection));
  if (!value || typeof value !== 'object' || !isJsonLogic(value)) return true;
  const entries: [string, unknown][] = Object.entries(value);
  const [entry] = entries;
  if (!entry) return true;
  const [operator, operands] = entry;
  const scansCollection = collectionOperators.has(operator);
  if (operator === 'log' || (inCollection && (scansCollection || operator === 'cat' || operator === 'merge'))) {
    return false;
  }
  return safeOperators(operands, inCollection || scansCollection);
}

function applyRule(value: unknown, data: unknown): unknown {
  if (Array.isArray(value)) return value.map((item: unknown) => applyRule(item, data));
  return isJsonLogic(value) ? jsonLogicApply(value, data) : value;
}

/**
 * Custom JSON-Logic operators required by ARCHITECTURE.md Invariant 4.
 *
 * `ceil` accepts both `{ "ceil": expr }` and `{ "ceil": [expr] }` (used by the
 * seeded pricing schemas for per-meter quantities). `max` accepts an argument
 * list and is CRITICAL for quantity clamping:
 *   { "max": [0, { "-": [{ "var": "remoteCount" }, 1] }] }
 * prevents negative quantities from SUBTRACTING money from quotes.
 *
 * Both are built into json-logic-js; registering them here keeps the dialect
 * explicit (and works with alternative engines later).
 */
addJsonLogicOperation('ceil', (value: unknown) => Math.ceil(Number(value)));
addJsonLogicOperation('max', (...values: unknown[]) =>
  Math.max(...values.map((v) => Number(v))),
);

/** Shared JSON-Logic dialect for the Advisory AND Pricing engines (Invariant 4). */
@Injectable()
export class JsonLogicEvaluator {
  private apply(rule: unknown, data: unknown): unknown {
    if (!fitsJsonLimits(rule, RULE_LIMITS) || !safeOperators(rule)) {
      throw new BadRequestException('قاعده JSON-Logic از محدودیت مجاز ساختار یا عملیات عبور کرده است.');
    }
    return applyRule(rule, data);
  }

  evaluateString(rule: unknown, data: unknown): string {
    const result = this.apply(rule, data);
    if (typeof result !== 'string' || result.length === 0) {
      throw new Error('JSON-Logic SKU evaluation must produce a nonempty string');
    }
    return result;
  }

  /** Evaluates a rule document to a truthy/falsy boolean. */
  evaluateBoolean(rule: unknown, data: unknown): boolean {
    return Boolean(this.apply(rule, data));
  }

  /** Evaluates a rule document to a finite number (NaN/Infinity are rejected). */
  evaluateNumber(rule: unknown, data: unknown): number {
    const result = Number(this.apply(rule, data));
    if (!Number.isFinite(result)) {
      throw new Error('JSON-Logic numeric evaluation produced a non-finite value');
    }
    return result;
  }

  /**
   * Dry-run validation for admin-created rules/schemas: structural checks plus
   * an actual evaluation against an empty facts document. Throws a Persian 400.
   */
  validateLogic(rule: unknown): void {
    if (rule === null || rule === undefined || typeof rule !== 'object') {
      throw new BadRequestException({
        statusCode: 400,
        message: 'قاعده JSON-Logic باید یک آبجکت (یا آرایه‌ای از قواعد) باشد.',
      });
    }
    try {
      this.apply(rule, {});
    } catch (error: unknown) {
      if (error instanceof BadRequestException) throw error;
      throw new BadRequestException({
        statusCode: 400,
        message: `ساختار قاعده JSON-Logic نامعتبر است: ${error instanceof Error ? error.message : String(error)}`,
      });
    }
  }
}
