'use client';

import { useEffect, useState, type FormEvent } from 'react';
import { api, ApiError, type AdminBranch, type AdminSeller } from '@homental/api-client';
import { Button, Feedback, Field, InlineAlert, SectionHeader, StatusBadge } from '@homental/ui';
import { Dialog } from '@homental/ui/dialog';
import { toLatinDigits } from '@homental/shared';
import { AdminPagination, usePagedAdminList } from './paged-list';

const LABELS: Record<AdminSeller['status'], string> = { PENDING_APPROVAL: 'در انتظار تأیید', APPROVED: 'فعال', SUSPENDED: 'تعلیق‌شده' };
const listSellers = (page: number, status: AdminSeller['status'] | '') => api.adminSellers({ page, status: status || undefined });

function SellerForm({ onClose, onSaved }: { onClose: () => void; onSaved: () => void }) {
  const [branches, setBranches] = useState<AdminBranch[] | null>(null);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);
  useEffect(() => {
    let active = true;
    void api.adminBranches().then((rows) => { if (active) setBranches(rows.filter((branch) => branch.isActive)); })
      .catch(() => { if (active) setError('دریافت شعبه‌ها ناموفق بود.'); });
    return () => { active = false; };
  }, []);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (saving) return;
    const form = new FormData(event.currentTarget);
    const value = (name: string) => String(form.get(name) ?? '').trim();
    setSaving(true);
    setError('');
    try {
      await api.createSeller({ phone: toLatinDigits(value('phone')), branchId: value('branch'), shopNameFa: value('name'),
        addressFa: value('address'), lat: Number(value('lat')), lng: Number(value('lng')) });
      onSaved();
    } catch (failure) {
      setError(failure instanceof ApiError ? failure.message : 'ثبت فروشنده ناموفق بود.');
    } finally { setSaving(false); }
  }

  return <Dialog title="ثبت فروشنده" onClose={onClose} dismissible={!saving}>
    <form onSubmit={(event) => void submit(event)} className="space-y-3">
      <Field label="نام فروشگاه"><input className="form-field" name="name" minLength={2} maxLength={120} required /></Field>
      <Field label="شماره موبایل فروشنده"><input className="form-field" name="phone" dir="ltr" type="tel" maxLength={25} required /></Field>
      <Field label="شعبه"><select className="form-field" name="branch" defaultValue="" disabled={!branches?.length} required>
        <option value="" disabled>{branches ? 'انتخاب شعبه' : 'دریافت شعبه‌ها'}</option>
        {branches?.map((branch) => <option key={branch.id} value={branch.id}>{branch.city?.nameFa} · {branch.nameFa}</option>)}
      </select></Field>
      {branches?.length === 0 && <p className="text-small text-muted">برای ثبت فروشنده یک شعبه فعال لازم است.</p>}
      <Field label="نشانی فروشگاه"><textarea className="form-field" name="address" minLength={5} maxLength={500} required /></Field>
      <div className="grid gap-2 sm:grid-cols-2">
        <Field label="عرض جغرافیایی"><input className="form-field" name="lat" dir="ltr" type="number" min={-90} max={90} step="any" required /></Field>
        <Field label="طول جغرافیایی"><input className="form-field" name="lng" dir="ltr" type="number" min={-180} max={180} step="any" required /></Field>
      </div>
      {error && <InlineAlert>{error}</InlineAlert>}
      <Button type="submit" loading={saving} disabled={!branches?.length}>ثبت برای بررسی</Button>
    </form>
  </Dialog>;
}

export function AdminSellersTab() {
  const list = usePagedAdminList(listSellers, '');
  const [creating, setCreating] = useState(false);
  const [selection, setSelection] = useState<AdminSeller | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState('');

  async function update(seller: AdminSeller) {
    setSaving(true); setError('');
    try {
      await api.updateSellerStatus(seller.id, seller.status === 'APPROVED' ? 'SUSPENDED' : 'APPROVED');
      setSelection(null);
      await list.reload();
    } catch (failure) { setError(failure instanceof ApiError ? failure.message : 'تغییر وضعیت فروشنده ناموفق بود.'); }
    finally { setSaving(false); }
  }

  return <section className="space-y-3" aria-labelledby="sellers-admin">
    <SectionHeader id="sellers-admin" aside={<Button onClick={() => setCreating(true)}>فروشنده جدید</Button>}>مدیریت فروشندگان</SectionHeader>
    <Field label="وضعیت فروشنده" className="max-w-xs"><select className="form-field" value={list.filter} onChange={(event) => list.setFilter(event.target.value as AdminSeller['status'] | '')}>
      <option value="">همه فروشندگان</option>
      {Object.entries(LABELS).map(([status, label]) => <option key={status} value={status}>{label}</option>)}
    </select></Field>
    {list.error ? <Feedback kind="error" action={<Button variant="secondary" onClick={() => void list.reload()}>تلاش دوباره</Button>}>{list.error}</Feedback> :
      !list.data ? <Feedback kind="loading">دریافت فروشندگان</Feedback> : list.data.items.length === 0 ? <Feedback kind="empty">فروشنده‌ای در این وضعیت یافت نشد.</Feedback> :
        <ul className="divide-y divide-edge rounded-card border border-edge bg-surface px-4">
          {list.data.items.map((seller) => <li key={seller.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div className="min-w-0"><p className="break-words font-bold">{seller.shopNameFa}</p>
              <p className="text-caption text-secondary">{seller.city.nameFa} · {seller.branch.nameFa} · <bdi dir="ltr">{seller.user.phone}</bdi></p></div>
            <div className="flex flex-wrap items-center gap-2"><StatusBadge tone={seller.status === 'APPROVED' ? 'success' : 'warning'}>{LABELS[seller.status]}</StatusBadge>
              <Button variant="secondary" onClick={() => { setSelection(seller); setError(''); }}>{seller.status === 'APPROVED' ? 'تعلیق' : 'تأیید'}</Button></div>
          </li>)}
        </ul>}
    <AdminPagination data={list.data} onPage={list.setPage} />
    {creating && <SellerForm onClose={() => setCreating(false)} onSaved={() => { setCreating(false); void list.reload(); }} />}
    {selection && <Dialog title={selection.status === 'APPROVED' ? 'تعلیق فروشنده' : 'تأیید فروشنده'} size="compact" onClose={() => setSelection(null)} dismissible={!saving}>
      <p className="mb-3 text-small text-secondary">{selection.shopNameFa}</p>
      {error && <InlineAlert>{error}</InlineAlert>}
      <Button loading={saving} onClick={() => void update(selection)}>ثبت وضعیت</Button>
    </Dialog>}
  </section>;
}
