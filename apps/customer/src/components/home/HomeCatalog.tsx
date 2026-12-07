'use client';

import { useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Button, Feedback, SectionHeader } from '@homental/ui';
import { ArrowUpLeft, RefreshCw } from 'lucide-react';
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
      <SectionHeader id="catalog-title" aside={catalog && <span role="status" className="tabular-fa text-caption text-muted">{toPersianDigits(results.length)} خدمت</span>}>
        {terms.length ? 'نتایج جستجو' : 'خدمات امنیتی'}
      </SectionHeader>
      {failed ? (
        <Feedback kind="error" action={<Button variant="secondary" onClick={() => setAttempt((n) => n + 1)}><RefreshCw size={15} /> تلاش دوباره</Button>}>
          دریافت فهرست خدمات ممکن نشد.
        </Feedback>
      ) : !catalog ? (
        <Feedback kind="loading">در حال دریافت خدمات…</Feedback>
      ) : !results.length ? (
        <Feedback kind="empty">{terms.length ? 'خدمتی با این عبارت پیدا نشد.' : 'در حال حاضر خدمتی برای این مکان ثبت نشده است.'}</Feedback>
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
                <span className="mt-auto text-card font-extrabold text-heading">{service.titleFa}</span>
                <span className="mt-1 text-caption text-muted">{pillar.titleFa}</span>
              </button>
            );
          })}
        </div>
      )}
    </section>
  );
}
