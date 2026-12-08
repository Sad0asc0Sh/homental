'use client';

import { useId, useLayoutEffect, useRef, useState, type FormEvent } from 'react';
import { toLatinDigits } from '@homental/shared';
import { Dialog } from './Dialog';
import { Button, InlineAlert } from './primitives';

interface OtpDialogProps {
  requestOtp: (phone: string) => Promise<{ devCode?: string }>;
  verifyOtp: (phone: string, code: string) => Promise<unknown>;
  onDone: () => void;
}
export function OtpDialog({ requestOtp, verifyOtp, onDone }: OtpDialogProps) {
  const [phone, setPhone] = useState('');
  const [code, setCode] = useState('');
  const [devCode, setDevCode] = useState<string>();
  const [step, setStep] = useState<'phone' | 'code'>('phone');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const input = useRef<HTMLInputElement>(null);
  const id = useId();
  const isPhone = step === 'phone';
  const normalizedPhone = toLatinDigits(phone).trim();
  const normalizedCode = toLatinDigits(code).replace(/\D/g, '');
  const valid = isPhone ? normalizedPhone.length >= 10 : normalizedCode.length === 6;

  useLayoutEffect(() => { input.current?.focus(); }, [step]);
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy || !valid) return;
    setBusy(true);
    setError('');
    try {
      if (isPhone) {
        const result = await requestOtp(normalizedPhone);
        setDevCode(result.devCode);
        if (result.devCode && /^\d{6}$/.test(result.devCode)) setCode(result.devCode);
        setStep('code');
      } else {
        await verifyOtp(normalizedPhone, normalizedCode);
        onDone();
      }
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : isPhone ? 'خطا در ارسال کد.' : 'خطا در تأیید کد.');
      input.current?.focus();
    } finally { setBusy(false); }
  }

  return <Dialog title="ورود با شماره موبایل" size="compact" onClose={onDone} initialFocus={input}>
    <form onSubmit={submit} className="form-stack">
      {!isPhone && devCode && <p className="rounded-input bg-warning-soft p-3 text-small text-warning">
        کد آزمایشی <bdi dir="ltr">{devCode}</bdi>
      </p>}
      <label htmlFor={id} className="text-small font-bold">{isPhone ? 'شماره موبایل' : 'کد تأیید'}</label>
      <input key={step} ref={input} id={id} type={isPhone ? 'tel' : 'text'} dir="ltr"
        inputMode={isPhone ? 'tel' : 'numeric'} autoComplete={isPhone ? 'tel' : 'one-time-code'}
        placeholder={isPhone ? '09123456789' : 'کد ۶ رقمی'} maxLength={isPhone ? undefined : 6}
        aria-invalid={error ? true : undefined} aria-describedby={error ? id + '-error' : undefined}
        className="form-field tabular-fa w-full" value={isPhone ? phone : code}
        onChange={(event) => { (isPhone ? setPhone : setCode)(event.target.value); setError(''); }} />
      {error && <InlineAlert id={id + '-error'}>{error}</InlineAlert>}
      <Button type="submit" loading={busy} disabled={!valid}>{isPhone ? 'دریافت کد تأیید' : 'تأیید و ورود'}</Button>
      {!isPhone && <Button variant="secondary" disabled={busy} onClick={() => {
        setStep('phone'); setCode(''); setDevCode(undefined); setError('');
      }}>تغییر شماره موبایل</Button>}
    </form>
  </Dialog>;
}
