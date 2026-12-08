'use client';

import { useEffect, useState } from 'react';
import { api } from '@homental/api-client';
import type { CityDto } from '@homental/shared';

let cached: { rows: CityDto[]; expires: number } | undefined;
let pending: Promise<CityDto[]> | undefined;

export function getActiveCities(): Promise<CityDto[]> {
  if (cached && Date.now() < cached.expires) return Promise.resolve(cached.rows);
  pending ??= api.cities().then((rows) => {
    cached = { rows, expires: Date.now() + 60_000 };
    return rows;
  }).finally(() => { pending = undefined; });
  return pending;
}

export function useActiveCities() {
  const [cities, setCities] = useState<CityDto[] | null>(null);
  const [citiesError, setError] = useState(false);
  useEffect(() => {
    let active = true;
    void getActiveCities().then((rows) => { if (active) setCities(rows); }).catch(() => { if (active) setError(true); });
    return () => { active = false; };
  }, []);
  return { cities, citiesError };
}
