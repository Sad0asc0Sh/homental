'use client';

import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { api, ApiError, type AdminCatalogService, type CatalogServiceInput } from '@homental/api-client';
import { Button, Checkbox, Feedback, Field, InlineAlert, SectionHeader, StatusBadge } from '@homental/ui';
import { Dialog } from '@homental/ui/dialog';
import { SERVICE_LABELS_FA, toPersianDigits, type LocationType, type SecurityPillar, type ServiceKey } from '@homental/shared';

const LOCATION_LABELS: Record<LocationType, string> = {
  APARTMENT: 'آپارتمان', VILLA: 'ویلا', SHOP: 'مغازه', PARKING: 'پارکینگ', WAREHOUSE: 'انبار',
};
const PILLAR_LABELS: Record<SecurityPillar, string> = { PHYSICAL: 'موانع فیزیکی', INTRUSION: 'هشدار نفوذ', MONITORING: 'دیده‌بانی' };
const stringify = (doc: Record<string, unknown> = {}) => JSON.stringify(doc, null, 2);

function parseDocument(value: string, name: string): Record<string, unknown> {
  try {
    const result: unknown = JSON.parse(value);
    if (result && typeof result === 'object' && !Array.isArray(result)) return result as Record<string, unknown>;
  } catch { /* Show the same field-specific error for malformed JSON. */ }
  throw new Error(`ساختار ${name} باید یک شیء JSON معتبر باشد.`);
}

function CatalogEditor({ service, available, onClose, onSaved }: {
  service: AdminCatalogService | null;
  available: ServiceKey[];
  onClose: () => void;
  onSaved: () => void;
}) {
  const [key, setKey] = useState<ServiceKey | ''>(service?.key ?? available[0] ?? '');
  const [pillar, setPillar] = useState<SecurityPillar>(service?.pillar ?? 'MONITORING');
  const [title, setTitle] = useState(service?.titleFa ?? '');
  const [subtitle, setSubtitle] = useState(service?.subtitleFa ?? '');
  const [description, setDescription] = useState(service?.descriptionFa ?? '');
  const [locations, setLocations] = useState(service?.supportedLocationTypes ?? Object.keys(LOCATION_LABELS) as LocationType[]);
  const [months, setMonths] = useState(String(service?.warrantyMonths ?? 12));
  const [ui, setUi] = useState(stringify(service?.uiSchema));
  const [pricing, setPricing] = useState(stringify(service?.pricingSchema));
  const [active, setActive] = useState(service?.isActive ?? true);
  const [error, setError] = useState('');
  const [saving, setSaving] = useState(false);

  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (!key || saving) return;
    setError('');
    setSaving(true);
    try {
      const metadata = { pillar, titleFa: title.trim(), subtitleFa: subtitle.trim() || undefined,
        descriptionFa: description.trim() || undefined, supportedLocationTypes: locations, warrantyMonths: Number(months) };
      if (service) {
        const patch: Partial<CatalogServiceInput> = { ...metadata };
        if (ui !== stringify(service.uiSchema)) patch.uiSchema = parseDocument(ui, 'فرم سرویس');
        if (pricing !== stringify(service.pricingSchema)) patch.pricingSchema = parseDocument(pricing, 'قیمت‌گذاری');
        await api.updateCatalogService(key, { ...patch, isActive: active });
      } else {
        await api.createCatalogService({ key, ...metadata, uiSchema: parseDocument(ui, 'فرم سرویس'), pricingSchema: parseDocument(pricing, 'قیمت‌گذاری') });
      }
      onSaved();
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : 'ذخیره سرویس ناموفق بود.');
    } finally {
      setSaving(false);
    }
  }

  return <Dialog title={service ? 'ویرایش سرویس' : 'سرویس جدید'} onClose={onClose} dismissible={!saving}>
    <form onSubmit={(event) => void submit(event)} className="space-y-3">
      {!service && <Field label="شناسه سرویس"><select value={key} onChange={(event) => setKey(event.target.value as ServiceKey)} className="form-field" required>
        {available.map((item) => <option key={item} value={item}>{SERVICE_LABELS_FA[item]}</option>)}
      </select></Field>}
      <Field label="گروه سرویس"><select value={pillar} onChange={(event) => setPillar(event.target.value as SecurityPillar)} className="form-field">
        {Object.entries(PILLAR_LABELS).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
      </select></Field>
      <Field label="عنوان سرویس"><input className="form-field" value={title} onChange={(event) => setTitle(event.target.value)} minLength={2} maxLength={80} required /></Field>
      <Field label="عنوان فرعی"><input className="form-field" value={subtitle} onChange={(event) => setSubtitle(event.target.value)} maxLength={160} /></Field>
      <Field label="توضیحات"><textarea className="form-field" value={description} onChange={(event) => setDescription(event.target.value)} maxLength={1000} /></Field>
      <Field label="مدت گارانتی (ماه)"><input className="form-field" type="number" min={1} max={60} value={months} onChange={(event) => setMonths(event.target.value)} required /></Field>
      <fieldset className="flex flex-wrap gap-2"><legend className="mb-1 text-small font-bold">مکان‌های پشتیبانی‌شده</legend>
        {(Object.keys(LOCATION_LABELS) as LocationType[]).map((location) => <Checkbox key={location} label={LOCATION_LABELS[location]} checked={locations.includes(location)}
          onChange={(event) => setLocations(event.target.checked ? [...locations, location] : locations.filter((value) => value !== location))} />)}
      </fieldset>
      {service && <Checkbox label="در کاتالوگ قابل مشاهده باشد" checked={active} onChange={(event) => setActive(event.target.checked)} />}
      <Field label="ساختار فرم سرویس (JSON)"><textarea className="form-field font-mono" dir="ltr" spellCheck={false} rows={7} value={ui} onChange={(event) => setUi(event.target.value)} required /></Field>
      <Field label="ساختار قیمت‌گذاری (JSON)"><textarea className="form-field font-mono" dir="ltr" spellCheck={false} rows={7} value={pricing} onChange={(event) => setPricing(event.target.value)} required /></Field>
      {error && <InlineAlert>{error}</InlineAlert>}
      <Button type="submit" loading={saving}>ذخیره سرویس</Button>
    </form>
  </Dialog>;
}

export function AdminCatalogTab() {
  const [services, setServices] = useState<AdminCatalogService[] | null>(null);
  const [error, setError] = useState('');
  const [editing, setEditing] = useState<AdminCatalogService | 'new' | null>(null);
  const load = useCallback(() => api.adminCatalogServices()
    .then((rows) => { setServices(rows); setError(''); })
    .catch((failure: unknown) => { setError(failure instanceof ApiError ? failure.message : 'دریافت کاتالوگ ناموفق بود.'); }), []);
  useEffect(() => { void load(); }, [load]);
  const remaining = (Object.keys(SERVICE_LABELS_FA) as ServiceKey[]).filter((key) => !services?.some((service) => service.key === key));
  return <section className="space-y-3" aria-labelledby="catalog-admin">
    <SectionHeader id="catalog-admin" aside={services && remaining.length > 0 ? <Button onClick={() => setEditing('new')}>سرویس جدید</Button> : null}>مدیریت کاتالوگ</SectionHeader>
    {error ? <Feedback kind="error" action={<Button variant="secondary" onClick={() => void load()}>تلاش دوباره</Button>}>{error}</Feedback> :
      !services ? <Feedback kind="loading">دریافت کاتالوگ</Feedback> : services.length === 0 ? <Feedback kind="empty">سرویسی ثبت نشده است.</Feedback> :
        <ul className="divide-y divide-edge rounded-card border border-edge bg-surface px-4">
          {services.map((service) => <li key={service.key} className="flex flex-wrap items-center justify-between gap-3 py-3">
            <div><p className="font-bold text-heading">{service.titleFa}</p><p className="text-caption text-muted">{PILLAR_LABELS[service.pillar]} · نسخه {toPersianDigits(service.version)}</p></div>
            <div className="flex items-center gap-2"><StatusBadge tone={service.isActive ? 'success' : 'neutral'}>{service.isActive ? 'فعال' : 'غیرفعال'}</StatusBadge>
              <Button variant="secondary" onClick={() => setEditing(service)}>ویرایش</Button></div>
          </li>)}
        </ul>}
    {editing && <CatalogEditor service={editing === 'new' ? null : editing} available={remaining} onClose={() => setEditing(null)} onSaved={() => { setEditing(null); void load(); }} />}
  </section>;
}
