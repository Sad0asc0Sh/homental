'use client';

import { useEffect, useRef, useState } from 'react';
import { api } from '@homental/api-client';
import type { CustomerPropertyView } from '@homental/shared';
import { useAuthStore } from '@/store/auth.store';
import { useAdvisorStore } from '@/store/advisor.store';
import { getActiveCities } from './active-cities';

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
  const pricingSequence = useRef(0);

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
        try { remembered = localStorage.getItem(storageKey(owner)) ?? ''; } catch { /* Selection storage can be unavailable. */ }
      }
      const selected = properties.find((property) => property.id === remembered);
      setData({ owner, properties, selectedId: selected?.id ?? '' });
      if (selected) {
        const sequence = ++pricingSequence.current;
        updatePricingLocation(selected, () => current && pricingSequence.current === sequence);
      }
    }).catch(() => { if (current) setFailedOwner(owner); });
    return () => { current = false; };
  }, [owner]);

  const locations = data?.owner === owner ? data : null;
  function selectLocation(id: string) {
    if (!locations || (id && !locations.properties.some((p) => p.id === id))) return;
    setData({ ...locations, selectedId: id });
    const sequence = ++pricingSequence.current;
    updatePricingLocation(locations.properties.find((property) => property.id === id), () =>
      pricingSequence.current === sequence && useAuthStore.getState().user?.id === locations.owner);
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

function updatePricingLocation(property: CustomerPropertyView | undefined, isCurrent: () => boolean) {
  const setLocation = useAdvisorStore.getState().setPricingLocation;
  if (!property) { setLocation(null); return; }
  const point = { lat: property.lat, lng: property.lng };
  if (property.city?.slug || !property.cityId) { setLocation(property.city?.slug ?? null, point); return; }
  void getActiveCities().then((cities) => {
    if (isCurrent()) setLocation(cities.find((city) => city.id === property.cityId)?.slug ?? null, point);
  }).catch(() => { if (isCurrent()) setLocation(null, point); });
}
