'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { Loader2, ShieldCheck } from 'lucide-react';
import { SmartBriefView } from '@/components/brief/SmartBriefView';
import { StickyLiveBar } from '@/components/advisor/StickyLiveBar';
import { LocationCards } from '@/components/catalog/catalog-parts';
import { useAdvisorStore } from '@/store/advisor.store';
import type { LocationType } from '@homental/shared';

export default function BriefPage() {
  const locationType = useAdvisorStore((s) => s.locationType);
  const selected = useAdvisorStore((s) => s.selected);
  const readiness = useAdvisorStore((s) => s.readiness);
  const error = useAdvisorStore((s) => s.evaluateError);
  const [pickedLocation, setPickedLocation] = useState<LocationType | null>(null);
  const [attempt, setAttempt] = useState(0);
  const targetLocation = pickedLocation ?? locationType;

  useEffect(() => {
    if (!targetLocation) return;
    const draft = useAdvisorStore.getState();
    if (!draft.catalog || draft.locationType !== targetLocation) {
      // A successful catalog load schedules evaluation with the saved answers.
      void draft.loadCatalog(targetLocation, false);
    } else if (!draft.isLoadingCatalog && !draft.isEvaluating) {
      void draft.evaluate();
    }
  }, [targetLocation, attempt]);

  const showBrief = readiness !== null;
  const showError = targetLocation !== null && error !== null;
  const retry = () => setAttempt((value) => value + 1);

  return (
    <main className="mx-auto max-w-3xl space-y-5 px-4 pb-56 pt-6 md:pb-44">
      <header className="mb-1 flex items-center justify-between">
        <div>
          <h1 className="text-xl font-extrabold text-primary-950">کارنامه امنیتی و ثبت سفارش</h1>
          <p className="text-xs text-slate-500">خروجی مهندسی پیکربندی شما — آماده اعزام کارشناس</p>
        </div>
        <Link href="/configure" className="btn-ghost">
          بازگشت به پیکربندی
        </Link>
      </header>

      {showError ? (
        <div role="alert" className="card flex flex-wrap items-center justify-between gap-3">
          <p className="text-sm font-bold text-red-700">{showBrief && error ? error : 'دریافت کارنامه ناموفق بود.'}</p>
          <button type="button" className="btn-ghost" onClick={retry}>
            تلاش مجدد
          </button>
        </div>
      ) : null}

      {!locationType && (!targetLocation || showError) ? (
        <section className="space-y-3">
          <div className="card flex items-center gap-3">
            <ShieldCheck size={20} className="text-primary-700" />
            <p className="text-sm font-bold text-slate-700">
              ابتدا مکان را انتخاب کنید تا کارنامه امنیتی ساخته شود:
            </p>
          </div>
          <LocationCards onSelect={(location) => {
            if (location === targetLocation) retry();
            else setPickedLocation(location);
          }} />
        </section>
      ) : null}

      {targetLocation && !showBrief && !showError ? (
        <p role="status" className="card flex items-center justify-center gap-2 py-10 text-sm text-slate-500">
          <Loader2 aria-hidden="true" size={22} className="animate-spin" />
          در حال آماده‌سازی کارنامه…
        </p>
      ) : null}

      {showBrief ? <SmartBriefView /> : null}

      {showBrief && selected && Object.keys(selected).length === 0 ? (
        <div className="card text-center text-sm text-slate-500">
          هنوز سرویسی پیکربندی نکرده‌اید —{' '}
          <Link href="/configure" className="font-bold text-primary-700">
            رفتن به اتاق طراحی امنیت
          </Link>
        </div>
      ) : null}

      <StickyLiveBar ctaHref="/configure" />
    </main>
  );
}
