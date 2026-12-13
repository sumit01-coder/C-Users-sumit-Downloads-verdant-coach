import React, { useEffect, useMemo, useRef, useState } from 'react';
import L from 'leaflet';
import { Clock, Compass, Crosshair, Gauge, Navigation, Pause, Play, Users } from 'lucide-react';
import { BUS_MODELS } from '../data/openSourceBusModels';
import type { BusModel, BusRoute } from '../types/bus';
import {
  computeLiveBusSpeedKmh,
  computeSeatOccupancyStats,
  formatDuration,
  interpolateBusPosition,
} from '../utils/bookingLogic';

interface LiveBusMapProps {
  routes: BusRoute[];
  busModelsById: Record<string, BusModel>;
  occupancyByTrip: Record<string, string[]>;
  initialSelectedRouteId?: string | null;
  onSelectRouteForSeats: (route: BusRoute) => void;
}

function buildBusMarkerHtml(
  routeCode: string,
  bearingDeg: number,
  speedKmh: number,
  isSelected: boolean,
): string {
  const width = isSelected ? 30 : 24;
  const height = isSelected ? 54 : 44;
  const bodyFill = isSelected ? '#047857' : '#ffffff';
  const bodyStroke = isSelected ? '#ffffff' : '#047857';
  const roofFill = isSelected ? '#065f46' : '#ecfdf5';
  const acUnitFill = isSelected ? '#d1fae5' : '#10b981';
  const stripeFill = isSelected ? '#34d399' : '#059669';

  return `<div class="verdant-bus-pin-wrap">
    <div class="verdant-bus-model-stage">
      ${isSelected ? '<span class="verdant-bus-pulse-ring"></span>' : ''}
      <div class="verdant-bus-svg-rotator" data-bus-arrow style="transform:rotate(${Math.round(
        bearingDeg,
      )}deg);">
        <svg width="${width}" height="${height}" viewBox="0 0 32 58" fill="none" xmlns="http://www.w3.org/2000/svg" aria-hidden="true">
          <!-- Side wing mirrors -->
          <rect x="0.5" y="9" width="3" height="5" rx="1.2" fill="#0f172a"/>
          <rect x="28.5" y="9" width="3" height="5" rx="1.2" fill="#0f172a"/>
          <!-- Main coach chassis -->
          <rect x="3" y="2" width="26" height="54" rx="7" fill="${bodyFill}" stroke="${bodyStroke}" stroke-width="2"/>
          <!-- Headlight beams & lenses -->
          <rect x="5.5" y="2.8" width="5" height="2" rx="1" fill="#fef08a"/>
          <rect x="21.5" y="2.8" width="5" height="2" rx="1" fill="#fef08a"/>
          <!-- Panoramic front windshield -->
          <path d="M5.5 11C5.5 7.6 8.2 5.5 16 5.5C23.8 5.5 26.5 7.6 26.5 11L25.5 15.5H6.5L5.5 11Z" fill="#0f172a"/>
          <path d="M7.5 10.5C8.5 8.6 11.8 7.5 16 7.5C20.2 7.5 23.5 8.6 24.5 10.5" stroke="#38bdf8" stroke-width="1.2" stroke-linecap="round" opacity="0.7"/>
          <!-- Coach roof deck -->
          <rect x="6" y="17.5" width="20" height="31" rx="3.5" fill="${roofFill}"/>
          <!-- Twin emerald livery stripes -->
          <rect x="7.5" y="19.5" width="2" height="27" rx="1" fill="${stripeFill}"/>
          <rect x="22.5" y="19.5" width="2" height="27" rx="1" fill="${stripeFill}"/>
          <!-- Roof AC condenser pods -->
          <rect x="10.5" y="20.5" width="11" height="7" rx="2" fill="${acUnitFill}"/>
          <line x1="12.5" y1="24" x2="19.5" y2="24" stroke="${bodyFill}" stroke-width="1.2" stroke-linecap="round"/>
          <rect x="11" y="31" width="10" height="5.5" rx="1.5" fill="${bodyFill}" opacity="0.85"/>
          <rect x="10.5" y="39.5" width="11" height="6.5" rx="2" fill="${acUnitFill}"/>
          <!-- Rear window & brake lights -->
          <rect x="7" y="50" width="18" height="3" rx="1.5" fill="#0f172a" opacity="0.85"/>
          <rect x="5.5" y="53.6" width="4.5" height="1.8" rx="0.9" fill="#fb7185"/>
          <rect x="22" y="53.6" width="4.5" height="1.8" rx="0.9" fill="#fb7185"/>
        </svg>
      </div>
    </div>
    <div class="verdant-bus-caption ${
      isSelected ? 'verdant-bus-caption-selected' : 'verdant-bus-caption-other'
    }">
      ${isSelected ? '<span class="verdant-bus-live-dot"></span>' : ''}
      <span>${routeCode}</span>
      <span aria-hidden="true">·</span>
      <span class="verdant-bus-speed-text" data-bus-speed>${speedKmh} km/h</span>
    </div>
  </div>`;
}

export const LiveBusMap: React.FC<LiveBusMapProps> = ({
  routes,
  busModelsById,
  occupancyByTrip,
  initialSelectedRouteId,
  onSelectRouteForSeats,
}) => {
  const [selectedRouteId, setSelectedRouteId] = useState<string>(
    initialSelectedRouteId || routes[0]?.id || '',
  );
  const [isAnimating, setIsAnimating] = useState<boolean>(true);
  const [followBus, setFollowBus] = useState<boolean>(false);

  const [progressMap, setProgressMap] = useState<Record<string, number>>(() => {
    const init: Record<string, number> = {};
    for (const r of routes) {
      init[r.id] = r.liveProgressPct;
    }
    return init;
  });

  const progressRef = useRef<Record<string, number>>({});
  const selectedRouteIdRef = useRef<string>(selectedRouteId);
  const followBusRef = useRef<boolean>(followBus);

  useEffect(() => {
    selectedRouteIdRef.current = selectedRouteId;
  }, [selectedRouteId]);

  useEffect(() => {
    followBusRef.current = followBus;
  }, [followBus]);

  useEffect(() => {
    for (const r of routes) {
      if (progressRef.current[r.id] === undefined) {
        progressRef.current[r.id] = r.liveProgressPct;
      }
    }
  }, [routes]);

  const mapContainerRef = useRef<HTMLDivElement | null>(null);
  const mapInstanceRef = useRef<L.Map | null>(null);
  const busMarkersRef = useRef<Record<string, L.Marker>>({});
  const polylinesRef = useRef<Record<string, L.Polyline>>({});
  const flowPolylineRef = useRef<L.Polyline | null>(null);
  const stopLayerRef = useRef<L.LayerGroup | null>(null);

  useEffect(() => {
    if (initialSelectedRouteId) {
      setSelectedRouteId(initialSelectedRouteId);
    }
  }, [initialSelectedRouteId]);

  const selectedRoute = useMemo(
    () => routes.find((r) => r.id === selectedRouteId) || routes[0],
    [routes, selectedRouteId],
  );

  // Initialize Leaflet map once
  useEffect(() => {
    if (!mapContainerRef.current || mapInstanceRef.current) return;

    const map = L.map(mapContainerRef.current, {
      center: [20.5, 76.5],
      zoom: 5,
      zoomControl: true,
    });

    L.tileLayer('https://tile.openstreetmap.org/{z}/{x}/{y}.png', {
      attribution: '&copy; OpenStreetMap contributors',
      maxZoom: 19,
    }).addTo(map);

    stopLayerRef.current = L.layerGroup().addTo(map);

    // Draw all route polylines & bus markers
    routes.forEach((route, idx) => {
      const latlngs: [number, number][] = route.stops.map((s) => [s.lat, s.lng]);
      const isSelected = route.id === selectedRouteIdRef.current;

      const line = L.polyline(latlngs, {
        color: isSelected ? '#047857' : '#94a3b8',
        weight: isSelected ? 4.5 : 2,
        opacity: isSelected ? 0.9 : 0.45,
        dashArray: isSelected ? undefined : '6 6',
      }).addTo(map);
      polylinesRef.current[route.id] = line;

      const currentProgress = progressRef.current[route.id] ?? route.liveProgressPct;
      const pos = interpolateBusPosition(route.stops, currentProgress);
      const speedKmh = computeLiveBusSpeedKmh(route.liveSpeedKmh, currentProgress, idx);

      const icon = L.divIcon({
        className: 'verdant-bus-marker',
        html: buildBusMarkerHtml(route.routeCode, pos.bearingDeg, speedKmh, isSelected),
        iconSize: [0, 0],
        iconAnchor: [0, 0],
      });

      const marker = L.marker([pos.lat, pos.lng], {
        icon,
        zIndexOffset: isSelected ? 600 : 100,
      }).addTo(map);

      marker.on('click', () => {
        setSelectedRouteId(route.id);
      });
      busMarkersRef.current[route.id] = marker;
    });

    // Animated dash overlay for active route direction flow
    flowPolylineRef.current = L.polyline([], {
      color: '#34d399',
      weight: 3,
      opacity: 0.9,
      dashArray: '10 10',
      className: 'verdant-route-flow',
    }).addTo(map);

    mapInstanceRef.current = map;

    return () => {
      map.remove();
      mapInstanceRef.current = null;
      busMarkersRef.current = {};
      polylinesRef.current = {};
      flowPolylineRef.current = null;
    };
  }, [routes]);

  // Smooth 60fps requestAnimationFrame movement + speed DOM update
  useEffect(() => {
    if (!isAnimating) return;

    let rafId = 0;
    let lastTime = performance.now();
    let lastStateSync = lastTime;
    let lastPanSync = lastTime;

    const tick = (now: number) => {
      const dtSeconds = Math.min(0.1, (now - lastTime) / 1000);
      lastTime = now;

      routes.forEach((route, idx) => {
        const cur = progressRef.current[route.id] ?? route.liveProgressPct;
        const stepPct = dtSeconds * (route.liveSpeedKmh / 65);
        const updated = cur + stepPct >= 98 ? 4 : cur + stepPct;
        progressRef.current[route.id] = updated;

        const pos = interpolateBusPosition(route.stops, updated);
        const speedKmh = computeLiveBusSpeedKmh(route.liveSpeedKmh, updated, idx);
        const marker = busMarkersRef.current[route.id];
        if (marker) {
          marker.setLatLng([pos.lat, pos.lng]);
          const el = marker.getElement();
          if (el) {
            const arrowEl = el.querySelector<HTMLElement>('[data-bus-arrow]');
            if (arrowEl) {
              arrowEl.style.transform = `rotate(${Math.round(pos.bearingDeg)}deg)`;
            }
            const speedEl = el.querySelector<HTMLElement>('[data-bus-speed]');
            if (speedEl) {
              speedEl.textContent = `${speedKmh} km/h`;
            }
          }
        }
      });

      // Sync React telemetry state smoothly every 450ms
      if (now - lastStateSync >= 450) {
        lastStateSync = now;
        const snapshot: Record<string, number> = {};
        for (const r of routes) {
          snapshot[r.id] = Number((progressRef.current[r.id] ?? r.liveProgressPct).toFixed(2));
        }
        setProgressMap(snapshot);
      }

      // Optionally keep map centered on active bus
      if (followBusRef.current && now - lastPanSync >= 900) {
        lastPanSync = now;
        const map = mapInstanceRef.current;
        const active = routes.find((r) => r.id === selectedRouteIdRef.current);
        if (map && active) {
          const p = progressRef.current[active.id] ?? active.liveProgressPct;
          const activePos = interpolateBusPosition(active.stops, p);
          map.panTo([activePos.lat, activePos.lng], { animate: true, duration: 0.6 });
        }
      }

      rafId = window.requestAnimationFrame(tick);
    };

    rafId = window.requestAnimationFrame(tick);
    return () => window.cancelAnimationFrame(rafId);
  }, [isAnimating, routes]);

  // Update marker active styling & polyline highlight only when selectedRouteId changes
  useEffect(() => {
    const map = mapInstanceRef.current;
    if (!map) return;

    routes.forEach((route, idx) => {
      const progress = progressRef.current[route.id] ?? route.liveProgressPct;
      const pos = interpolateBusPosition(route.stops, progress);
      const speedKmh = computeLiveBusSpeedKmh(route.liveSpeedKmh, progress, idx);
      const marker = busMarkersRef.current[route.id];
      const isSelected = route.id === selectedRouteId;

      if (marker) {
        marker.setZIndexOffset(isSelected ? 600 : 100);
        marker.setIcon(
          L.divIcon({
            className: 'verdant-bus-marker',
            html: buildBusMarkerHtml(route.routeCode, pos.bearingDeg, speedKmh, isSelected),
            iconSize: [0, 0],
            iconAnchor: [0, 0],
          }),
        );
      }

      const line = polylinesRef.current[route.id];
      if (line) {
        line.setStyle({
          color: isSelected ? '#047857' : '#94a3b8',
          weight: isSelected ? 4.5 : 2,
          opacity: isSelected ? 0.9 : 0.45,
          dashArray: isSelected ? undefined : '6 6',
        });
      }
    });

    if (flowPolylineRef.current && selectedRoute) {
      flowPolylineRef.current.setLatLngs(
        selectedRoute.stops.map((s) => [s.lat, s.lng] as [number, number]),
      );
      flowPolylineRef.current.bringToFront();
    }
  }, [selectedRouteId, routes, selectedRoute]);

  // Update stop pins and pan smoothly when selectedRoute changes
  useEffect(() => {
    const map = mapInstanceRef.current;
    const stopLayer = stopLayerRef.current;
    if (!map || !stopLayer || !selectedRoute) return;

    stopLayer.clearLayers();
    for (const stop of selectedRoute.stops) {
      L.circleMarker([stop.lat, stop.lng], {
        radius: 6,
        color: '#047857',
        weight: 2.5,
        fillColor: '#ffffff',
        fillOpacity: 1,
      })
        .bindPopup(
          `<div style="font-family:DM Sans,sans-serif;font-size:12px;"><strong>${stop.name}</strong><br/><span style="color:#047857;">Code: ${stop.code}</span></div>`,
        )
        .addTo(stopLayer);
    }

    const bounds = L.latLngBounds(selectedRoute.stops.map((s) => [s.lat, s.lng] as [number, number]));
    map.stop();
    map.fitBounds(bounds, { padding: [56, 56], maxZoom: 8, animate: false });
  }, [selectedRoute]);

  const selectedRouteIndex = Math.max(
    0,
    routes.findIndex((r) => r.id === selectedRoute.id),
  );
  const activeProgress = progressMap[selectedRoute.id] ?? selectedRoute.liveProgressPct;
  const activePos = interpolateBusPosition(selectedRoute.stops, activeProgress);
  const activeSpeedKmh = computeLiveBusSpeedKmh(
    selectedRoute.liveSpeedKmh,
    activeProgress,
    selectedRouteIndex,
  );
  const activeModel = busModelsById[selectedRoute.busModelId] || BUS_MODELS[selectedRoute.busModelId];
  const occupied = occupancyByTrip[selectedRoute.tripId] || selectedRoute.initialOccupiedSeats;
  const stats = computeSeatOccupancyStats(activeModel.seatLayoutTemplate, occupied);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-6 border-b border-emerald-100">
        <div>
          <p className="text-xs font-semibold text-emerald-700">
            GTFS-Realtime Fleet Telemetry
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold text-slate-900">
            Live Indian Bus Tracking Map
          </h1>
          <p className="mt-1 text-sm text-slate-600">
            Watch live animated coaches moving across Indian national highways with real-time speed (km/h), heading, ETA, and berth availability.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2.5 shrink-0">
          <button
            type="button"
            onClick={() => setIsAnimating((prev) => !prev)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors whitespace-nowrap"
          >
            {isAnimating ? (
              <>
                <Pause className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Pause Bus Motion</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Resume Bus Motion</span>
              </>
            )}
          </button>
          <button
            type="button"
            onClick={() => setFollowBus((prev) => !prev)}
            className={`inline-flex items-center gap-1.5 px-3.5 py-2.5 text-xs font-semibold rounded-lg border transition-colors whitespace-nowrap ${
              followBus
                ? 'bg-emerald-700 text-white border-emerald-700'
                : 'bg-white text-slate-700 border-slate-200 hover:border-emerald-300'
            }`}
          >
            <Crosshair className="w-3.5 h-3.5" aria-hidden="true" />
            <span>{followBus ? 'Following Bus' : 'Follow Bus'}</span>
          </button>
          <button
            type="button"
            onClick={() => onSelectRouteForSeats(selectedRoute)}
            className="px-4 py-2.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
          >
            Book Seat on {selectedRoute.routeCode}
          </button>
        </div>
      </div>

      <div className="mt-6 grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Sidebar: Active Fleet List */}
        <div className="lg:col-span-4 space-y-3">
          {routes.map((route, idx) => {
            const prog = progressMap[route.id] ?? route.liveProgressPct;
            const pos = interpolateBusPosition(route.stops, prog);
            const speedKmh = computeLiveBusSpeedKmh(route.liveSpeedKmh, prog, idx);
            const model = busModelsById[route.busModelId] || BUS_MODELS[route.busModelId];
            const isSelected = route.id === selectedRoute.id;
            const occ = occupancyByTrip[route.tripId] || route.initialOccupiedSeats;
            const occStats = computeSeatOccupancyStats(model.seatLayoutTemplate, occ);

            return (
              <button
                key={route.id}
                type="button"
                onClick={() => setSelectedRouteId(route.id)}
                className={`w-full text-left p-4 rounded-xl border transition-colors ${
                  isSelected
                    ? 'bg-emerald-50/70 border-emerald-500'
                    : 'bg-white border-slate-200 hover:border-emerald-300'
                }`}
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-mono font-bold text-emerald-800">
                    {route.routeCode} · {model.shortName}
                  </span>
                  <span className="text-xs font-mono font-semibold text-emerald-700 tabular-nums">
                    {speedKmh} km/h
                  </span>
                </div>
                <p className="mt-1 text-sm font-semibold text-slate-900">
                  {route.origin} → {route.destination}
                </p>
                <div className="mt-2 flex items-center justify-between text-xs text-slate-600">
                  <span className="truncate max-w-[190px]">Next: {pos.nextStopName}</span>
                  <span className="font-mono text-emerald-800 tabular-nums">
                    {occStats.availableCount} open
                  </span>
                </div>
              </button>
            );
          })}
        </div>

        {/* Map Canvas + Active Telemetry Strip */}
        <div className="lg:col-span-8 space-y-4">
          <div className="border border-emerald-200 rounded-2xl overflow-hidden bg-emerald-50/30">
            <div
              ref={mapContainerRef}
              data-testid="live-bus-map"
              className="w-full h-[460px] sm:h-[520px] z-0"
            />
          </div>

          {/* Selected Coach Telemetry Strip */}
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-4 p-4 border border-slate-200 rounded-xl bg-white">
            <div>
              <p className="text-xs text-slate-500 flex items-center gap-1">
                <Gauge className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                <span>Live Bus Speed</span>
              </p>
              <p className="mt-1 text-sm font-mono font-bold text-emerald-800 tabular-nums">
                {activeSpeedKmh} km/h
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 flex items-center gap-1">
                <Navigation className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                <span>Next Stop</span>
              </p>
              <p className="mt-1 text-sm font-semibold text-slate-900 truncate">
                {activePos.nextStopName}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 flex items-center gap-1">
                <Clock className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                <span>Remaining ETA</span>
              </p>
              <p className="mt-1 text-sm font-mono font-semibold text-slate-900 tabular-nums">
                {formatDuration(activePos.etaMinutesRemaining)}
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 flex items-center gap-1">
                <Compass className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                <span>GPS &amp; Heading</span>
              </p>
              <p className="mt-1 text-xs font-mono font-semibold text-slate-900 tabular-nums">
                {activePos.lat.toFixed(3)}, {activePos.lng.toFixed(3)} · {Math.round(activePos.bearingDeg)}&deg;
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500 flex items-center gap-1">
                <Users className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                <span>Seat Occupancy</span>
              </p>
              <p className="mt-1 text-sm font-mono font-semibold text-emerald-800 tabular-nums">
                {stats.occupiedCount}/{stats.totalSeats} ({stats.occupancyRatePct}%)
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
