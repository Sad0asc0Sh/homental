'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { CUSTOMER_TABS, isCustomerTabActive } from '@/lib/customer-navigation';
import { useAuthStore } from '@/store/auth.store';
import { AccountButton } from './AccountButton';

export function CustomerHeader() {
  const pathname = usePathname();
  const user = useAuthStore((s) => s.user);
  useEffect(() => { useAuthStore.getState().setHasHydrated(); }, []);

  if (pathname === '/offline') return null;
  const home = pathname === '/' && (!user || user.role === 'CUSTOMER');
  return (
    <header className={`safe-pt border-b border-slate-200/60 bg-surface ${home ? 'hidden md:block' : ''}`}>
      <div className="mx-auto flex max-w-5xl items-center justify-between gap-4 px-4 py-3 md:px-8">
        <Link href="/" className="flex items-center gap-2.5 text-xl font-black text-ink">
          <span className="grid h-10 w-10 place-items-center rounded-2xl bg-ink text-gold"><ShieldCheck size={24} /></span>
          هومنتال
        </Link>
        <nav aria-label="مسیرهای هومنتال" className="hidden items-center gap-1 md:flex">
          {CUSTOMER_TABS.map(({ href, label }) => (
            <Link key={href} href={href} aria-current={isCustomerTabActive(pathname, href) ? 'page' : undefined}
              className="rounded-full px-4 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-50 aria-[current=page]:bg-primary-50 aria-[current=page]:text-primary-700">
              {label}
            </Link>
          ))}
        </nav>
        {!home && <AccountButton />}
      </div>
    </header>
  );
}
