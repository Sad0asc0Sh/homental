'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LogIn, LogOut, ShieldCheck } from 'lucide-react';
import { NotificationCenter } from '@homental/ui/notifications';
import { AuthModal } from '@/components/auth/AuthModal';
import { activePartnerTab, getPartnerRoleConfig } from '@/lib/role-registry';
import { useAuthStore } from '@/store/auth.store';
import { ConnectionStatusPill } from './ConnectionStatusPill';
import { FieldModeToggle } from './FieldModeToggle';

export function PartnersHeader() {
  const pathname = usePathname();
  const user = useAuthStore((s) => s.user);
  const accessToken = useAuthStore((s) => s.accessToken);
  const logout = useAuthStore((s) => s.logout);
  const [authOpen, setAuthOpen] = useState(false);
  useEffect(() => { useAuthStore.getState().setHasHydrated(); }, []);

  const role = getPartnerRoleConfig(user?.role);
  const active = role && activePartnerTab(role, pathname);
  return (
    <>
      <header className="safe-pt sticky top-0 z-40 border-b border-slate-200/70 bg-surface">
        <div className="shell-row max-w-[var(--container-operations)]">
          <Link href={role?.defaultRoute ?? '/'} className="header-link">
            <span className="brand-mark"><ShieldCheck aria-hidden="true" size={23} /></span>
            <span>
              <span className="block text-sm font-black text-primary-950 sm:text-lg">هومنتال همکاران</span>
              {role && <span className="block text-caption font-bold text-primary-700">{role.labelFa}</span>}
            </span>
          </Link>
          {role && <nav aria-label="مسیرهای همکاران" className="hidden items-center gap-1 md:flex">
            {role.navItems.map(({ href, labelFa }) => (
              <Link key={href} href={href} aria-current={active === href ? 'page' : undefined}
                className="desktop-tab">
                {labelFa}
              </Link>
            ))}
          </nav>}
          <div className="flex items-center gap-1 sm:gap-2">
            {role && <ConnectionStatusPill />}
            {user && accessToken && <NotificationCenter key={user.id} accessToken={accessToken} />}
            <FieldModeToggle />
            <button type="button" aria-label={user ? 'خروج از حساب' : 'ورود همکار'}
              onClick={user ? logout : () => setAuthOpen(true)} className="btn-ghost min-w-[var(--target)] rounded-full px-3">
              {user ? <LogOut size={16} /> : <LogIn size={16} />}
              <span className={user ? 'hidden lg:inline' : ''}>{user ? 'خروج' : 'ورود'}</span>
            </button>
          </div>
        </div>
      </header>
      {authOpen && <AuthModal onDone={() => setAuthOpen(false)} />}
    </>
  );
}
