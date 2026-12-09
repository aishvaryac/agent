import React, { useEffect, useRef, useState } from 'react';
import L from 'leaflet';
import 'leaflet/dist/leaflet.css';
import { MapPin, Navigation, Search, Truck } from 'lucide-react';
import { authFetch } from '../utils/api.js';

const DEFAULT_HUB = {
  name: 'NEXUS Manufacturing Hub (Coimbatore)',
  city: 'Coimbatore',
  lat: 11.0168,
  lng: 76.9558,
};

const QUICK_CITIES = [
  { label: 'Chennai', lat: 13.0827, lng: 80.2707, km: 521.4, days: 2 },
  { label: 'Bengaluru', lat: 12.9716, lng: 77.5946, km: 278.7, days: 2 },
  { label: 'Madurai', lat: 9.9252, lng: 78.1198, km: 214.8, days: 2 },
  { label: 'Coimbatore', lat: 11.0168, lng: 76.9558, km: 0, days: 1 },
  { label: 'Hyderabad', lat: 17.385, lng: 78.4867, km: 886.9, days: 3 },
  { label: 'Pune', lat: 18.5204, lng: 73.8567, km: 1094.7, days: 3 },
];

function makePinIcon(color, label, pulse = false) {
  return L.divIcon({
    className: 'nexus-leaflet-pin',
    iconSize: [28, 28],
    iconAnchor: [14, 28],
    popupAnchor: [0, -26],
    html: `
      <div style="position:relative;display:flex;align-items:center;justify-content:center;width:28px;height:28px;">
        ${
          pulse
            ? `<span style="position:absolute;width:26px;height:26px;border-radius:9999px;background:${color};opacity:0.25;"></span>`
            : ''
        }
        <svg width="26" height="28" viewBox="0 0 24 28" fill="none" xmlns="http://www.w3.org/2000/svg" style="filter:drop-shadow(0 3px 5px rgba(9,17,56,0.35));">
          <path d="M12 0C5.373 0 0 5.373 0 12c0 8.25 12 16 12 16s12-7.75 12-16c0-6.627-5.373-12-12-12z" fill="${color}" stroke="#ffffff" stroke-width="2"/>
          <circle cx="12" cy="11" r="4" fill="#ffffff"/>
        </svg>
        <span style="position:absolute;top:29px;left:50%;transform:translateX(-50%);white-space:nowrap;background:rgba(9,17,56,0.88);color:#fff;font-size:10px;font-weight:700;padding:1px 6px;border-radius:9999px;pointer-events:none;">${label}</span>
      </div>
    `,
  });
}

export const DeliveryMapPicker = ({
  deliveryPlace,
  selectedLocation,
  factoryHub = DEFAULT_HUB,
  vendors = [],
  onLocationChange,
  onError,
}) => {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const deliveryMarkerRef = useRef(null);
  const routeLineRef = useRef(null);
  const vendorLayerRef = useRef(null);
  const hubMarkerRef = useRef(null);

  const [mapQuery, setMapQuery] = useState('');
  const [searching, setSearching] = useState(false);

  const reverseLookup = async (lat, lng) => {
    setSearching(true);
    try {
      const res = await authFetch(
        `/api/geo/reverse?lat=${encodeURIComponent(lat)}&lng=${encodeURIComponent(lng)}`
      );
      const data = await res.json();
      if (!res.ok || !data.ok || !data.location) {
        throw new Error(data.error || 'Could not resolve clicked location.');
      }
      onLocationChange(data.location);
    } catch (err) {
      onError?.(err instanceof Error ? err.message : 'Map lookup failed');
    } finally {
      setSearching(false);
    }
  };

  const handleSearch = async (queryText) => {
    const q = (queryText ?? mapQuery).trim() || deliveryPlace.trim();
    if (!q) return;
    setSearching(true);
    try {
      const res = await authFetch(`/api/geo/search?q=${encodeURIComponent(q)}`);
      const data = await res.json();
      if (!res.ok || !data.ok || !data.location) {
        onError?.(data.error || `Location "${q}" not found on map.`);
        return;
      }
      onLocationChange(data.location);
    } catch {
      onError?.('Unable to reach Python geocoding service.');
    } finally {
      setSearching(false);
    }
  };

  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const map = L.map(containerRef.current, {
      center: [
        (factoryHub.lat + selectedLocation.lat) / 2,
        (factoryHub.lng + selectedLocation.lng) / 2,
      ],
      zoom: 6,
      scrollWheelZoom: true,
    });

    L.tileLayer('https://{s}.tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 18,
    }).addTo(map);

    const vendorLayer = L.layerGroup().addTo(map);
    vendorLayerRef.current = vendorLayer;

    const hubMarker = L.marker([factoryHub.lat, factoryHub.lng], {
      icon: makePinIcon('#7c3aed', 'Factory Hub'),
    })
      .bindPopup(
        `<strong>${factoryHub.name}</strong><br/><span style="font-size:11px;">Origin Manufacturing Plant</span>`
      )
      .addTo(map);
    hubMarkerRef.current = hubMarker;

    const deliveryMarker = L.marker([selectedLocation.lat, selectedLocation.lng], {
      icon: makePinIcon('#2563eb', 'Delivery', true),
      draggable: true,
    })
      .bindPopup(`<strong>Delivery Destination</strong><br/>${selectedLocation.name}`)
      .addTo(map);

    deliveryMarker.on('dragend', () => {
      const pos = deliveryMarker.getLatLng();
      void reverseLookup(pos.lat, pos.lng);
    });
    deliveryMarkerRef.current = deliveryMarker;

    const routeLine = L.polyline(
      [
        [factoryHub.lat, factoryHub.lng],
        [selectedLocation.lat, selectedLocation.lng],
      ],
      {
        color: '#6d28d9',
        weight: 3,
        dashArray: '7, 7',
        opacity: 0.85,
      }
    ).addTo(map);
    routeLineRef.current = routeLine;

    map.on('click', (e) => {
      void reverseLookup(e.latlng.lat, e.latlng.lng);
    });

    mapRef.current = map;
    setTimeout(() => map.invalidateSize(), 150);

    return () => {
      map.remove();
      mapRef.current = null;
      deliveryMarkerRef.current = null;
      routeLineRef.current = null;
      vendorLayerRef.current = null;
      hubMarkerRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    const layer = vendorLayerRef.current;
    if (!layer) return;
    layer.clearLayers();
    vendors.forEach((v) => {
      L.circleMarker([v.lat, v.lng], {
        radius: 6,
        color: '#4338ca',
        fillColor: '#818cf8',
        fillOpacity: 0.85,
        weight: 2,
      })
        .bindTooltip(`${v.name} (${v.city})`, { direction: 'top' })
        .addTo(layer);
    });
  }, [vendors]);

  useEffect(() => {
    const map = mapRef.current;
    const marker = deliveryMarkerRef.current;
    const line = routeLineRef.current;
    const hub = hubMarkerRef.current;
    if (!map || !marker || !line) return;

    hub?.setLatLng([factoryHub.lat, factoryHub.lng]);
    marker.setLatLng([selectedLocation.lat, selectedLocation.lng]);
    marker.setPopupContent(
      `<strong>${selectedLocation.name}</strong><br/><span style="font-size:11px;">${selectedLocation.distance_km} km • Est. ${selectedLocation.estimated_transit_days}d transit</span>`
    );
    line.setLatLngs([
      [factoryHub.lat, factoryHub.lng],
      [selectedLocation.lat, selectedLocation.lng],
    ]);

    const bounds = L.latLngBounds([
      [factoryHub.lat, factoryHub.lng],
      [selectedLocation.lat, selectedLocation.lng],
    ]);
    map.fitBounds(bounds, { padding: [44, 44], maxZoom: 11 });
  }, [factoryHub, selectedLocation]);

  return (
    <div className="mt-4 rounded-2xl border border-indigo-200/80 bg-[#f6f8ff] p-3.5">
      <div className="flex flex-wrap items-center justify-between gap-2.5 mb-3">
        <div className="flex items-center gap-2">
          <div className="flex h-7 w-7 items-center justify-center rounded-lg bg-[#ede9fe] text-[#6d28d9]">
            <MapPin className="h-4 w-4" />
          </div>
          <div>
            <div className="text-xs font-bold text-[#091138]">
              Live Delivery Route Map (Click or Drag Pin)
            </div>
            <div className="text-[11px] text-slate-500">
              Origin: {factoryHub.city} Hub &rarr; Destination:{' '}
              <span className="font-semibold text-[#4f46e5]">{selectedLocation.name}</span>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full border border-indigo-200 bg-white px-2.5 py-1 text-[11px] font-semibold text-[#091138]">
            <Navigation className="h-3 w-3 text-[#7c3aed]" />
            {selectedLocation.distance_km} km
          </span>
          <span className="inline-flex items-center gap-1 rounded-full border border-emerald-200 bg-emerald-50 px-2.5 py-1 text-[11px] font-semibold text-emerald-700">
            <Truck className="h-3 w-3" />
            Est. {selectedLocation.estimated_transit_days}d transit
          </span>
          <span className="rounded-full bg-white/90 border border-slate-200 px-2.5 py-1 font-mono text-[10px] text-slate-600">
            {selectedLocation.lat.toFixed(3)}, {selectedLocation.lng.toFixed(3)}
          </span>
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 mb-3">
        <div className="relative flex-1 min-w-[220px]">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            value={mapQuery}
            onChange={(e) => setMapQuery(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === 'Enter') {
                e.preventDefault();
                void handleSearch();
              }
            }}
            placeholder="Search any city, industrial estate, or address on OpenStreetMap..."
            className="w-full rounded-xl border border-indigo-200 bg-white pl-8 pr-3 py-1.5 text-xs text-[#091138] focus:border-[#6366f1] focus:outline-none"
          />
        </div>
        <button
          type="button"
          onClick={() => void handleSearch()}
          disabled={searching}
          className="rounded-xl border border-indigo-200 bg-white px-3 py-1.5 text-xs font-semibold text-[#4f46e5] hover:bg-indigo-50 disabled:opacity-50 cursor-pointer"
        >
          {searching ? 'Locating...' : 'Find on Map'}
        </button>

        <div className="flex flex-wrap items-center gap-1.5">
          {QUICK_CITIES.map((city) => {
            const active = deliveryPlace.toLowerCase().includes(city.label.toLowerCase());
            return (
              <button
                key={city.label}
                type="button"
                onClick={() =>
                  onLocationChange({
                    name: city.label,
                    lat: city.lat,
                    lng: city.lng,
                    distance_km: city.km,
                    estimated_transit_days: city.days,
                  })
                }
                className={`rounded-full px-2.5 py-1 text-[11px] font-semibold transition cursor-pointer ${
                  active
                    ? 'bg-[#6d28d9] text-white shadow-sm'
                    : 'border border-indigo-200/80 bg-white text-slate-600 hover:border-indigo-300 hover:text-[#4f46e5]'
                }`}
              >
                {city.label}
              </button>
            );
          })}
        </div>
      </div>

      <div className="relative overflow-hidden rounded-xl border border-indigo-200/90 bg-slate-100 shadow-inner">
        <div ref={containerRef} className="h-[290px] w-full z-0" />
        <div className="pointer-events-none absolute bottom-2 left-2 z-[400] flex flex-wrap items-center gap-2 rounded-lg bg-white/92 px-2.5 py-1 text-[10px] font-semibold text-slate-700 shadow-sm backdrop-blur">
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[#7c3aed]" /> Factory Hub
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[#2563eb]" /> Customer Pin
          </span>
          <span className="inline-flex items-center gap-1">
            <span className="h-2 w-2 rounded-full bg-[#818cf8]" /> Suppliers
          </span>
        </div>
      </div>
    </div>
  );
};
