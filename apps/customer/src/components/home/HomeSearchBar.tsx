'use client';

import { useRouter } from 'next/navigation';
import { ChevronDown, MapPin, Search, X } from 'lucide-react';
import { NotificationCenter } from '@homental/ui/notifications';
import { AccountButton } from '@/components/layout/AccountButton';
import { useSavedLocations } from '@/lib/use-saved-locations';
import { useAuthStore } from '@/store/auth.store';

export function HomeSearchBar({ query, setQuery }: { query: string; setQuery: (value: string) => void }) {
  const router = useRouter();
  const user = useAuthStore((s) => s.user);
  const accessToken = useAuthStore((s) => s.accessToken);
  const { properties, selectedProperty, selectLocation, failed } = useSavedLocations();

  return (
    <div className="relative z-20 flex items-center gap-1 rounded-full bg-white p-1.5 shadow-card ring-1 ring-slate-200/80 sm:gap-2 sm:p-2">
      <div role="search" className="flex min-w-0 flex-1 items-center gap-2 ps-2 sm:ps-4">
        <Search size={19} aria-hidden className="shrink-0 text-primary-700" />
        <input type="search" value={query} onChange={(e) => setQuery(e.target.value)}
          aria-label="جستجو در خدمات امنیتی" aria-controls="home-catalog"
          placeholder="جستجوی خدمات" className="min-h-[var(--target)] min-w-0 flex-1 rounded-lg bg-transparent text-body text-heading placeholder:text-slate-500" />
        {query && (
          <button type="button" aria-label="پاک کردن جستجو" onClick={() => setQuery('')} className="grid min-h-[var(--target)] w-[var(--target)] shrink-0 place-items-center rounded-full text-slate-600">
            <X size={15} />
          </button>
        )}
      </div>
      <div className="location-select relative flex min-h-[var(--target)] max-w-[32%] shrink-0 items-center gap-1 rounded-full bg-primary-50 px-2 text-xs font-bold text-primary-800 sm:px-4">
        <MapPin aria-hidden size={15} className="shrink-0" />
        <span className="truncate">{selectedProperty?.title ?? 'انتخاب مکان'}</span>
        <ChevronDown aria-hidden size={12} className="shrink-0" />
        <select value={selectedProperty?.id ?? ''} aria-label="انتخاب مکان" onChange={(e) => {
          if (e.target.value === 'manage') router.push('/properties');
          else selectLocation(e.target.value);
        }} className="absolute inset-0 h-full w-full cursor-pointer rounded-full opacity-0">
          <option value="">مکان جدید</option>
          {properties.map((p) => <option key={p.id} value={p.id}>{p.title} — {p.address}</option>)}
          {failed && <option disabled>دریافت مکان‌ها ناموفق بود</option>}
          <option value="manage">مدیریت مکان‌های ذخیره‌شده</option>
        </select>
      </div>
      {user && accessToken && <NotificationCenter key={user.id} accessToken={accessToken} />}
      <AccountButton />
    </div>
  );
}
