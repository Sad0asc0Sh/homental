'use client';

import { useState } from 'react';
import Link from 'next/link';
import { ChevronUp, Loader2 } from 'lucide-react';
import { Dialog } from '@homental/ui/dialog';
import { MoneyDisplay } from '@homental/ui';
import { toPersianDigits } from '@homental/shared';
import { useAdvisorStore } from '@/store/advisor.store';
import type { ReadinessScore } from '@homental/shared';

const PILLAR_LABELS: Array<{ key: 'physical' | 'intrusion' | 'monitoring'; labelFa: string }> = [
  { key: 'physical', labelFa: 'فیزیکی' },
  { key: 'intrusion', labelFa: 'هشدار نفوذ' },
  { key: 'monitoring', labelFa: 'نظارت تصویری' },
];

export function readinessColor(total: number): string {
  if (total >= 85) return 'text-emerald-500';
  if (total >= 60) return 'text-sky-500';
  if (total >= 35) return 'text-amber-500';
  return 'text-red-500';
}

function ReadinessRing({ readiness, size = 64 }: { readiness: ReadinessScore | null; size?: number }) {
  const total = readiness?.total ?? 0;
  const color = readinessColor(total);
  const radius = size / 2 - 5;
  const circumference = 2 * Math.PI * radius;
  const offset = circumference * (1 - total / 100);
  return (
    <div className="relative" style={{ width: size, height: size }}>
      <svg width={size} height={size} className="-rotate-90">
        <circle cx={size / 2} cy={size / 2} r={radius} stroke="rgb(var(--edge))" strokeWidth={5} fill="none" />
        <circle
          cx={size / 2}
          cy={size / 2}
          r={radius}
          stroke="currentColor"
          className={color}
          strokeWidth={5}
          fill="none"
          strokeLinecap="round"
          strokeDasharray={circumference}
          strokeDashoffset={offset}
          style={{ transition: 'stroke-dashoffset 500ms ease, stroke 300ms' }}
        />
      </svg>
      <span className={`tabular-fa absolute inset-0 flex items-center justify-center text-lg font-extrabold ${color}`}>
        {toPersianDigits(total)}
      </span>
    </div>
  );
}

function PillarDrawer({ onClose }: { onClose: () => void }) {
  const readiness = useAdvisorStore((s) => s.readiness);
  return (
    <Dialog title="کارنامه سه رکن امنیت" onClose={onClose} size="sheet">
      <div className="space-y-4">
        {PILLAR_LABELS.map((pillar) => {
          const score = readiness?.[pillar.key] ?? 0;
          return (
            <div key={pillar.key}>
              <div className="mb-1 flex items-center justify-between text-sm">
                <span className="font-bold text-slate-700">{pillar.labelFa}</span>
                <span className={`tabular-fa font-extrabold ${readinessColor(score)}`}>{toPersianDigits(score)}/۱۰۰</span>
              </div>
              <div className="h-2.5 rounded-full bg-slate-100">
                <div
                  className="h-2.5 rounded-full bg-primary-700 transition-all duration-500"
                  style={{ width: `${score}%` }}
                />
              </div>
            </div>
          );
        })}
        <p className="rounded-xl bg-slate-50 p-3 text-center text-xs text-slate-600">
          وضعیت کلی: <span className={`font-extrabold ${readinessColor(readiness?.total ?? 0)}`}>{readiness?.levelFa ?? '—'}</span>
        </p>
      </div>
    </Dialog>
  );
}

/** The estimate stays within its page and clears the floating navigation. */
export function StickyLiveBar({ ctaHref }: { ctaHref: string }) {
  const readiness = useAdvisorStore((s) => s.readiness);
  const pricing = useAdvisorStore((s) => s.pricing);
  const isEvaluating = useAdvisorStore((s) => s.isEvaluating);
  const [drawerOpen, setDrawerOpen] = useState(false);

  const surgeMultiplier = pricing?.factors.surge.multiplier ?? 1;
  const urgencyMultiplier = pricing?.factors.urgency.multiplier ?? 1;

  return (
    <>
      {drawerOpen ? <PillarDrawer onClose={() => setDrawerOpen(false)} /> : null}
      <div className="sticky-action-bar">
        <div className="mx-auto flex max-w-3xl flex-wrap items-center gap-2 sm:gap-4">
          <button
            type="button"
            onClick={() => setDrawerOpen(true)}
            className="relative flex flex-col items-center"
            aria-label="کارنامه سه رکن امنیت"
          >
            <ReadinessRing readiness={readiness} />
            <ChevronUp size={14} className="text-slate-400" />
          </button>

          <div className="min-w-[7rem] flex-1">
            <p className="text-[11px] text-slate-500">برآورد زنده هومنتال</p>
            <p className="tabular-fa break-words text-base font-extrabold text-primary-950">
              {pricing ? (
                <>
                  <MoneyDisplay value={pricing.estimatedMin} style="compact" /> <span className="text-sm font-normal text-slate-400">تا</span>{' '}
                  <MoneyDisplay value={pricing.estimatedMax} style="compact" />
                </>
              ) : (
                '—'
              )}
              {isEvaluating ? <Loader2 size={14} className="ms-1 inline animate-spin text-slate-400" /> : null}
            </p>
            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
              {pricing && pricing.summary.bundleDiscountPercent > 0 ? (
                <span className="chip bg-emerald-50 text-emerald-700">
                  تخفیف پکیج {pricing.summary.bundleDiscountPercent}٪
                </span>
              ) : null}
              {surgeMultiplier > 1 || urgencyMultiplier > 1 ? (
                <span className="chip bg-amber-50 text-amber-700">
                  ضریب ×{(surgeMultiplier * urgencyMultiplier).toFixed(2)} (اجرت و اعزام فقط)
                </span>
              ) : null}
            </div>
          </div>

          <Link href={ctaHref} className="btn-primary max-w-full text-sm">
            {ctaHref === '/brief' ? 'مشاهده کارنامه' : 'ویرایش طراحی'}
          </Link>
        </div>
      </div>
    </>
  );
}
