'use client';

import { useEffect } from 'react';
import { Loader2 } from 'lucide-react';
import { PillarsShowcase, LOCATION_OPTIONS } from '@/components/catalog/catalog-parts';
import { AdvisoryBanner } from '@/components/advisor/AdvisoryBanner';
import { StickyLiveBar } from '@/components/advisor/StickyLiveBar';
import { DynamicServiceConfigurator } from '@/components/configurator/DynamicServiceConfigurator';
import { enabledServiceKeys, useAdvisorStore } from '@/store/advisor.store';
import { locationIcon } from '@homental/shared';
import { toPersianDigits } from '@homental/shared';
import type { LocationType } from '@homental/shared';

/** Compact building-context bar — only for locations whose advisory rules read context. */
function BuildingContextBar() {
  const locationType = useAdvisorStore((s) => s.locationType);
  const buildingContext = useAdvisorStore((s) => s.buildingContext);
  const setBuildingContextValue = useAdvisorStore((s) => s.setBuildingContextValue);
  const unitsCount = typeof buildingContext['unitsCount'] === 'number' ? buildingContext['unitsCount'] : 0;

  const relevant =
    locationType === 'APARTMENT' || locationType === 'PARKING' || locationType === 'WAREHOUSE';
  if (!relevant) return null;

  const Icon = locationIcon((locationType ?? 'APARTMENT') as LocationType);
  const label = LOCATION_OPTIONS.find((option) => option.value === locationType)?.labelFa ?? '';
  return (
    <div className="card flex items-center justify-between gap-4">
      <div className="flex items-center gap-3">
        <span className="flex h-9 w-9 items-center justify-center rounded-lg bg-primary-50 text-primary-700">
          <Icon size={18} />
        </span>
        <div>
          <p className="text-sm font-bold text-slate-700">{label}</p>
          <p className="text-xs text-slate-500">
            {locationType === 'APARTMENT'
              ? 'تعداد واحدها — برای تشخیص جک پارکینگ مشترک'
              : 'تعداد واحدها / بار تردد — برای پیشنهاد ارتقای جک'}
          </p>
        </div>
      </div>
      <input
        type="number"
        inputMode="numeric"
        min={0}
        value={unitsCount}
        onChange={(event) => setBuildingContextValue('unitsCount', Number(event.target.value))}
        className="tabular-fa w-24 rounded-xl border border-slate-200 px-3 py-2 text-center font-bold focus:border-primary-400 focus:outline-none"
        placeholder={toPersianDigits('۰')}
      />
    </div>
  );
}

export default function ConfigurePage() {
  const catalog = useAdvisorStore((s) => s.catalog);
  const locationType = useAdvisorStore((s) => s.locationType);
  const selected = useAdvisorStore((s) => s.selected);
  const toggleService = useAdvisorStore((s) => s.toggleService);
  const isLoadingCatalog = useAdvisorStore((s) => s.isLoadingCatalog);
  const submitted = useAdvisorStore((s) => Boolean(s.selectedOrderId));
  const isEvaluating = useAdvisorStore((s) => s.isEvaluating);
  const evaluateError = useAdvisorStore((s) => s.evaluateError);
  const loadCatalog = useAdvisorStore((s) => s.loadCatalog);

  useEffect(() => {
    const draft = useAdvisorStore.getState();
    if (!draft.catalog) void draft.loadCatalog(draft.locationType, false);
    else if (draft.locationType) void draft.evaluate();
  }, []);

  const chosen = catalog?.pillars.flatMap((p) => p.services).filter((s) => selected[s.key]?.enabled) ?? [];

  return (
    <main className="mx-auto max-w-3xl px-4 pb-56 pt-6 md:pb-40">
      <header className="mb-6 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-primary-950">اتاق طراحی امنیت</h1>
          <p className="text-xs text-slate-500">
            سرویس‌ها را ترکیب کنید؛ کارنامه امنیتی و قیمت به‌صورت زنده به‌روز می‌شود.
          </p>
        </div>
        {isEvaluating ? <Loader2 size={18} className="animate-spin text-primary-400" /> : null}
      </header>

      <div className="mb-6 space-y-4">
        <div className="card flex flex-wrap items-center justify-between gap-3">
          <label htmlFor="advisor-location" className="text-sm font-bold">برای چه مکانی طراحی می‌کنید؟</label>
          <select id="advisor-location" value={locationType ?? ''} disabled={!catalog || isLoadingCatalog}
            onChange={(event) => void loadCatalog(event.target.value as LocationType, enabledServiceKeys(useAdvisorStore.getState()).length === 0)}
            className="min-h-11 rounded-xl border border-slate-200 bg-surface px-3 text-sm">
            <option value="" disabled>انتخاب نوع مکان</option>
            {LOCATION_OPTIONS.map((option) => (
              <option key={option.value} value={option.value} disabled={chosen.some((s) => !s.supportedLocationTypes.includes(option.value))}>
                {option.labelFa}
              </option>
            ))}
          </select>
          {submitted && <button type="button" className="btn-ghost" onClick={() => {
            useAdvisorStore.getState().reset();
            void loadCatalog(null, false);
          }}>شروع طراحی جدید</button>}
        </div>
        {evaluateError ? (
          <div className="rounded-2xl border-2 border-red-200 bg-red-50 p-4 text-sm font-bold leading-6 text-red-600">
            {evaluateError}
            <button
              type="button"
              onClick={() => {
                void loadCatalog(locationType, false);
              }}
              className="btn-primary mt-3"
            >
              تلاش مجدد
            </button>
          </div>
        ) : null}
        <BuildingContextBar />
        <PillarsShowcase
          catalog={catalog}
          selected={selected}
          onToggle={toggleService}
        />
      </div>

      <h2 className="mb-3 text-lg font-extrabold text-slate-800">پیکربندی سرویس‌های انتخابی</h2>
      <div className="mb-6">
        <DynamicServiceConfigurator />
      </div>

      <h2 className="mb-3 text-lg font-extrabold text-slate-800">پیشنهادهای هوشمند هومنتال</h2>
      <div className="mb-4">
        <AdvisoryBanner />
      </div>

      <StickyLiveBar ctaHref="/brief" />
    </main>
  );
}
