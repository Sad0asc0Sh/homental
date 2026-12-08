'use client';

import dynamic from 'next/dynamic';

export interface MapPoint { lat: number; lng: number }

export interface LocationMapProps {
  label: string;
  center: MapPoint;
  point?: MapPoint;
  site?: MapPoint;
  onSelect?: (point: MapPoint) => void;
}

export function isMapPoint(point: MapPoint): boolean {
  return Number.isFinite(point.lat) && Math.abs(point.lat) <= 90 && Number.isFinite(point.lng) && Math.abs(point.lng) <= 180;
}

export const MASHHAD_PRESETS = [
  { nameFa: 'وکیل‌آباد', lat: 36.3105, lng: 59.5663 },
  { nameFa: 'احمدآباد', lat: 36.2873, lng: 59.6123 },
  { nameFa: 'سجاد', lat: 36.3018, lng: 59.5838 },
];

export const LocationMap = dynamic(() => import('./LeafletMap'), {
  ssr: false,
  loading: () => <div className="grid h-64 place-items-center rounded-card bg-slate-100 text-small text-secondary" role="status">در حال بارگیری نقشه</div>,
});
