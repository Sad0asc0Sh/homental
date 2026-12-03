'use client';

import { useEffect, useState } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { LogIn, LogOut, ShieldCheck } from 'lucide-react';
import { AuthModal } from '@/components/auth/AuthModal';
import { activePartnerTab, getPartnerRoleConfig } from '@/lib/role-registry';
import { useAuthStore } from '@/store/auth.store';
import { ConnectionStatusPill } from './ConnectionStatusPill';
import { FieldModeToggle } from './FieldModeToggle';

export function PartnersHeader() {
  const pathname = usePathname();
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const [authOpen, setAuthOpen] = useState(false);
  useEffect(() => { useAuthStore.getState().setHasHydrated(); }, []);

  const role = getPartnerRoleConfig(user?.role);
  const active = role && activePartnerTab(role, pathname);
  return (
    <>
      <header className="safe-pt sticky top-0 z-40 border-b border-slate-200/70 bg-white/95 backdrop-blur-xl">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-2 px-3 py-2.5 sm:px-6">
          <Link href={role?.defaultRoute ?? '/'} className="flex items-center gap-2">
            <span className="grid h-10 w-10 place-items-center rounded-2xl bg-ink text-gold ring-1 ring-primary-300/30"><ShieldCheck size={23} /></span>
            <span>
              <span className="block text-sm font-black text-primary-950 sm:text-lg">هومنتال همکاران</span>
              {role && <span className="block text-[11px] font-bold text-primary-700">{role.labelFa}</span>}
            </span>
          </Link>
          {role && <nav aria-label="مسیرهای همکاران" className="hidden items-center gap-1 md:flex">
            {role.navItems.map(({ href, labelFa }) => (
              <Link key={href} href={href} aria-current={active === href ? 'page' : undefined}
                className="rounded-full px-3 py-2.5 text-sm font-bold text-slate-600 hover:bg-slate-50 aria-[current=page]:bg-primary-50 aria-[current=page]:text-primary-700">
                {labelFa}
              </Link>
            ))}
          </nav>}
          <div className="flex items-center gap-1 sm:gap-2">
            {role && <ConnectionStatusPill />}
            <FieldModeToggle />
            <button type="button" aria-label={user ? 'خروج از حساب' : 'ورود همکار'}
              onClick={user ? logout : () => setAuthOpen(true)} className="btn-ghost min-w-11 rounded-full !px-2.5">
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
