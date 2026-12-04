'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { ArrowUpLeft, Loader2, RefreshCw, SearchX } from 'lucide-react';
import { api } from '@homental/api-client';
import { serviceIcon, toPersianDigits, type CatalogResponse, type ServiceKey } from '@homental/shared';
import { useAdvisorStore } from '@/store/advisor.store';

const PILLAR_TINT: Record<string, string> = {
  PHYSICAL: 'bg-gold-50 text-ink',
  INTRUSION: 'bg-primary-50 text-primary-700',
  MONITORING: 'bg-ink text-white',
};

function searchText(value: string) {
  return value.normalize('NFKC').toLowerCase().replace(/[كيى]/g, (c) => c === 'ك' ? 'ک' : 'ی')
    .replace(/[\u064b-\u065f\u0670\u0640\s\u200c-\u200f-]/g, '');
}

export function HomeCatalog({ query }: { query: string }) {
  const router = useRouter();
  const locationType = useAdvisorStore((s) => s.locationType);
  const [attempt, setAttempt] = useState(0);
  const [result, setResult] = useState<{
    location: typeof locationType;
    attempt: number;
    catalog: CatalogResponse | null;
  } | null>(null);
  const currentResult = result && result.location === locationType && result.attempt === attempt ? result : null;
  const catalog = currentResult?.catalog ?? null;
  const failed = currentResult !== null && catalog === null;

  useEffect(() => {
    let current = true;
    void api.catalogSchemas(locationType ?? undefined).then((data) => {
      if (current) setResult({ location: locationType, attempt, catalog: data });
    }).catch(() => {
      if (current) setResult({ location: locationType, attempt, catalog: null });
    });
    return () => { current = false; };
  }, [locationType, attempt]);

  function openService(key: ServiceKey) {
    const advisor = useAdvisorStore.getState();
    if (!advisor.selected[key]?.enabled) advisor.toggleService(key);
    router.push('/configure');
  }

  const terms = query.trim().split(/\s+/).map(searchText).filter(Boolean);
  const results = catalog?.pillars.flatMap((pillar) => pillar.services.filter((service) => {
    const text = searchText([pillar.titleFa, service.titleFa, service.subtitleFa, service.descriptionFa, service.key].join(' '));
    return terms.every((term) => text.includes(term));
  }).map((service) => ({ pillar, service }))) ?? [];

  return (
    <section id="home-catalog" aria-labelledby="catalog-title" className="space-y-4">
      <div className="flex items-baseline justify-between gap-3">
        <h2 id="catalog-title" className="text-lg font-black text-ink sm:text-xl">{terms.length ? 'نتایج جستجو' : 'خدمات امنیتی'}</h2>
        {catalog && <span role="status" className="tabular-fa text-xs text-slate-500">{toPersianDigits(results.length)} خدمت</span>}
      </div>
      {failed ? (
        <div role="alert" className="card flex flex-wrap items-center justify-between gap-3 text-sm">
          دریافت فهرست خدمات ممکن نشد.
          <button type="button" onClick={() => setAttempt((n) => n + 1)} className="btn-ghost"><RefreshCw size={15} /> تلاش دوباره</button>
        </div>
      ) : !catalog ? (
        <p role="status" className="card flex items-center justify-center gap-2 py-8 text-sm text-slate-500"><Loader2 size={18} className="animate-spin" /> در حال دریافت خدمات…</p>
      ) : !results.length ? (
        <p role="status" className="card flex items-center justify-center gap-2 py-8 text-sm text-slate-600"><SearchX size={19} /> {terms.length ? 'خدمتی با این عبارت پیدا نشد.' : 'در حال حاضر خدمتی برای این مکان ثبت نشده است.'}</p>
      ) : (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-4">
          {results.map(({ pillar, service }) => {
            const Icon = serviceIcon(service.iconKey);
            return (
              <button key={service.key} type="button" onClick={() => openService(service.key)}
                className="card group flex min-h-36 flex-col items-start text-start transition hover:-translate-y-0.5 hover:ring-primary-300 active:translate-y-0 sm:min-h-40">
                <span className="mb-4 flex w-full items-start justify-between gap-2">
                  <span className={`grid h-12 w-12 place-items-center rounded-2xl ${PILLAR_TINT[pillar.pillar] ?? 'bg-primary-50 text-primary-700'}`}><Icon size={25} strokeWidth={1.7} /></span>
                  <ArrowUpLeft aria-hidden size={15} className="text-slate-500 transition-transform group-hover:-translate-x-0.5" />
                </span>
                <span className="mt-auto text-sm font-extrabold text-ink sm:text-base">{service.titleFa}</span>
                <span className="mt-1 text-xs leading-5 text-slate-500">{pillar.titleFa}</span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
