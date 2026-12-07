'use client';

import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { CUSTOMER_TABS, isCustomerTabActive } from '@/lib/customer-navigation';
import { useAuthStore } from '@/store/auth.store';

export function CustomerBottomNav() {
  const pathname = usePathname();
  const user = useAuthStore((s) => s.user);
  if (pathname === '/offline' || (user && user.role !== 'CUSTOMER')) return null;

  return (
    <nav aria-label="منوی پایین هومنتال" className="floating-nav grid-cols-5">
      {CUSTOMER_TABS.map(({ href, label, Icon }) => (
        <Link key={href} href={href} aria-current={isCustomerTabActive(pathname, href) ? 'page' : undefined} className="nav-tab">
          {href === '/configure' ? (
            <span className="center-action">
              <span className="grid h-7 w-7 place-items-center rounded-full bg-ink text-gold"><Icon size={18} /></span>
            </span>
          ) : <Icon size={19} />}
          <span className={href === '/configure' ? 'mt-7' : ''}>{label}</span>
        </Link>
      ))}
    </nav>
  );
}
