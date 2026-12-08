'use client';

import { useEffect } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { ShieldCheck } from 'lucide-react';
import { NotificationCenter } from '@homental/ui/notifications';
import { CUSTOMER_TABS, isCustomerTabActive } from '@/lib/customer-navigation';
import { useAuthStore } from '@/store/auth.store';
import { AccountButton } from './AccountButton';

export function CustomerHeader() {
  const pathname = usePathname();
  const user = useAuthStore((s) => s.user);
  const accessToken = useAuthStore((s) => s.accessToken);
  useEffect(() => { useAuthStore.getState().setHasHydrated(); }, []);

  if (pathname === '/offline') return null;
  const home = pathname === '/' && (!user || user.role === 'CUSTOMER');
  return (
    <header className={`safe-pt border-b border-slate-200/60 bg-surface ${home ? 'hidden md:block' : ''}`}>
      <div className="shell-row max-w-[var(--container-customer)]">
        <Link href="/" className="header-link text-section text-heading">
          <span className="brand-mark"><ShieldCheck aria-hidden="true" size={24} /></span>
          هومنتال
        </Link>
        <nav aria-label="مسیرهای هومنتال" className="hidden items-center gap-1 md:flex">
          {CUSTOMER_TABS.map(({ href, label }) => (
            <Link key={href} href={href} aria-current={isCustomerTabActive(pathname, href) ? 'page' : undefined}
              className="desktop-tab">
              {label}
            </Link>
          ))}
        </nav>
        {!home && <div className="flex items-center gap-1">
          {user && accessToken && <NotificationCenter key={user.id} accessToken={accessToken} />}
          <AccountButton />
        </div>}
      </div>
    </header>
  );
}
