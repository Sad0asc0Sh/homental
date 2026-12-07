'use client';

import { useLayoutEffect, useSyncExternalStore } from 'react';
import { brand } from '@homental/shared';
import { IconButton } from '@homental/ui';
import { FIELD_MODE_PREFIX } from '@/lib/field-mode';
import { Moon, Sun } from 'lucide-react';
import { getPartnerRoleConfig } from '@/lib/role-registry';
import { useAuthStore } from '@/store/auth.store';

type FieldMode = 'light' | 'dark';
const sessionModes = new Map<string, FieldMode>();
const changeEvent = 'homental:field-mode';

function subscribe(notify: () => void) {
  window.addEventListener(changeEvent, notify);
  window.addEventListener('storage', notify);
  return () => {
    window.removeEventListener(changeEvent, notify);
    window.removeEventListener('storage', notify);
  };
}

function readMode(key: string, fallback: FieldMode) {
  const session = sessionModes.get(key);
  if (session) return session;
  try {
    const value = localStorage.getItem(key);
    if (value === 'light' || value === 'dark') return value;
  } catch { /* The in-memory override also works in restricted WebViews. */ }
  return fallback;
}

export function FieldModeToggle() {
  const user = useAuthStore((s) => s.user);
  const fallback = getPartnerRoleConfig(user?.role)?.defaultFieldMode ?? 'light';
  const key = `${FIELD_MODE_PREFIX}${user?.id ?? 'guest'}`;
  const mode = useSyncExternalStore(subscribe, () => readMode(key, fallback), () => 'light' as const);
  const dark = mode === 'dark';
  useLayoutEffect(() => {
    // During hydration React first renders the server snapshot. Read the current account
    // here so this effect cannot overwrite the pre-paint choice with the guest theme.
    const account = useAuthStore.getState().user;
    const current = readMode(FIELD_MODE_PREFIX + (account?.id ?? 'guest'), getPartnerRoleConfig(account?.role)?.defaultFieldMode ?? 'light');
    document.documentElement.dataset.fieldMode = current;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', current === 'dark' ? brand.field : brand.ink);
  }, [mode, user]);

  function toggle() {
    const next = dark ? 'light' : 'dark';
    try {
      localStorage.setItem(key, next);
      sessionModes.delete(key);
    } catch { sessionModes.set(key, next); }
    window.dispatchEvent(new Event(changeEvent));
  }

  return (
    <IconButton onClick={toggle} label="حالت تاریک میدانی" aria-pressed={dark}
      title={dark ? 'استفاده از حالت روشن' : 'استفاده از حالت تاریک میدانی'}>
      {dark ? <Sun size={18} className="text-gold" /> : <Moon size={18} />}
    </IconButton>
  );
}
