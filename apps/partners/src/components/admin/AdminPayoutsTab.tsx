'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { api, ApiError, type AdminWarrantyClaim, type AdminWithdrawalRequest, type WithdrawalStatus } from '@homental/api-client';
import { Button, Feedback, Field, InlineAlert, MoneyDisplay, SectionHeader } from '@homental/ui';
import { Dialog } from '@homental/ui/dialog';
import { WithdrawalStatusBadge, WITHDRAWAL_LABELS } from '@homental/ui/withdrawals';
import { toLatinDigits } from '@homental/shared';
import { AdminPagination, usePagedAdminList } from './paged-list';

const listWithdrawals = (page: number, status: WithdrawalStatus | '') => api.adminWithdrawals({ page, status: status || undefined });
type ReviewStatus = Exclude<WithdrawalStatus, 'PENDING'>;

function WithdrawalReview({ row, status, onClose, onSaved }: {
  row: AdminWithdrawalRequest; status: ReviewStatus; onClose: () => void; onSaved: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    setBusy(true); setError('');
    const form = new FormData(event.currentTarget);
    const note = String(form.get('note') ?? '').trim();
    const reference = String(form.get('reference') ?? '').trim();
    try {
      await api.reviewWithdrawal(row.id, { status, reviewNoteFa: note || undefined, referenceCode: reference || undefined });
      onSaved();
    } catch (failure) { setError(failure instanceof ApiError ? failure.message : 'ثبت نتیجه برداشت ناموفق بود.'); }
    finally { setBusy(false); }
  }

  const title = status === 'PAID' ? 'ثبت پرداخت بانکی' : status === 'APPROVED' ? 'تأیید درخواست برداشت' : 'رد و بازگشت مبلغ برداشت';
  return <Dialog title={title} onClose={onClose} dismissible={!busy}>
    <dl className="mb-3 space-y-1 text-small">
      <div className="flex flex-wrap gap-2"><dt>صاحب حساب</dt><dd className="font-bold">{row.accountHolderName}</dd></div>
      <div className="flex flex-wrap gap-2"><dt>شبا</dt><dd><bdi dir="ltr">{row.iban}</bdi></dd></div>
      <div className="flex flex-wrap gap-2"><dt>مبلغ</dt><dd><MoneyDisplay value={row.amount} /></dd></div>
    </dl>
    <form className="space-y-3" onSubmit={(event) => void submit(event)}>
      {status === 'PAID' && <Field label="شناسه انتقال بانکی"><input className="form-field" dir="ltr" name="reference" maxLength={100} required /></Field>}
      <Field label={status === 'REJECTED' ? 'دلیل رد درخواست' : 'یادداشت بررسی'}><textarea className="form-field" name="note" maxLength={1000} required={status === 'REJECTED'} /></Field>
      {error && <InlineAlert>{error}</InlineAlert>}
      <Button type="submit" loading={busy}>ثبت نتیجه</Button>
    </form>
  </Dialog>;
}

function ReserveForm() {
  const [type, setType] = useState<'WARRANTY_CLAIM' | 'LOGISTICS'>('WARRANTY_CLAIM');
  const [claims, setClaims] = useState<AdminWarrantyClaim[] | null>(null);
  const [claimsError, setClaimsError] = useState(false);
  const [revision, setRevision] = useState(0);
  const [error, setError] = useState('');
  const [status, setStatus] = useState('');
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    let active = true;
    if (type === 'WARRANTY_CLAIM') void api.adminWarrantyClaims().then((rows) => {
      if (active) { setClaims(rows.filter((row) => row.status === 'APPROVED')); setClaimsError(false); }
    }).catch(() => { if (active) setClaimsError(true); });
    return () => { active = false; };
  }, [type, revision]);

  async function pay(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const formElement = event.currentTarget;
    const form = new FormData(formElement);
    const amount = toLatinDigits(String(form.get('amount') ?? '')).replace(/[\s٬,]/g, '');
    setError(''); setStatus('');
    if (!/^[1-9]\d{0,18}$/.test(amount)) { setError('مبلغ پرداخت معتبر نیست.'); return; }
    setBusy(true);
    try {
      await api.disburseReserve({ type, amount, targetId: String(form.get('targetId') ?? '').trim(), noteFa: String(form.get('note') ?? '').trim() });
      formElement.reset();
      setStatus('پرداخت در دفتر کیف پول ثبت شد.');
      setRevision((value) => value + 1);
    } catch (failure) { setError(failure instanceof ApiError ? failure.message : 'پرداخت از ذخیره ناموفق بود.'); }
    finally { setBusy(false); }
  }

  return <section className="card space-y-3" aria-labelledby="reserve-disbursement">
    <SectionHeader id="reserve-disbursement">پرداخت از ذخایر</SectionHeader>
    <form className="space-y-3" onSubmit={(event) => void pay(event)}>
      <Field label="منبع پرداخت"><select className="form-field" value={type} disabled={busy} onChange={(event) => setType(event.target.value as typeof type)}>
        <option value="WARRANTY_CLAIM">ذخیره ضمانت</option><option value="LOGISTICS">ذخیره ارسال</option>
      </select></Field>
      {type === 'WARRANTY_CLAIM' ? <Field label="درخواست تأییدشده ضمانت"><select className="form-field" name="targetId" defaultValue="" required disabled={!claims?.length}>
        <option value="" disabled>{claims ? 'انتخاب درخواست' : 'دریافت درخواست‌ها'}</option>
        {claims?.map((claim) => <option key={claim.id} value={claim.id}>{claim.warranty?.policyNumber ?? claim.id} · {claim.descriptionFa}</option>)}
      </select></Field> : <Field label="شناسه محموله تحویل‌شده"><input className="form-field" dir="ltr" name="targetId" maxLength={36} required /></Field>}
      {type === 'WARRANTY_CLAIM' && claimsError && <Feedback kind="error" action={<Button variant="secondary" onClick={() => setRevision((value) => value + 1)}>تلاش دوباره</Button>}>دریافت درخواست‌های ضمانت ناموفق بود.</Feedback>}
      {type === 'WARRANTY_CLAIM' && claims?.length === 0 && <p className="text-small text-muted">درخواست تأییدشده‌ای برای پرداخت وجود ندارد.</p>}
      <Field label="مبلغ پرداخت (تومان)"><input className="form-field" dir="ltr" inputMode="numeric" name="amount" maxLength={25} required /></Field>
      <Field label="شرح پرداخت"><textarea className="form-field" name="note" maxLength={1000} required /></Field>
      {error && <InlineAlert>{error}</InlineAlert>}
      {status && <p role="status" className="text-small font-bold text-success">{status}</p>}
      <Button type="submit" loading={busy} disabled={type === 'WARRANTY_CLAIM' && !claims?.length}>ثبت پرداخت از ذخیره</Button>
    </form>
  </section>;
}

export function AdminPayoutsTab() {
  const list = usePagedAdminList(listWithdrawals, '');
  const [review, setReview] = useState<{ row: AdminWithdrawalRequest; status: ReviewStatus } | null>(null);

  return <div className="space-y-5">
    <section aria-labelledby="withdrawal-admin" className="space-y-3">
      <SectionHeader id="withdrawal-admin">درخواست‌های برداشت</SectionHeader>
      <Field label="وضعیت برداشت" className="max-w-xs"><select className="form-field" value={list.filter} onChange={(event) => list.setFilter(event.target.value as WithdrawalStatus | '')}>
        <option value="">همه درخواست‌ها</option>
        {Object.entries(WITHDRAWAL_LABELS).map(([status, label]) => <option key={status} value={status}>{label}</option>)}
      </select></Field>
      {list.error ? <Feedback kind="error" action={<Button variant="secondary" onClick={() => void list.reload()}>تلاش دوباره</Button>}>{list.error}</Feedback> :
        !list.data ? <Feedback kind="loading">دریافت درخواست‌ها</Feedback> : list.data.items.length === 0 ? <Feedback kind="empty">درخواستی یافت نشد.</Feedback> :
          <ul className="divide-y divide-edge rounded-card border border-edge bg-surface px-4">
            {list.data.items.map((row) => <li key={row.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div className="min-w-0 space-y-1 text-small"><p className="font-bold">{row.accountHolderName} · <MoneyDisplay value={row.amount} /></p>
                <p><bdi dir="ltr">{row.iban}</bdi></p><p className="text-muted"><bdi dir="ltr">{row.user.phone}</bdi> · {new Date(row.createdAt).toLocaleDateString('fa-IR')}</p>
                {row.referenceCode && <p className="text-caption">شناسه پرداخت <bdi dir="ltr">{row.referenceCode}</bdi></p>}
                {row.reviewNoteFa && <p className="break-words text-caption text-secondary">{row.reviewNoteFa}</p>}
              </div>
              <div className="flex flex-wrap items-center gap-2"><WithdrawalStatusBadge status={row.status} />
                {row.status === 'PENDING' && <Button variant="secondary" onClick={() => setReview({ row, status: 'APPROVED' })}>تأیید برداشت</Button>}
                {row.status === 'APPROVED' && <Button onClick={() => setReview({ row, status: 'PAID' })}>ثبت پرداخت</Button>}
                {(row.status === 'PENDING' || row.status === 'APPROVED') && <Button variant="secondary" onClick={() => setReview({ row, status: 'REJECTED' })}>رد درخواست</Button>}
              </div>
            </li>)}
          </ul>}
      <AdminPagination data={list.data} onPage={list.setPage} />
    </section>
    <ReserveForm />
    {review && <WithdrawalReview {...review} onClose={() => setReview(null)} onSaved={() => { setReview(null); void list.reload(); }} />}
  </div>;
}
