'use client';

import { useEffect, useSyncExternalStore } from 'react';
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
  const key = `homental-partners-field-mode:${user?.id ?? 'guest'}`;
  const mode = useSyncExternalStore(subscribe, () => readMode(key, fallback), () => 'light' as const);
  const dark = mode === 'dark';
  useEffect(() => {
    document.documentElement.dataset.fieldMode = mode;
    document.querySelector('meta[name="theme-color"]')?.setAttribute('content', dark ? '#0B111B' : '#0B1F3A');
  }, [mode, dark]);

  function toggle() {
    const next = dark ? 'light' : 'dark';
    try {
      localStorage.setItem(key, next);
      sessionModes.delete(key);
    } catch { sessionModes.set(key, next); }
    window.dispatchEvent(new Event(changeEvent));
  }

  return (
    <button type="button" onClick={toggle} aria-label="حالت تاریک میدانی" aria-pressed={dark}
      title={dark ? 'استفاده از حالت روشن' : 'استفاده از حالت تاریک میدانی'}
      className="btn-ghost min-w-11 rounded-full !p-2">
      {dark ? <Sun size={18} className="text-gold" /> : <Moon size={18} />}
    </button>
  );
}
