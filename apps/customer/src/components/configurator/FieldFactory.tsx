'use client';

import { IconButton, Switch } from '@homental/ui';
import { Minus, Plus } from 'lucide-react';
import { toPersianDigits } from '@homental/shared';
import type { UiField } from '@homental/shared';

interface FieldFactoryProps {
  field: UiField;
  value: unknown;
  onChange: (value: unknown) => void;
}

/**
 * Renders ONE uiSchema field (STEPPER | CHIPS | SWITCH) and pipes changes
 * back into the store — 100% schema-driven, zero service-specific branches.
 */
export function FieldFactory({ field, value, onChange }: FieldFactoryProps) {
  if (field.type === 'STEPPER') {
    const min = field.min ?? 0;
    const max = field.max ?? 99;
    const step = field.step ?? 1;
    const numeric = typeof value === 'number' ? value : (field.default as number ?? min);
    const clamp = (next: number) => Math.min(max, Math.max(min, next));
    return (
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-input border border-slate-200 px-4 py-3">
        <div>
          <p className="text-sm font-bold text-slate-700">{field.labelFa}</p>
          {field.descriptionFa ? (
            <p className="text-xs text-slate-500">{field.descriptionFa}</p>
          ) : null}
        </div>
        <div className="flex items-center gap-1">
          <IconButton label={'کاهش ' + field.labelFa} disabled={numeric <= min} onClick={() => onChange(clamp(numeric - step))}><Minus size={16} /></IconButton>
          <span className="tabular-fa min-w-16 text-center text-lg font-extrabold text-primary-900">
            {toPersianDigits(numeric)}
            {field.unitFa ? <span className="ms-1 text-xs font-normal text-slate-500">{field.unitFa}</span> : null}
          </span>
          <IconButton label={'افزایش ' + field.labelFa} disabled={numeric >= max} onClick={() => onChange(clamp(numeric + step))}><Plus size={16} /></IconButton>
        </div>
      </div>
    );
  }

  if (field.type === 'SWITCH') {
    const active = Boolean(value ?? field.default ?? false);
    return (
      <Switch checked={active} label={field.labelFa} description={field.descriptionFa ?? undefined} onClick={() => onChange(!active)} />
    );
  }

  // CHIPS (SINGLE | MULTI)
  const isMulti = field.select === 'MULTI';
  const selectedValues: string[] = isMulti
    ? Array.isArray(value)
      ? (value as string[])
      : []
    : [];
  const singleValue = typeof value === 'string' ? value : (field.default as string | undefined);
  return (
    <div className="space-y-2">
      <p className="text-sm font-bold text-slate-700">{field.labelFa}</p>
      {field.descriptionFa ? <p className="text-xs text-slate-500">{field.descriptionFa}</p> : null}
      <div className="flex flex-wrap gap-2">
        {(field.options ?? []).map((option) => {
          const active = isMulti
            ? selectedValues.includes(option.value)
            : singleValue === option.value;
          return (
            <button
              key={option.value}
              type="button"
              onClick={() => {
                if (isMulti) {
                  onChange(
                    active
                      ? selectedValues.filter((v) => v !== option.value)
                      : [...selectedValues, option.value],
                  );
                } else {
                  onChange(option.value);
                }
              }}
              aria-pressed={active}
              className="choice-chip"
            >
              <span className="font-bold">{option.labelFa}</span>
              {option.hintFa ? <span className="text-caption">— {option.hintFa}</span> : null}
            </button>
          );
        })}
      </div>
    </div>
  );
}
