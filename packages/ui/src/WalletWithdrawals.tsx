'use client';

import { useCallback, useEffect, useRef, useState, type FormEvent } from 'react';
import { api, ApiError, type Page, type WithdrawalRequest, type WithdrawalStatus } from '@homental/api-client';
import { generateUuid, toLatinDigits } from '@homental/shared';
import { Button, Feedback, Field, InlineAlert, MoneyDisplay, StatusBadge } from './primitives';

export const WITHDRAWAL_LABELS: Record<WithdrawalStatus, string> = {
  PENDING: 'در انتظار بررسی', APPROVED: 'تأییدشده', PAID: 'پرداخت‌شده', REJECTED: 'ردشده',
};

export function WithdrawalStatusBadge({ status }: { status: WithdrawalStatus }) {
  const tones = { PENDING: 'warning', APPROVED: 'info', PAID: 'success', REJECTED: 'danger' } as const;
  return <StatusBadge tone={tones[status]}>{WITHDRAWAL_LABELS[status]}</StatusBadge>;
}

export function WalletWithdrawals({ onChanged }: { onChanged: () => void | Promise<void> }) {
  const [history, setHistory] = useState<Page<WithdrawalRequest> | null>(null);
  const [amount, setAmount] = useState('');
  const [iban, setIban] = useState('');
  const [accountHolderName, setAccountHolder] = useState('');
  const [error, setError] = useState('');
  const [historyError, setHistoryError] = useState(false);
  const [notice, setNotice] = useState('');
  const [busy, setBusy] = useState(false);
  const attempt = useRef<{ fingerprint: string; key: string } | null>(null);
  const loadSequence = useRef(0);

  const load = useCallback((page = 1) => {
    const sequence = ++loadSequence.current;
    return api.withdrawals(page).then((result) => {
      if (sequence === loadSequence.current) { setHistory(result); setHistoryError(false); }
    }).catch(() => {
      if (sequence === loadSequence.current) setHistoryError(true);
    });
  }, []);
  const invalidate = useCallback(() => { loadSequence.current++; }, []);

  useEffect(() => {
    void load();
    return invalidate;
  }, [load, invalidate]);

  async function send(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const normalizedAmount = toLatinDigits(amount).replace(/[\s٬,]/g, '');
    const normalizedIban = toLatinDigits(iban).replace(/\s/g, '').toUpperCase();
    const name = accountHolderName.trim();
    setError('');
    setNotice('');
    if (!/^[1-9]\d{0,18}$/.test(normalizedAmount) || !/^IR\d{24}$/.test(normalizedIban) || name.length < 2) {
      setError('مبلغ، شماره شبا و نام صاحب حساب را بررسی کنید.');
      return;
    }
    setBusy(true);
    const fingerprint = JSON.stringify([normalizedAmount, normalizedIban, name]);
    const key = attempt.current?.fingerprint === fingerprint ? attempt.current.key : generateUuid();
    attempt.current = { fingerprint, key };
    try {
      await api.requestWithdrawal({ amount: normalizedAmount, iban: normalizedIban, accountHolderName: name, idempotencyKey: key });
      attempt.current = null;
      setAmount(''); setIban(''); setAccountHolder('');
      setNotice('درخواست برداشت ثبت شد و مبلغ تا زمان رسیدگی کنار گذاشته شد.');
      await Promise.all([load(), onChanged()]);
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : 'ثبت درخواست برداشت ناموفق بود.');
    } finally {
      setBusy(false);
    }
  }

  return <section className="card space-y-4" aria-label="برداشت از کیف پول">
    <h2 className="text-section font-extrabold text-heading">برداشت از کیف پول</h2>
    <form onSubmit={(event) => void send(event)} className="grid gap-3 sm:grid-cols-2">
      <Field label="مبلغ برداشت (تومان)"><input className="form-field" dir="ltr" inputMode="numeric" value={amount} onChange={(event) => setAmount(event.target.value)} maxLength={25} required /></Field>
      <Field label="شماره شبا"><input className="form-field" dir="ltr" autoComplete="off" placeholder="IR" value={iban} onChange={(event) => setIban(event.target.value)} maxLength={48} required /></Field>
      <Field label="نام صاحب حساب"><input className="form-field" autoComplete="off" value={accountHolderName} onChange={(event) => setAccountHolder(event.target.value)} maxLength={120} required /></Field>
      <Button type="submit" loading={busy} className="self-end">ثبت درخواست برداشت</Button>
    </form>
    {error && <InlineAlert>{error}</InlineAlert>}
    {notice && <p role="status" className="text-small text-success">{notice}</p>}
    <h3 className="text-card font-extrabold text-heading">سوابق برداشت</h3>
    {historyError ? <Feedback kind="error" action={<Button variant="secondary" onClick={() => void load(history?.page)}>تلاش دوباره</Button>}>دریافت سوابق ناموفق بود.</Feedback>
      : !history ? <Feedback kind="loading">دریافت سوابق برداشت</Feedback>
        : history.items.length === 0 ? <p className="text-small text-muted">درخواستی ثبت نشده است.</p>
          : <ul className="divide-y divide-edge">
            {history.items.map((row) => <li key={row.id} className="space-y-1 py-2 text-small">
              <div className="flex flex-wrap items-center justify-between gap-2"><MoneyDisplay value={row.amount} /> <WithdrawalStatusBadge status={row.status} /></div>
              <div className="flex flex-wrap justify-between gap-2 text-caption text-muted">
                <span>شبا <bdi dir="ltr">•••• {row.iban.slice(-4)}</bdi></span>
                <time dateTime={row.createdAt}>{new Date(row.createdAt).toLocaleDateString('fa-IR')}</time>
              </div>
              {row.referenceCode && <p className="break-words">شناسه پرداخت <bdi>{row.referenceCode}</bdi></p>}
              {row.reviewNoteFa && <p className="break-words text-secondary">{row.reviewNoteFa}</p>}
            </li>)}
          </ul>}
    {history && history.total > history.limit && <div className="flex justify-between">
      <Button variant="secondary" disabled={history.page <= 1} onClick={() => void load(history.page - 1)}>قبلی</Button>
      <Button variant="secondary" disabled={history.page * history.limit >= history.total} onClick={() => void load(history.page + 1)}>بعدی</Button>
    </div>}
  </section>;
}
