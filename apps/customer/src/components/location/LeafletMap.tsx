'use client';

import { useEffect, useRef, useState } from 'react';
import * as leaflet from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { Button } from '@homental/ui';
import type { LocationMapProps, MapPoint } from './LocationMap';

const tileUrl = process.env.NEXT_PUBLIC_MAP_TILE_URL || 'https://tile.openstreetmap.org/{z}/{x}/{y}.png';
const coordinates = ({ lat, lng }: MapPoint): leaflet.LatLngTuple => [lat, lng];

export default function LeafletMap({ label, center, point, site, onSelect }: LocationMapProps) {
  const container = useRef<HTMLDivElement>(null);
  const mapRef = useRef<leaflet.Map | null>(null);
  const markers = useRef<leaflet.LayerGroup | null>(null);
  const initialCenter = useRef(center);
  const select = useRef(onSelect);
  const [tileError, setTileError] = useState(false);
  useEffect(() => { select.current = onSelect; }, [onSelect]);

  useEffect(() => {
    if (!container.current) return;
    const map = leaflet.map(container.current, { scrollWheelZoom: false, zoomControl: false }).setView(coordinates(initialCenter.current), 14);
    mapRef.current = map;
    map.attributionControl.setPrefix(false);
    leaflet.control.zoom({ zoomInTitle: 'بزرگ‌نمایی', zoomOutTitle: 'کوچک‌نمایی' }).addTo(map);
    leaflet.tileLayer(tileUrl, {
      maxZoom: 19, referrerPolicy: 'origin', attribution: '© <a href="https://www.openstreetmap.org/copyright">OpenStreetMap contributors</a>',
    }).on('tileerror', () => setTileError(true)).on('tileload', () => setTileError(false)).addTo(map);
    markers.current = leaflet.layerGroup().addTo(map);
    map.on('click', (event: leaflet.LeafletMouseEvent) => {
      const { lat, lng } = event.latlng.wrap();
      select.current?.({ lat, lng });
    });
    return () => { map.remove(); mapRef.current = null; markers.current = null; };
  }, []);

  const { lat, lng } = center;
  useEffect(() => {
    mapRef.current?.panTo([lat, lng], { animate: false });
  }, [lat, lng]);

  const pointLat = point?.lat;
  const pointLng = point?.lng;
  const siteLat = site?.lat;
  const siteLng = site?.lng;
  useEffect(() => {
    const layer = markers.current?.clearLayers();
    if (!layer) return;
    if (siteLat !== undefined && siteLng !== undefined) {
      leaflet.circleMarker([siteLat, siteLng], { radius: 7, color: '#fff', fillColor: '#0b7663', fillOpacity: 1 }).addTo(layer).bindTooltip('محل سفارش');
    }
    if (pointLat !== undefined && pointLng !== undefined) {
      leaflet.circleMarker([pointLat, pointLng], { radius: 9, color: '#fff', fillColor: '#145eab', fillOpacity: 1 }).addTo(layer).bindTooltip(label);
    }
  }, [label, pointLat, pointLng, siteLat, siteLng]);

  return <div className="space-y-2">
    <div ref={container} role="region" aria-label={label} dir="ltr" className="relative isolate z-0 h-64 w-full rounded-card border border-edge bg-slate-100" />
    {tileError && <p role="status" className="text-caption text-muted">بارگیری بخشی از نقشه ممکن نشد.</p>}
    {onSelect && <Button variant="secondary" onClick={() => {
      const selected = mapRef.current?.getCenter().wrap();
      if (selected) onSelect({ lat: selected.lat, lng: selected.lng });
    }}>انتخاب مرکز نقشه</Button>}
  </div>;
}
