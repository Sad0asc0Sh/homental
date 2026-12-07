'use client';

import { Fragment, useState, type ReactNode } from 'react';
import { CustomerStatusStrip } from '@/components/home/CustomerStatusStrip';
import { HomeCatalog } from './HomeCatalog';
import { HomeSearchBar } from '@/components/home/HomeSearchBar';
import { useAuthStore } from '@/store/auth.store';

interface HomeContentProps {
  modules: ReadonlyArray<{ id: string; showDuringSearch: boolean; content?: ReactNode }>;
}

export function HomeContent({ modules }: HomeContentProps) {
  const [query, setQuery] = useState('');
  const customerId = useAuthStore((s) => s.accessToken && s.user?.role === 'CUSTOMER' ? s.user.id : null);
  return (
    <main className="safe-pt page-container max-w-[var(--container-customer)]">
      <div className="space-y-[var(--section-gap)] pb-10 pt-4 sm:pt-6">
        <div className="space-y-3">
          <HomeSearchBar query={query} setQuery={setQuery} />
          {customerId && <div hidden={Boolean(query.trim())}><CustomerStatusStrip key={customerId} /></div>}
        </div>
        {modules.filter((module) => !query.trim() || module.showDuringSearch).map(({ id, content }) => (
          <Fragment key={id}>{id === 'catalog' ? <HomeCatalog query={query} /> : content}</Fragment>
        ))}
      </div>
    </main>
  );
}
