'use client';

import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, type Page } from '@homental/api-client';
import { Button } from '@homental/ui';
import { toPersianDigits } from '@homental/shared';

export function usePagedAdminList<T, Filter extends string>(fetchPage: (page: number, filter: Filter) => Promise<Page<T>>, initialFilter: NoInfer<Filter>) {
  const [filter, changeFilter] = useState<Filter>(initialFilter);
  const [page, setPage] = useState(1);
  const [data, setData] = useState<Page<T> | null>(null);
  const [error, setError] = useState('');
  const sequence = useRef(0);
  const reload = useCallback(() => {
    const current = ++sequence.current;
    return fetchPage(page, filter).then((result) => {
      if (current === sequence.current) { setData(result); setError(''); }
    }).catch((failure: unknown) => {
      if (current === sequence.current) setError(failure instanceof ApiError ? failure.message : 'دریافت اطلاعات ناموفق بود.');
    });
  }, [fetchPage, filter, page]);
  const invalidate = useCallback(() => { sequence.current++; }, []);

  useEffect(() => {
    void reload();
    return invalidate;
  }, [reload, invalidate]);

  function setFilter(next: Filter) {
    if (next === filter) return;
    changeFilter(next); setPage(1); setData(null); setError('');
  }

  return { filter, setFilter, data, error, reload, page, setPage };
}

export function AdminPagination({ data, onPage }: { data: Page<unknown> | null; onPage: (page: number) => void }) {
  if (!data || data.total <= data.limit) return null;
  return <nav aria-label="صفحه‌بندی" className="flex flex-wrap items-center justify-between gap-2">
    <Button variant="secondary" disabled={data.page <= 1} onClick={() => onPage(data.page - 1)}>صفحه قبل</Button>
    <span className="text-small text-muted">صفحه {toPersianDigits(data.page)}</span>
    <Button variant="secondary" disabled={data.page * data.limit >= data.total} onClick={() => onPage(data.page + 1)}>صفحه بعد</Button>
  </nav>;
}
