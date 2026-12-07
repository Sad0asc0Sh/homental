'use client';

import { useState, type ReactNode } from 'react';
import { Bike, LogIn, Truck } from 'lucide-react';
import { Button, Feedback, InlineAlert, StatusBadge } from '@homental/ui';
export { Dialog as SupplyDialog } from '@homental/ui/dialog';
import { AuthModal } from '@/components/auth/AuthModal';
import { api, ApiError } from '@homental/api-client';
import { formatMeters, formatNumberFa, formatToman } from '@homental/shared';
import type { DeliveryMode, FulfillmentStatus, SupplierCase, SupplierCaseStatus, SupplierCaseType, SupplyLine } from '@homental/shared';
import { useAuthStore } from '@/store/auth.store';

export const supplyField = 'form-field w-full';

export const CASE_TYPE: Record<SupplierCaseType, string> = {
  UNUSED_RETURN: 'برگشت کالای استفاده‌نشده',
  EXCHANGE: 'تعویض',
  REPAIR: 'مرکز تعمیرات',
  TECH_GUIDANCE: 'راهنمایی فنی نصاب',
};

export const CASE_STATUS: Record<SupplierCaseStatus, string> = {
  OPEN: 'ثبت شده',
  IN_REVIEW: 'در حال بررسی',
  APPROVED: 'تأیید شد',
  INSPECTED_ACCEPTED: 'پس از بررسی پذیرفته شد',
  REJECTED: 'رد شد',
  RESOLVED: 'انجام شد',
  CANCELLED: 'لغو شد',
};

export const FULFILLMENT_STATUS: Record<FulfillmentStatus, string> = {
  RESERVED: 'رزروشده',
  DISPATCHED: 'ارسال‌شده',
  DELIVERED: 'تحویل‌شده',
  CANCELLED: 'لغوشده',
};

export function supplyError(error: unknown, fallback: string): string {
  return error instanceof ApiError ? error.message : fallback;
}

export function SupplyPortalAccess({ role, children }: { role: 'TECHNICIAN' | 'SELLER'; children: ReactNode }) {
  const user = useAuthStore((state) => state.user);
  const hydrated = useAuthStore((state) => state.hasHydrated);
  const [loginOpen, setLoginOpen] = useState(false);
  if (hydrated && user?.role === role) return <div key={user.id}>{children}</div>;
  return (
    <main className="mx-auto max-w-lg px-4 pt-10">
      <section className="card space-y-3 text-center text-sm text-slate-700">
        {!hydrated ? <Feedback kind="loading">در حال بارگیری…</Feedback> : (
          <>
            <p>{role === 'SELLER' ? 'برای استفاده از این بخش با حساب فروشنده وارد شوید.' : 'برای استفاده از این بخش با حساب نصاب وارد شوید.'}</p>
            {user ? null : (
              <button type="button" className="btn-primary" onClick={() => setLoginOpen(true)}><LogIn size={16} /> ورود</button>
            )}
          </>
        )}
      </section>
      {loginOpen ? <AuthModal onDone={() => setLoginOpen(false)} /> : null}
    </main>
  );
}

export function PortalTabs<T extends string>({ items, current, onChange }: {
  items: ReadonlyArray<{ id: T; label: string }>;
  current: T;
  onChange: (tab: T) => void;
}) {
  return (
    <nav aria-label="بخش‌های پنل" className="flex flex-wrap gap-1 rounded-2xl bg-white p-1.5 ring-1 ring-slate-100">
      {items.map(({ id, label }) => (
        <button key={id} type="button" aria-pressed={id === current} onClick={() => onChange(id)}
          className="choice-chip">
          {label}
        </button>
      ))}
    </nav>
  );
}

export function DeliveryBadge({ mode }: { mode: DeliveryMode }) {
  return mode === 'BIKE'
    ? <StatusBadge tone="success"><Bike size={15} aria-hidden="true" /> پیک</StatusBadge>
    : <StatusBadge tone="warning"><Truck size={15} aria-hidden="true" /> ماشین</StatusBadge>;
}

export function LineQuantity({ line }: { line: Pick<SupplyLine, 'unit' | 'qty' | 'quantityCm'> }) {
  return line.unit === 'METER' ? formatMeters(line.quantityCm ?? line.qty * 100) : formatNumberFa(line.qty) + ' عدد';
}

export function SupplierCaseThread({ ticket, role, children, onUpdated }: {
  ticket: SupplierCase;
  role: 'TECHNICIAN' | 'SELLER';
  children?: ReactNode;
  onUpdated: (ticket: SupplierCase) => void;
}) {
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');
  const closed = ['INSPECTED_ACCEPTED', 'REJECTED', 'RESOLVED', 'CANCELLED'].includes(ticket.status);

  const send = async (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault();
    if (sending || !message.trim()) return;
    setSending(true);
    setError('');
    try {
      onUpdated(await api.messageSupplierCase(ticket.id, message.trim()));
      setMessage('');
    } catch (failure) {
      setError(supplyError(failure, 'ارسال پیام ناموفق بود.'));
    } finally {
      setSending(false);
    }
  };

  return (
    <details className="card space-y-4">
      <summary className="cursor-pointer text-sm font-bold text-primary-900">
        {CASE_TYPE[ticket.type]} <bdi dir="ltr" className="font-mono text-xs">{ticket.caseNumber}</bdi>
        <span className="chip ms-2 bg-primary-50 text-xs text-primary-800">{CASE_STATUS[ticket.status]}</span>
      </summary>
      <div className="space-y-3 text-sm">
        <p className="text-xs text-slate-500">
          {role === 'TECHNICIAN' ? ticket.sellerShopNameFa : null}
          {ticket.sku ? <bdi dir="ltr" className="ms-2 font-mono">{ticket.sku}</bdi> : null}
          {ticket.serialNumber ? <span className="ms-2">سریال <bdi dir="ltr">{ticket.serialNumber}</bdi></span> : null}
        </p>
        {ticket.type !== 'TECH_GUIDANCE' ? <p className="whitespace-pre-wrap break-words">{ticket.reasonFa}</p> : null}
        {ticket.requestedQty != null ? <p>تعداد درخواستی {formatNumberFa(ticket.requestedQty)}</p> : null}
        {ticket.approvedQty != null ? <p>تعداد تأییدشده {formatNumberFa(ticket.approvedQty)}</p> : null}
        {ticket.inspectionNoteFa ? <p className="rounded-xl bg-slate-50 p-3">نتیجه بررسی · {ticket.inspectionNoteFa}</p> : null}
        {ticket.refundAmount != null && BigInt(ticket.refundAmount) > BigInt(0) ? <p>بازگشت وجه · {formatToman(ticket.refundAmount, 'full')}</p> : null}
        {ticket.priceDelta != null ? <p>مابه‌التفاوت تعویض · {formatToman(ticket.priceDelta, 'full')}</p> : null}
        {ticket.messages.length > 0 ? (
          <ul aria-label="گفتگو" className="max-h-72 space-y-2 overflow-y-auto">
            {ticket.messages.map((entry, index) => (
              <li key={entry.at + index} className={'rounded-xl px-3 py-2 ' + (entry.senderRole === role ? 'bg-primary-50' : 'bg-slate-50')}>
                <div className="mb-1 flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                  <span>{entry.senderRole === role ? 'شما' : entry.senderRole === 'SELLER' ? 'فروشنده' : 'نصاب'}</span>
                  <time dateTime={entry.at}>{new Date(entry.at).toLocaleString('fa-IR', { dateStyle: 'short', timeStyle: 'short' })}</time>
                </div>
                <p className="whitespace-pre-wrap break-words">{entry.textFa}</p>
              </li>
            ))}
          </ul>
        ) : null}
        {!closed ? (
          <form onSubmit={send} className="flex flex-wrap items-end gap-2">
            <label className="min-w-40 flex-1 space-y-1 text-xs font-bold">پیام
              <textarea required rows={2} maxLength={2000} value={message} onChange={(event) => setMessage(event.target.value)} className={supplyField} />
            </label>
            <Button type="submit" loading={sending} disabled={!message.trim()}>ارسال پیام</Button>
          </form>
        ) : null}
        {error ? <InlineAlert>{error}</InlineAlert> : null}
        {children}
      </div>
    </details>
  );
}
