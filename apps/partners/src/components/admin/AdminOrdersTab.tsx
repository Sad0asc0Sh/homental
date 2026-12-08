'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { api, ApiError, type OrderDetail, type OrderRow, type ResolveOrderDisputeInput } from '@homental/api-client';
import { Button, Feedback, Field, InlineAlert, MoneyDisplay, SectionHeader } from '@homental/ui';
import { Dialog } from '@homental/ui/dialog';
import { StateBadge } from '@homental/ui/order-state';
import { getOrderStateMeta, ORDER_STATES, toLatinDigits, type OrderState } from '@homental/shared';
import { AdminPagination, usePagedAdminList } from './paged-list';

const listOrders = (page: number, state: OrderState | '') => api.orders({ page, state: state || undefined });

function OrderReview({ row, onClose, onResolved }: { row: OrderRow; onClose: () => void; onResolved: () => void }) {
  const [order, setOrder] = useState<OrderDetail | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  const [outcome, setOutcome] = useState<ResolveOrderDisputeInput['outcome']>('CANCELLED');
  useEffect(() => {
    let active = true;
    void api.order(row.id).then((next) => { if (active) setOrder(next); })
      .catch((failure: unknown) => { if (active) setError(failure instanceof ApiError ? failure.message : 'دریافت پرونده ناموفق بود.'); });
    return () => { active = false; };
  }, [row.id]);

  async function resolve(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !order) return;
    setError('');
    const form = new FormData(event.currentTarget);
    const resolutionNoteFa = String(form.get('note') ?? '').trim();
    const entered = toLatinDigits(String(form.get('value') ?? '')).trim();
    const payload: ResolveOrderDisputeInput = outcome === 'CANCELLED'
      ? { outcome, resolutionNoteFa, technicianPayout: entered.replace(/[٬,\s]/g, '') || '0' }
      : { outcome, resolutionNoteFa, handoverOtp: entered };
    setBusy(true);
    try { await api.resolveDispute(order.id, payload); onResolved(); }
    catch (failure) { setError(failure instanceof ApiError ? failure.message : 'ثبت نتیجه اختلاف ناموفق بود.'); }
    finally { setBusy(false); }
  }

  return <Dialog title={`پرونده ${row.orderNumber}`} onClose={onClose} dismissible={!busy}>
    <div className="space-y-3">
      <StateBadge state={order?.state ?? row.state} />
      {!order && !error && <Feedback kind="loading">دریافت پرونده</Feedback>}
      {order?.stateTransitions && order.stateTransitions.length > 0 && <ol className="max-h-48 space-y-2 overflow-auto text-small" aria-label="تاریخچه وضعیت سفارش">
        {order.stateTransitions.map((transition) => <li key={transition.id} className="rounded-input bg-surface p-2">
          <p className="font-bold">{getOrderStateMeta(transition.toState).labelFa}</p>
          {transition.reason && <p className="break-words text-secondary">{transition.reason}</p>}
          <time className="text-caption text-muted" dateTime={transition.createdAt}>{new Date(transition.createdAt).toLocaleString('fa-IR')}</time>
        </li>)}
      </ol>}
      {order?.state === 'DISPUTED' && <form className="space-y-3" onSubmit={(event) => void resolve(event)}>
        <Field label="نتیجه رسیدگی"><select className="form-field" value={outcome} disabled={busy} onChange={(event) => setOutcome(event.target.value as typeof outcome)}>
          <option value="CANCELLED">لغو و بازگشت وجه</option>
          <option value="COMPLETED_WARRANTY_ACTIVE">تکمیل و فعال‌سازی گارانتی</option>
        </select></Field>
        {outcome === 'CANCELLED' ? <Field label="سهم تکنسین (تومان)"><input className="form-field" key="payout" name="value" dir="ltr" inputMode="numeric" placeholder="0" maxLength={25} /></Field>
          : <Field label="کد تحویل مشتری"><input className="form-field" key="otp" name="value" dir="ltr" inputMode="numeric" minLength={6} maxLength={6} required /></Field>}
        <Field label="توضیح رسیدگی"><textarea className="form-field" name="note" maxLength={1000} required /></Field>
        <Button loading={busy} type="submit">ثبت نتیجه اختلاف</Button>
      </form>}
      {error && <InlineAlert>{error}</InlineAlert>}
    </div>
  </Dialog>;
}

export function AdminOrdersTab() {
  const list = usePagedAdminList(listOrders, '');
  const [selected, setSelected] = useState<OrderRow | null>(null);
  const [notice, setNotice] = useState('');
  return <section className="space-y-3" aria-labelledby="orders-admin">
    <SectionHeader id="orders-admin">سفارش‌ها و اختلاف‌ها</SectionHeader>
    <Field label="وضعیت سفارش" className="max-w-xs"><select className="form-field" value={list.filter} onChange={(event) => list.setFilter(event.target.value as OrderState | '')}>
      <option value="">همه سفارش‌ها</option>
      {ORDER_STATES.map((value) => <option key={value} value={value}>{getOrderStateMeta(value).labelFa}</option>)}
    </select></Field>
    {notice && <p role="status" className="text-small font-bold text-success">{notice}</p>}
    {list.error ? <Feedback kind="error" action={<Button variant="secondary" onClick={() => void list.reload()}>تلاش دوباره</Button>}>{list.error}</Feedback> :
      !list.data ? <Feedback kind="loading">دریافت سفارش‌ها</Feedback> : list.data.items.length === 0 ? <Feedback kind="empty">سفارشی در این وضعیت یافت نشد.</Feedback> :
        <ul className="divide-y divide-edge rounded-card border border-edge bg-surface px-4">
          {list.data.items.map((row) => <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0 space-y-1"><p className="font-bold"><bdi dir="ltr">{row.orderNumber}</bdi></p>
              <p className="break-words text-caption text-secondary">{row.items.map((item) => item.serviceDefinition.titleFa).join('، ')}</p>
              {row.finalQuoteAmount && <MoneyDisplay value={row.finalQuoteAmount} />}</div>
            <div className="flex flex-wrap items-center gap-2"><StateBadge state={row.state} />
              <Button variant="secondary" onClick={() => { setSelected(row); setNotice(''); }}>{row.state === 'DISPUTED' ? 'رسیدگی به اختلاف' : 'مشاهده پرونده'}</Button></div>
          </li>)}
        </ul>}
    <AdminPagination data={list.data} onPage={list.setPage} />
    {selected && <OrderReview row={selected} onClose={() => setSelected(null)} onResolved={() => {
      setSelected(null); setNotice('نتیجه رسیدگی ثبت شد.'); void list.reload();
    }} />}
  </section>;
}
