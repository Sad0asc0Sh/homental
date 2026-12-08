'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { Bell } from 'lucide-react';
import { api, parseNotificationPayload, useDispatchSocket, type NotificationInbox } from '@homental/api-client';
import { toPersianDigits } from '@homental/shared';
import { Button, Feedback, IconButton, InlineAlert } from './primitives';
import { Dialog } from './Dialog';

export function NotificationCenter({ accessToken }: { accessToken: string }) {
  const [open, setOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [inbox, setInbox] = useState<NotificationInbox | null>(null);
  const [error, setError] = useState('');
  const [reading, setReading] = useState<string | null>(null);
  const sequence = useRef(0);
  const liveRefresh = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);

  const load = useCallback(() => {
    const request = ++sequence.current;
    return api.notifications(page).then((next) => {
      if (request === sequence.current) { setInbox(next); setError(''); }
    }).catch(() => {
      if (request === sequence.current) setError('دریافت اعلان‌ها ناموفق بود.');
    });
  }, [page]);
  const invalidate = useCallback(() => { sequence.current++; clearTimeout(liveRefresh.current); }, []);

  useEffect(() => {
    void load();
    return invalidate;
  }, [load, invalidate]);

  useDispatchSocket(accessToken, {
    notification: ({ raw }) => {
      if (!parseNotificationPayload(raw)?.id) return;
      clearTimeout(liveRefresh.current);
      liveRefresh.current = setTimeout(() => void load(), 150);
    },
    onReconnect: () => void load(),
  }, { reportConnection: false });

  async function markRead(id: string) {
    setReading(id);
    try {
      await api.markNotificationRead(id);
      await load();
    } catch {
      setError('ثبت خوانده‌شدن اعلان ناموفق بود.');
    } finally {
      setReading(null);
    }
  }

  const unread = inbox?.unreadCount ?? 0;
  return <>
    <IconButton label={unread > 0 ? `اعلان‌ها، ${toPersianDigits(unread)} خوانده‌نشده` : 'اعلان‌ها'} aria-haspopup="dialog"
      aria-expanded={open} className="relative shrink-0" onClick={() => { setOpen(true); void load(); }}>
      <Bell size={19} aria-hidden="true" />
      {unread > 0 && <span aria-hidden="true" className="absolute -end-1 -top-1 rounded-full bg-danger px-1.5 text-[10px] font-extrabold text-white">
        {unread > 99 ? '۹۹+' : toPersianDigits(unread)}
      </span>}
    </IconButton>
    {open && <Dialog title="اعلان‌ها" size="drawer" onClose={() => setOpen(false)}>
      <div dir="rtl" className="space-y-3">
        {error && <InlineAlert>{error} <Button variant="secondary" onClick={() => void load()}>تلاش دوباره</Button></InlineAlert>}
        {!inbox && !error && <Feedback kind="loading">دریافت اعلان‌ها</Feedback>}
        {inbox?.items.length === 0 && <Feedback kind="empty">اعلانی ثبت نشده است.</Feedback>}
        {inbox && inbox.items.length > 0 && <ul className="space-y-2">
          {inbox.items.map((item) => <li key={item.id} className={`rounded-card border border-edge p-3 ${item.readAt ? 'bg-surface' : 'bg-info-soft'}`}>
            <h3 className="break-words text-small font-extrabold">{item.titleFa}</h3>
            <p className="mt-1 break-words text-small text-secondary">{item.bodyFa}</p>
            <div className="mt-1 flex flex-wrap items-center justify-between gap-1 text-caption text-muted">
              <time dateTime={item.createdAt}>{new Date(item.createdAt).toLocaleString('fa-IR')}</time>
              {!item.readAt && <Button variant="secondary" disabled={reading !== null} onClick={() => void markRead(item.id)}>علامت‌گذاری به‌عنوان خوانده‌شده</Button>}
            </div>
          </li>)}
        </ul>}
        {inbox && inbox.total > inbox.limit && <div className="flex justify-between gap-2">
          <Button variant="secondary" disabled={page <= 1} onClick={() => setPage(page - 1)}>قبلی</Button>
          <Button variant="secondary" disabled={page * inbox.limit >= inbox.total} onClick={() => setPage(page + 1)}>بعدی</Button>
        </div>}
      </div>
    </Dialog>}
  </>;
}
