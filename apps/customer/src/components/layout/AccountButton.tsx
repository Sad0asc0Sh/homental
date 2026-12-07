'use client';

import { useEffect, useId, useRef, useState } from 'react';
import Link from 'next/link';
import { LogIn, LogOut, MapPin, UserRound } from 'lucide-react';
import { toPersianDigits } from '@homental/shared';
import { AuthModal } from '@/components/brief/AuthModal';
import { useAuthStore } from '@/store/auth.store';

export function AccountButton() {
  const user = useAuthStore((s) => s.user);
  const logout = useAuthStore((s) => s.logout);
  const [open, setOpen] = useState(false);
  const menuId = useId();
  const group = useRef<HTMLDivElement>(null);
  const trigger = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (!open || !user) return;
    const outside = (event: PointerEvent) => {
      if (!group.current?.contains(event.target as Node)) setOpen(false);
    };
    const escape = (event: KeyboardEvent) => {
      if (event.key === 'Escape') {
        setOpen(false);
        trigger.current?.focus();
      }
    };
    document.addEventListener('pointerdown', outside);
    document.addEventListener('keydown', escape);
    return () => {
      document.removeEventListener('pointerdown', outside);
      document.removeEventListener('keydown', escape);
    };
  }, [open, user]);

  return (
    <div ref={group} className="relative shrink-0" onBlur={(event) => {
      if (open && user && !event.currentTarget.contains(event.relatedTarget)) setOpen(false);
    }}>
      <button ref={trigger} type="button" aria-label={user ? 'حساب کاربری' : 'ورود به هومنتال'}
        aria-haspopup={user ? undefined : 'dialog'} aria-expanded={open} aria-controls={open && user ? menuId : undefined} onClick={() => setOpen(!open)}
        className="flex min-h-[var(--target)] min-w-[var(--target)] items-center justify-center gap-2 rounded-full bg-ink px-3 text-sm font-bold text-white hover:bg-primary-900">
        {user ? <UserRound size={18} /> : <LogIn size={18} />}
        <span className="hidden sm:inline">{user ? 'حساب من' : 'ورود'}</span>
      </button>
      {open && user ? (
        <div id={menuId} className="card absolute end-0 top-full z-50 mt-3 w-52 space-y-1 !p-2">
          <p className="tabular-fa border-b border-slate-100 px-3 py-2 text-start text-sm font-bold" dir="ltr">{toPersianDigits(user.phone)}</p>
          {user.role === 'CUSTOMER' && (
            <Link href="/properties" onClick={() => setOpen(false)} className="flex min-h-[var(--target)] items-center gap-2 rounded-xl px-3 text-sm hover:bg-primary-50">
              <MapPin size={16} /> مکان‌های من
            </Link>
          )}
          <button type="button" onClick={() => { setOpen(false); logout(); }} className="flex min-h-[var(--target)] w-full items-center gap-2 rounded-xl px-3 text-sm text-red-700 hover:bg-red-50">
            <LogOut size={16} /> خروج از حساب
          </button>
        </div>
      ) : null}
      {open && !user ? <AuthModal onDone={() => setOpen(false)} /> : null}
    </div>
  );
}
