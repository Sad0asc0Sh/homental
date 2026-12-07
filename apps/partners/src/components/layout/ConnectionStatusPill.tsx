'use client';

import { useSyncExternalStore } from 'react';
import { Radio, RefreshCw, Wifi, WifiOff } from 'lucide-react';
import { useSocketConnectionState } from '@homental/api-client';
import { StatusBadge } from '@homental/ui';

function subscribeOnline(notify: () => void) {
  window.addEventListener('online', notify);
  window.addEventListener('offline', notify);
  return () => {
    window.removeEventListener('online', notify);
    window.removeEventListener('offline', notify);
  };
}

const states = {
  offline: { Icon: WifiOff, tone: 'offline', label: 'آفلاین' },
  waiting: { Icon: RefreshCw, tone: 'warning', label: 'در حال اتصال مجدد…' },
  live: { Icon: Radio, tone: 'success', label: 'زنده' },
  online: { Icon: Wifi, tone: 'neutral', label: 'آنلاین' },
} as const;

export function ConnectionStatusPill() {
  const socket = useSocketConnectionState();
  const online = useSyncExternalStore(subscribeOnline, () => navigator.onLine, () => true);
  const reconnecting = socket === 'connecting' || socket === 'reconnecting' || socket === 'disconnected';
  const { Icon, tone, label } = !online ? states.offline : reconnecting ? states.waiting : socket === 'connected' ? states.live : states.online;
  return <StatusBadge role="status" tone={tone}><Icon size={14} aria-hidden="true" />{label}</StatusBadge>;
}
