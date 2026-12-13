import React, { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  Bus,
  ChevronDown,
  ChevronUp,
  Clock,
  Heart,
  MapPin,
  Search,
  ShieldCheck,
  Smartphone,
  Star,
} from 'lucide-react';
import { BUS_MODELS } from '../data/openSourceBusModels';
import type {
  BusModel,
  BusRoute,
  DepartureTimeSlot,
  RouteSortBy,
} from '../types/bus';
import {
  CANCELLATION_SLABS,
  computeSeatOccupancyStats,
  formatDuration,
  formatINR,
  getDepartureTimeSlot,
  parseDepartureMinutesSinceMidnight,
} from '../utils/bookingLogic';

interface RouteExplorerProps {
  routes: BusRoute[];
  busModelsById: Record<string, BusModel>;
  occupancyByTrip: Record<string, string[]>;
  favoriteRouteIds: Set<string>;
  onToggleFavorite: (route: BusRoute) => void;
  onSelectRouteForSeats: (route: BusRoute) => void;
  onTrackRouteOnMap: (route: BusRoute) => void;
}

type CardDrawerTab = 'boarding' | 'amenities' | 'cancellation';

export const RouteExplorer: React.FC<RouteExplorerProps> = ({
  routes,
  busModelsById,
  occupancyByTrip,
  favoriteRouteIds,
  onToggleFavorite,
  onSelectRouteForSeats,
  onTrackRouteOnMap,
}) => {
  const [originQuery, setOriginQuery] = useState<string>('All');
  const [destinationQuery, setDestinationQuery] = useState<string>('All');
  const [travelDate, setTravelDate] = useState<string>(() => {
    const today = new Date();
    return today.toISOString().slice(0, 10);
  });
  const [coachFilter, setCoachFilter] = useState<'all' | 'sleeper' | 'nonac' | 'ev' | 'favorites'>('all');
  const [timeSlot, setTimeSlot] = useState<DepartureTimeSlot>('all');
  const [sortBy, setSortBy] = useState<RouteSortBy>('recommended');
  const [onlyPrimo, setOnlyPrimo] = useState(false);
  const [onlyFreeCancel, setOnlyFreeCancel] = useState(false);
  const [onlyWashroom, setOnlyWashroom] = useState(false);
  const [textFilter, setTextFilter] = useState<string>('');
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});
  const [expandedCardTab, setExpandedCardTab] = useState<Record<string, CardDrawerTab | null>>({});

  const availableCities = useMemo(
    () => Array.from(new Set(routes.flatMap((r) => [r.origin, r.destination]))).sort(),
    [routes],
  );

  const filteredRoutes = useMemo(() => {
    const list = routes.filter((route) => {
      if (originQuery !== 'All' && route.origin !== originQuery) return false;
      if (destinationQuery !== 'All' && route.destination !== destinationQuery) return false;
      if (coachFilter === 'favorites' && !favoriteRouteIds.has(route.id)) return false;

      const model = busModelsById[route.busModelId] || BUS_MODELS[route.busModelId];
      if (coachFilter === 'ev' && model?.gtfsSpec.fuelType !== 'Zero-Emission Electric') {
        return false;
      }
      if (
        coachFilter === 'nonac' &&
        model?.acType !== 'Non-AC' &&
        !model?.category.toLowerCase().includes('non-ac')
      ) {
        return false;
      }
      if (
        coachFilter === 'sleeper' &&
        !model?.category.toLowerCase().includes('sleeper')
      ) {
        return false;
      }

      if (timeSlot !== 'all' && getDepartureTimeSlot(route.departureTime) !== timeSlot) {
        return false;
      }
      if (onlyPrimo && !route.primoAssured) return false;
      if (onlyFreeCancel && !route.freeCancellation) return false;
      if (onlyWashroom && !route.hasRestroom) return false;

      if (textFilter.trim()) {
        const q = textFilter.toLowerCase();
        const stopsText = route.stops.map((s) => `${s.name} ${s.landmark || ''}`).join(' ');
        const hay = `${route.origin} ${route.destination} ${route.routeCode} ${model?.name || ''} ${model?.operatorName || ''} ${model?.indianStyleTag || ''} ${model?.category || ''} ${stopsText}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    if (sortBy === 'recommended') return list;

    return [...list].sort((a, b) => {
      if (sortBy === 'cheapest') return a.basePrice - b.basePrice;
      if (sortBy === 'fastest') return a.durationMinutes - b.durationMinutes;
      if (sortBy === 'earliest') {
        return (
          parseDepartureMinutesSinceMidnight(a.departureTime) -
          parseDepartureMinutesSinceMidnight(b.departureTime)
        );
      }
      if (sortBy === 'rating') return (b.rating ?? 4.5) - (a.rating ?? 4.5);
      if (sortBy === 'seats') {
        const mA = busModelsById[a.busModelId] || BUS_MODELS[a.busModelId];
        const mB = busModelsById[b.busModelId] || BUS_MODELS[b.busModelId];
        const openA = mA
          ? computeSeatOccupancyStats(mA.seatLayoutTemplate, occupancyByTrip[a.tripId] || a.initialOccupiedSeats).availableCount
          : 0;
        const openB = mB
          ? computeSeatOccupancyStats(mB.seatLayoutTemplate, occupancyByTrip[b.tripId] || b.initialOccupiedSeats).availableCount
          : 0;
        return openB - openA;
      }
      return 0;
    });
  }, [
    routes,
    busModelsById,
    originQuery,
    destinationQuery,
    coachFilter,
    timeSlot,
    onlyPrimo,
    onlyFreeCancel,
    onlyWashroom,
    textFilter,
    favoriteRouteIds,
    sortBy,
    occupancyByTrip,
  ]);

  const handleSwapCities = () => {
    setOriginQuery(destinationQuery);
    setDestinationQuery(originQuery);
  };

  const toggleCardDrawer = (routeId: string, tab: CardDrawerTab) => {
    setExpandedCardTab((prev) => ({
      ...prev,
      [routeId]: prev[routeId] === tab ? null : tab,
    }));
  };

  const resetAllFilters = () => {
    setOriginQuery('All');
    setDestinationQuery('All');
    setCoachFilter('all');
    setTimeSlot('all');
    setOnlyPrimo(false);
    setOnlyFreeCancel(false);
    setOnlyWashroom(false);
    setSortBy('recommended');
    setTextFilter('');
  };

  const featuredRoute = routes[0];

  return (
    <div className="bg-white">
      {/* Hero & Search Section */}
      <section className="border-b border-emerald-100 bg-gradient-to-b from-emerald-50/50 via-white to-white">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 lg:py-14">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-7 flex flex-col justify-center">
              <p className="text-xs font-semibold text-emerald-700">
                Indian Intercity AC Sleeper &amp; Electric Fleet
              </p>
              <h1 className="mt-2 text-3xl sm:text-4xl lg:text-5xl font-bold tracking-tight text-slate-900 text-balance leading-[1.12]">
                Book verified Indian coach berths with live GPS tracking
              </h1>
              <p className="mt-4 text-base text-slate-600 max-w-2xl leading-relaxed">
                Explore Indian highway corridors, choose 2+1 AC Sleeper berths or 2+2 Pushback seats on RHD coach layouts powered by open-source GitHub bus models, apply promo coupons, and pay securely via UPI or card.
              </p>

              {/* Search Console */}
              <div className="mt-8 p-4 sm:p-5 bg-white border border-emerald-200 rounded-2xl shadow-sm">
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-3 items-end">
                  <div className="sm:col-span-4">
                    <label
                      htmlFor="origin-select"
                      className="block text-xs font-medium text-slate-600 mb-1.5"
                    >
                      From City
                    </label>
                    <select
                      id="origin-select"
                      value={originQuery}
                      onChange={(e) => setOriginQuery(e.target.value)}
                      className="w-full h-11 px-3 text-sm font-medium text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    >
                      <option value="All">All Indian Cities</option>
                      {availableCities.map((city) => (
                        <option key={city} value={city}>
                          {city}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-1 flex justify-center">
                    <button
                      type="button"
                      onClick={handleSwapCities}
                      aria-label="Swap origin and destination"
                      className="h-11 w-11 inline-flex items-center justify-center rounded-lg border border-emerald-200 bg-emerald-50/70 text-emerald-800 hover:bg-emerald-100 transition-colors"
                    >
                      <ArrowLeftRight className="w-4 h-4" />
                    </button>
                  </div>

                  <div className="sm:col-span-4">
                    <label
                      htmlFor="destination-select"
                      className="block text-xs font-medium text-slate-600 mb-1.5"
                    >
                      To City
                    </label>
                    <select
                      id="destination-select"
                      value={destinationQuery}
                      onChange={(e) => setDestinationQuery(e.target.value)}
                      className="w-full h-11 px-3 text-sm font-medium text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    >
                      <option value="All">All Destinations</option>
                      {availableCities.map((city) => (
                        <option key={city} value={city}>
                          {city}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="sm:col-span-3">
                    <label
                      htmlFor="travel-date"
                      className="block text-xs font-medium text-slate-600 mb-1.5"
                    >
                      Journey Date
                    </label>
                    <input
                      id="travel-date"
                      type="date"
                      value={travelDate}
                      onChange={(e) => setTravelDate(e.target.value)}
                      className="w-full h-11 px-3 text-sm font-medium text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                    />
                  </div>
                </div>
              </div>
            </div>

            {/* Hero Showcase Image + Quick Sleeper Map Launch */}
            <div className="lg:col-span-5">
              <div className="relative h-64 sm:h-80 lg:h-full min-h-[290px] rounded-2xl overflow-hidden border border-emerald-100 bg-emerald-50">
                {!failedImages['hero'] ? (
                  <img
                    src="/src/assets/images/bus_volvo_double_decker_1797171828710.jpg"
                    alt="Volvo 9600 Multi-Axle Indian AC Sleeper Coach"
                    referrerPolicy="no-referrer"
                    onError={() => setFailedImages((p) => ({ ...p, hero: true }))}
                    className="w-full h-full object-cover"
                  />
                ) : (
                  <div className="w-full h-full flex flex-col items-center justify-center bg-gradient-to-br from-emerald-50 to-white p-6 text-center">
                    <Bus className="w-12 h-12 text-emerald-700" />
                    <span className="mt-2 text-sm font-semibold text-emerald-900">
                      Volvo 9600 2+1 AC Sleeper
                    </span>
                  </div>
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/80 via-slate-950/20 to-transparent" />
                <div className="absolute bottom-4 left-4 right-4 text-white flex flex-col sm:flex-row sm:items-end justify-between gap-3">
                  <div>
                    <p className="text-xs font-medium text-emerald-200">
                      Bengaluru → Hyderabad · Open-Source 2+1 Sleeper
                    </p>
                    <p className="mt-0.5 text-base font-semibold">
                      Volvo 9600 Multi-Axle AC Sleeper
                    </p>
                  </div>
                  {featuredRoute && (
                    <button
                      type="button"
                      onClick={() => onSelectRouteForSeats(featuredRoute)}
                      className="px-3.5 py-2 text-xs font-semibold text-emerald-950 bg-white hover:bg-emerald-50 rounded-lg transition-colors whitespace-nowrap shrink-0 shadow-sm"
                    >
                      Open Seat Map
                    </button>
                  )}
                </div>
              </div>
            </div>
          </div>

          {/* 4-column corridor summary strip */}
          <div className="mt-8 grid grid-cols-2 lg:grid-cols-4 gap-4 pt-6 border-t border-emerald-100">
            <div>
              <p className="text-xs text-slate-500">Indian Highway Corridors</p>
              <p className="mt-1 text-xl font-bold text-slate-900 tabular-nums">{routes.length} Routes</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">mTicket &amp; Primo Assured</p>
              <p className="mt-1 text-xl font-bold text-slate-900">Paperless &amp; Verified</p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Saved Favorite Routes</p>
              <p className="mt-1 text-xl font-bold text-emerald-700 tabular-nums">
                {favoriteRouteIds.size} Saved
              </p>
            </div>
            <div>
              <p className="text-xs text-slate-500">Promo Offers Active</p>
              <p className="mt-1 text-xl font-bold text-slate-900 font-mono">FIRST100 · MONSOON15</p>
            </div>
          </div>
        </div>
      </section>

      {/* Filter Toolbar + Indian Aggregator Sorting & Time Windows */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10">
        <div className="space-y-4 pb-6 border-b border-slate-100">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
            {/* Interactive segmented coach filter tabs */}
            <div className="flex flex-wrap items-center gap-1.5 p-1 bg-slate-100 rounded-xl w-fit" role="tablist" aria-label="Filter bus routes">
              {(
                [
                  { id: 'all', label: 'All Buses' },
                  { id: 'sleeper', label: 'AC Sleeper' },
                  { id: 'nonac', label: 'Non-AC' },
                  { id: 'ev', label: 'Electric EV' },
                  { id: 'favorites', label: `Favorites (${favoriteRouteIds.size})` },
                ] as const
              ).map((tab) => (
                <button
                  key={tab.id}
                  type="button"
                  role="tab"
                  aria-selected={coachFilter === tab.id}
                  onClick={() => setCoachFilter(tab.id)}
                  className={`px-3.5 py-2 text-xs font-semibold rounded-lg transition-colors whitespace-nowrap shrink-0 ${
                    coachFilter === tab.id
                      ? 'bg-white text-emerald-800 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <div className="relative flex-1 sm:w-64">
                <Search className="w-4 h-4 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2" aria-hidden="true" />
                <input
                  type="text"
                  value={textFilter}
                  onChange={(e) => setTextFilter(e.target.value)}
                  placeholder="Search city, pickup stop, bus..."
                  aria-label="Search routes by city, stop, code, or bus type"
                  className="w-full h-10 pl-9 pr-3 text-sm text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>

              <div className="flex items-center gap-2">
                <label htmlFor="sort-routes-select" className="text-xs font-medium text-slate-500 whitespace-nowrap">
                  Sort by:
                </label>
                <select
                  id="sort-routes-select"
                  value={sortBy}
                  onChange={(e) => setSortBy(e.target.value as RouteSortBy)}
                  className="h-10 px-3 text-xs font-semibold text-slate-800 bg-white border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  <option value="recommended">Recommended</option>
                  <option value="cheapest">Cheapest Fare</option>
                  <option value="earliest">Earliest Departure</option>
                  <option value="fastest">Fastest Duration</option>
                  <option value="rating">Highest Rated</option>
                  <option value="seats">Most Open Seats</option>
                </select>
              </div>
            </div>
          </div>

          {/* Secondary Indian Platform Filter Row: Departure Time Slots + Comfort Toggles */}
          <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xs font-medium text-slate-500 flex items-center gap-1 mr-1">
                <Clock className="w-3.5 h-3.5 text-emerald-700" aria-hidden="true" />
                <span>Departure:</span>
              </span>
              {(
                [
                  { id: 'all', label: 'Any Time' },
                  { id: 'before6', label: 'Before 6 AM' },
                  { id: 'morning', label: '6 AM – 12 PM' },
                  { id: 'afternoon', label: '12 PM – 6 PM' },
                  { id: 'evening', label: 'After 6 PM' },
                ] as const
              ).map((slot) => (
                <button
                  key={slot.id}
                  type="button"
                  onClick={() => setTimeSlot(slot.id)}
                  className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                    timeSlot === slot.id
                      ? 'bg-emerald-700 text-white border-emerald-700'
                      : 'bg-white text-slate-600 border-slate-200 hover:border-emerald-300'
                  }`}
                >
                  {slot.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                aria-pressed={onlyPrimo}
                onClick={() => setOnlyPrimo((v) => !v)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                  onlyPrimo
                    ? 'bg-emerald-50 text-emerald-900 border-emerald-500 font-semibold'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-emerald-300'
                }`}
              >
                Primo / Assured
              </button>
              <button
                type="button"
                aria-pressed={onlyFreeCancel}
                onClick={() => setOnlyFreeCancel((v) => !v)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                  onlyFreeCancel
                    ? 'bg-emerald-50 text-emerald-900 border-emerald-500 font-semibold'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-emerald-300'
                }`}
              >
                Free Cancellation
              </button>
              <button
                type="button"
                aria-pressed={onlyWashroom}
                onClick={() => setOnlyWashroom((v) => !v)}
                className={`px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap ${
                  onlyWashroom
                    ? 'bg-emerald-50 text-emerald-900 border-emerald-500 font-semibold'
                    : 'bg-white text-slate-600 border-slate-200 hover:border-emerald-300'
                }`}
              >
                Onboard Washroom
              </button>
            </div>
          </div>
        </div>

        {/* Route Cards */}
        {filteredRoutes.length === 0 ? (
          <div className="my-12 p-10 text-center border border-emerald-100 rounded-2xl bg-emerald-50/30">
            <p className="text-base font-semibold text-slate-900">No buses match your current filter</p>
            <p className="mt-1 text-sm text-slate-600">
              Reset your city, departure timing, or amenity filters to explore all available Indian coaches.
            </p>
            <button
              type="button"
              onClick={resetAllFilters}
              className="mt-4 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors"
            >
              Reset All Filters
            </button>
          </div>
        ) : (
          <div className="mt-6 space-y-4">
            {filteredRoutes.map((route) => {
              const busModel = busModelsById[route.busModelId] || BUS_MODELS[route.busModelId];
              if (!busModel) return null;
              const occupied = occupancyByTrip[route.tripId] || route.initialOccupiedSeats;
              const stats = computeSeatOccupancyStats(busModel.seatLayoutTemplate, occupied);
              const isFav = favoriteRouteIds.has(route.id);
              const activeDrawerTab = expandedCardTab[route.id] || null;
              const rating = route.rating ?? 4.6;
              const reviews = route.reviewCount ?? 420;

              return (
                <article
                  key={route.id}
                  data-testid={`route-card-${route.id}`}
                  className="border border-slate-200 hover:border-emerald-300 rounded-2xl bg-white transition-colors overflow-hidden"
                >
                  <div className="grid grid-cols-1 lg:grid-cols-12">
                    {/* Bus Model Image */}
                    <div className="lg:col-span-3 relative h-48 lg:h-auto min-h-[180px] bg-slate-100">
                      {!failedImages[route.id] ? (
                        <img
                          src={busModel.imageUrl}
                          alt={`${busModel.name} serving ${route.origin} to ${route.destination}`}
                          referrerPolicy="no-referrer"
                          onError={() => setFailedImages((p) => ({ ...p, [route.id]: true }))}
                          className="w-full h-full object-cover"
                        />
                      ) : (
                        <div className="w-full h-full flex flex-col items-center justify-center bg-emerald-50 p-4 text-center">
                          <Bus className="w-8 h-8 text-emerald-700" />
                          <span className="mt-1 text-xs font-medium text-emerald-900">{busModel.shortName}</span>
                        </div>
                      )}
                    </div>

                    {/* Route Schedule, Rating, Trust Features & Amenities */}
                    <div className="lg:col-span-6 p-5 sm:p-6 flex flex-col justify-between">
                      <div>
                        <div className="flex items-center justify-between gap-3">
                          <div className="min-w-0 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500">
                            <span className="font-mono font-semibold text-emerald-800 shrink-0">{route.routeCode}</span>
                            <span aria-hidden="true">·</span>
                            <span className="font-semibold text-slate-800 truncate">{busModel.name}</span>
                            <span aria-hidden="true">·</span>
                            <span className="inline-flex items-center gap-1 font-semibold text-emerald-800 tabular-nums shrink-0">
                              <Star className="w-3.5 h-3.5 fill-emerald-600 text-emerald-600" aria-hidden="true" />
                              <span>{rating.toFixed(1)}</span>
                              <span className="font-normal text-slate-500">({reviews})</span>
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => onToggleFavorite(route)}
                            aria-label={isFav ? `Remove ${route.origin} to ${route.destination} from favorites` : `Save ${route.origin} to ${route.destination} to favorites`}
                            aria-pressed={isFav}
                            className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium border transition-colors whitespace-nowrap shrink-0 ${
                              isFav
                                ? 'bg-emerald-50 border-emerald-300 text-emerald-800'
                                : 'bg-white border-slate-200 text-slate-600 hover:border-emerald-300 hover:text-emerald-800'
                            }`}
                          >
                            <Heart className={`w-3.5 h-3.5 ${isFav ? 'fill-emerald-700 text-emerald-700' : ''}`} />
                            <span>{isFav ? 'Saved' : 'Save Route'}</span>
                          </button>
                        </div>

                        <div className="mt-4 flex items-center gap-4 sm:gap-6">
                          <div>
                            <p className="text-xl font-bold text-slate-900 tabular-nums">{route.departureTime}</p>
                            <p className="text-sm font-medium text-slate-700">{route.origin}</p>
                          </div>

                          <div className="flex-1 flex flex-col items-center min-w-[90px]">
                            <span className="text-xs font-mono text-slate-500 tabular-nums">
                              {formatDuration(route.durationMinutes)} · {route.stops.length} stops
                            </span>
                            <div className="w-full h-px bg-emerald-200 my-1.5 relative">
                              <span className="absolute right-0 -top-1 w-2 h-2 rounded-full bg-emerald-700" />
                            </div>
                            <span className="text-xs text-emerald-700 font-medium">
                              {route.distanceKm} km · {route.statusLabel}
                            </span>
                          </div>

                          <div className="text-right">
                            <p className="text-xl font-bold text-slate-900 tabular-nums">{route.arrivalTime}</p>
                            <p className="text-sm font-medium text-slate-700">{route.destination}</p>
                          </div>
                        </div>

                        {/* Service & Operator Highlights */}
                        <p className="mt-3 text-xs text-slate-600 leading-relaxed">
                          <span className="font-semibold text-emerald-800">{busModel.indianStyleTag}</span>
                          {route.primoAssured && ' · Primo On-Time'}
                          {route.mTicketAccepted !== false && ' · mTicket'}
                          {route.hasRestroom && ' · Onboard Washroom'}
                          {route.freeCancellation && ' · Free Cancellation'}
                        </p>
                      </div>

                      {/* Expandable RedBus/AbhiBus Style Card Tabs + Track Live Bus */}
                      <div className="mt-4 pt-3.5 border-t border-slate-100 flex flex-wrap items-center justify-between gap-3">
                        <div className="flex flex-wrap items-center gap-3 text-xs">
                          {(
                            [
                              { id: 'boarding', label: 'Boarding & Dropping' },
                              { id: 'amenities', label: 'Amenities' },
                              { id: 'cancellation', label: 'Cancellation Policy' },
                            ] as const
                          ).map((tab) => {
                            const isOpen = activeDrawerTab === tab.id;
                            return (
                              <button
                                key={tab.id}
                                type="button"
                                onClick={() => toggleCardDrawer(route.id, tab.id)}
                                className={`inline-flex items-center gap-1 font-medium transition-colors whitespace-nowrap ${
                                  isOpen
                                    ? 'text-emerald-800 font-semibold underline underline-offset-4'
                                    : 'text-slate-600 hover:text-emerald-800'
                                }`}
                              >
                                <span>{tab.label}</span>
                                {isOpen ? (
                                  <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                                ) : (
                                  <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                                )}
                              </button>
                            );
                          })}
                        </div>

                        <button
                          type="button"
                          onClick={() => onTrackRouteOnMap(route)}
                          className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-900 transition-colors whitespace-nowrap shrink-0"
                        >
                          <MapPin className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>Track Live Bus</span>
                        </button>
                      </div>
                    </div>

                    {/* Occupancy & Booking Action */}
                    <div className="lg:col-span-3 p-5 sm:p-6 bg-emerald-50/35 border-t lg:border-t-0 lg:border-l border-slate-100 flex flex-col justify-between">
                      <div>
                        <p className="text-xs text-slate-500">Starts at</p>
                        <p className="mt-0.5 text-2xl font-bold text-slate-900 tabular-nums">
                          {formatINR(route.basePrice)}
                        </p>
                        <p className="mt-1 text-[11px] font-medium text-emerald-800 flex items-center gap-1">
                          <Smartphone className="w-3 h-3" aria-hidden="true" />
                          <span>mTicket · Live GPS</span>
                        </p>

                        <div className="mt-3">
                          <div className="flex items-center justify-between text-xs">
                            <span className="font-medium text-emerald-800 tabular-nums">
                              {stats.availableCount} of {stats.totalSeats} seats open
                            </span>
                            <span className="text-slate-500 tabular-nums">{stats.occupancyRatePct}% full</span>
                          </div>
                          <div className="mt-1.5 w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
                            <div
                              className="h-full bg-emerald-600 rounded-full transition-all duration-300"
                              style={{ width: `${stats.occupancyRatePct}%` }}
                            />
                          </div>
                        </div>
                      </div>

                      <button
                        type="button"
                        onClick={() => onSelectRouteForSeats(route)}
                        className="mt-5 w-full py-2.5 px-4 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shrink-0"
                      >
                        Select Seats
                      </button>
                    </div>
                  </div>

                  {/* Expandable Indian Aggregator Details Strip */}
                  {activeDrawerTab && (
                    <div className="border-t border-emerald-100 bg-emerald-50/25 px-5 sm:px-6 py-4">
                      {activeDrawerTab === 'boarding' && (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
                          <div>
                            <p className="font-semibold text-emerald-900 mb-2">
                              Boarding &amp; Highway Stops ({route.origin} Side)
                            </p>
                            <ul className="space-y-1.5">
                              {route.stops.slice(0, Math.ceil(route.stops.length / 2)).map((stop) => (
                                <li key={stop.id} className="flex items-start justify-between gap-2 text-slate-700">
                                  <span>
                                    <strong className="text-slate-900">{stop.name}</strong>
                                    {stop.landmark ? ` — ${stop.landmark}` : ''}
                                  </span>
                                  <span className="font-mono text-emerald-800 shrink-0">
                                    +{formatDuration(stop.etaOffsetMinutes)}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>
                          <div>
                            <p className="font-semibold text-emerald-900 mb-2">
                              Dropping Points ({route.destination} Side)
                            </p>
                            <ul className="space-y-1.5">
                              {route.stops.slice(Math.ceil(route.stops.length / 2)).map((stop) => (
                                <li key={stop.id} className="flex items-start justify-between gap-2 text-slate-700">
                                  <span>
                                    <strong className="text-slate-900">{stop.name}</strong>
                                    {stop.landmark ? ` — ${stop.landmark}` : ''}
                                  </span>
                                  <span className="font-mono text-emerald-800 shrink-0">
                                    +{formatDuration(stop.etaOffsetMinutes)}
                                  </span>
                                </li>
                              ))}
                            </ul>
                          </div>
                        </div>
                      )}

                      {activeDrawerTab === 'amenities' && (
                        <div className="grid grid-cols-1 md:grid-cols-3 gap-4 text-xs">
                          <div>
                            <p className="font-semibold text-emerald-900 mb-1">Operator &amp; Coach</p>
                            <p className="text-slate-700">{busModel.operatorName}</p>
                            <p className="text-slate-500 mt-0.5">
                              RTO: <span className="font-mono text-slate-800">{busModel.gtfsSpec.licensePlate}</span>
                            </p>
                          </div>
                          <div>
                            <p className="font-semibold text-emerald-900 mb-1">Onboard Amenities</p>
                            <p className="text-slate-700 leading-relaxed">
                              {busModel.amenities.join(' · ')}
                              {route.hasRestroom && !busModel.amenities.some((a) => a.toLowerCase().includes('washroom'))
                                ? ' · Onboard Washroom'
                                : ''}
                            </p>
                          </div>
                          <div>
                            <p className="font-semibold text-emerald-900 mb-1">Ergonomics &amp; Open-Source Model</p>
                            <p className="text-slate-700">
                              {busModel.seatPitchInches}&quot; pitch · {busModel.seatReclineDegrees}&deg; recline ·{' '}
                              <span className="font-mono text-emerald-800">{busModel.githubRepo}</span>
                            </p>
                          </div>
                        </div>
                      )}

                      {activeDrawerTab === 'cancellation' && (
                        <div className="text-xs space-y-2">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <p className="font-semibold text-emerald-900 flex items-center gap-1.5">
                              <ShieldCheck className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                              <span>
                                {route.freeCancellation
                                  ? '100% Free Cancellation eligible (24+ hrs before departure)'
                                  : 'Standard Indian Intercity Refund Slabs'}
                              </span>
                            </p>
                            <span className="text-slate-500">
                              Instant refund to UPI / original source
                            </span>
                          </div>
                          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 pt-1">
                            {CANCELLATION_SLABS.map((slab, idx) => (
                              <div key={slab.window} className="p-2.5 rounded-lg bg-white border border-emerald-100">
                                <p className="text-slate-600">{slab.window}</p>
                                <p className="mt-1 font-mono font-bold text-emerald-800">
                                  {idx === 0 && route.freeCancellation ? '100% Refund' : `${slab.refundPct}% Refund`}
                                </p>
                              </div>
                            ))}
                          </div>
                        </div>
                      )}
                    </div>
                  )}
                </article>
              );
            })}
          </div>
        )}
      </section>
    </div>
  );
};

