import Link from 'next/link';
import { ArrowLeft, ChevronLeft, ShieldCheck } from 'lucide-react';
import { CUSTOMER_SHORTCUTS } from '@/lib/customer-navigation';
import { SectionHeader } from '@homental/ui';

function AdvisorHero() {
  return (
    <section aria-labelledby="advisor-title" className="advisor-hero isolate overflow-hidden rounded-card px-6 py-8 text-white shadow-card sm:px-10 sm:py-10">
      <div aria-hidden="true" className="advisor-optic"><span /></div>
      <div className="relative max-w-[72%] space-y-3 sm:max-w-[60%]">
        <p className="flex items-center gap-2 text-xs font-bold text-primary-100"><ShieldCheck size={16} className="text-gold" /> مشاور امنیت هومنتال</p>
        <h1 id="advisor-title" className="text-display font-black">برای امنیت محل شما<br />چه تجهیزاتی لازم است؟</h1>
        <p className="max-w-sm text-xs leading-6 text-primary-100 sm:text-sm">خدمات مناسب را انتخاب کنید و هزینه تجهیزات و نصب را ببینید.</p>
        <Link href="/configure" className="btn-gold !mt-5 rounded-full px-5 text-sm">شروع مشاوره هوشمند <ArrowLeft size={17} /></Link>
      </div>
    </section>
  );
}

function QuickAccess() {
  return (
    <section aria-labelledby="quick-title" className="space-y-4">
      <SectionHeader id="quick-title">دسترسی سریع</SectionHeader>
      <div className="grid gap-2 sm:grid-cols-3">
        {CUSTOMER_SHORTCUTS.map(({ href, label, Icon }) => (
          <Link key={href} href={href} className="flex min-h-14 min-w-0 items-center gap-3 rounded-2xl border border-slate-200/80 bg-surface px-4 py-3 text-sm font-bold text-slate-700 hover:border-primary-300 hover:text-primary-700">
            <Icon size={18} className="shrink-0" /><span className="min-w-0 [overflow-wrap:anywhere]">{label}</span><ChevronLeft size={15} className="ms-auto text-slate-500" />
          </Link>
        ))}
      </div>
    </section>
  );
}

export const HOME_MODULES = [
  { id: 'advisor', content: <AdvisorHero />, showDuringSearch: false },
  { id: 'catalog', showDuringSearch: true },
  { id: 'shortcuts', content: <QuickAccess />, showDuringSearch: false },
] as const;
