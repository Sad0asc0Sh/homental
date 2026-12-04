'use client';

import { useEffect, useState } from 'react';
import { api } from '@homental/api-client';
import type { CustomerPropertyView } from '@homental/shared';
import { useAuthStore } from '@/store/auth.store';

interface Locations {
  owner: string;
  properties: CustomerPropertyView[];
  selectedId: string;
}

const storageKey = (owner: string) => `homental-location:${owner}`;
const sessionSelection = new Map<string, string>();

export function useSavedLocations() {
  const owner = useAuthStore((s) => s.accessToken && s.user?.role === 'CUSTOMER' ? s.user.id : null);
  const [previousOwner, setPreviousOwner] = useState(owner);
  const [data, setData] = useState<Locations | null>(null);
  const [failedOwner, setFailedOwner] = useState<string | null>(null);

  if (owner !== previousOwner) {
    setPreviousOwner(owner);
    setData(null);
    setFailedOwner(null);
  }

  useEffect(() => {
    let current = true;
    if (!owner) return;
    void api.properties().then((rows) => {
      if (!current) return;
      const properties = rows.filter((property) => !property.isArchived);
      let remembered = sessionSelection.get(owner);
      if (remembered === undefined) {
        try { remembered = localStorage.getItem(storageKey(owner)) ?? ''; } catch { /* Use Mashhad by default. */ }
      }
      setData({ owner, properties, selectedId: properties.find((p) => p.id === remembered)?.id ?? '' });
    }).catch(() => { if (current) setFailedOwner(owner); });
    return () => { current = false; };
  }, [owner]);

  const locations = data?.owner === owner ? data : null;
  function selectLocation(id: string) {
    if (!locations || (id && !locations.properties.some((p) => p.id === id))) return;
    setData({ ...locations, selectedId: id });
    try {
      localStorage.setItem(storageKey(locations.owner), id);
      sessionSelection.delete(locations.owner);
    } catch { sessionSelection.set(locations.owner, id); }
  }
  return {
    properties: locations?.properties ?? [],
    selectedProperty: locations?.properties.find((p) => p.id === locations.selectedId),
    failed: Boolean(owner && failedOwner === owner),
    selectLocation,
  };
}
