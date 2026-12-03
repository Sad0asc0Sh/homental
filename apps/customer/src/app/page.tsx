'use client';

import { useState } from 'react';
import { CustomerStatusStrip } from '@/components/home/CustomerStatusStrip';
import { HOME_MODULES } from '@/components/home/home-modules';
import { HomeSearchBar } from '@/components/home/HomeSearchBar';
import { useAuthStore } from '@/store/auth.store';

export default function HomePage() {
  const [query, setQuery] = useState('');
  const customerId = useAuthStore((s) => s.accessToken && s.user?.role === 'CUSTOMER' ? s.user.id : null);
  return (
    <main className="safe-pt mx-auto max-w-5xl px-4 md:px-8">
      <div className="space-y-7 pb-10 pt-4 sm:space-y-8 sm:pt-6">
        <div className="space-y-3">
          <HomeSearchBar query={query} setQuery={setQuery} />
          {customerId && <div hidden={Boolean(query.trim())}><CustomerStatusStrip key={customerId} /></div>}
        </div>
        {HOME_MODULES.filter((module) => !query.trim() || module.showDuringSearch).map(({ id, Component }) => (
          <Component key={id} query={query} />
        ))}
      </div>
    </main>
  );
}
