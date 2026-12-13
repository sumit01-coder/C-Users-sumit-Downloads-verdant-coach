import React, { useMemo, useState } from 'react';
import { Accessibility, UserCheck } from 'lucide-react';
import type {
  BusModel,
  BusRoute,
  ConcessionType,
  SeatFilterMode,
  SeatNode,
} from '../types/bus';
import {
  computeSeatOccupancyStats,
  CONCESSION_LABELS,
  formatINR,
  isNonBookableNode,
  isSleeperSeatType,
  matchesSeatFilter,
} from '../utils/bookingLogic';

interface IndianBusSeatLayoutProps {
  busModel: BusModel;
  route: BusRoute;
  occupiedSeats: string[];
  selectedSeats: string[];
  seatPriceMap: Record<string, number>;
  concessionType?: ConcessionType;
  onConcessionChange?: (value: ConcessionType) => void;
  disabled?: boolean;
  onToggleSeat: (seat: SeatNode) => void;
}

const SteeringWheelIcon: React.FC<{ className?: string }> = ({ className = 'w-4 h-4' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    stroke="currentColor"
    strokeWidth="1.9"
    strokeLinecap="round"
    strokeLinejoin="round"
    className={className}
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="9" />
    <circle cx="12" cy="12" r="2.2" />
    <path d="M3.6 9.5h6.3M14.1 9.5h6.3M12 14.2V21" />
  </svg>
);

export const IndianBusSeatLayout: React.FC<IndianBusSeatLayoutProps> = ({
  busModel,
  route,
  occupiedSeats,
  selectedSeats,
  seatPriceMap,
  concessionType = 'general',
  onConcessionChange,
  disabled = false,
  onToggleSeat,
}) => {
  const decks = busModel.seatLayoutTemplate.decks;
  const [activeDeckIdx, setActiveDeckIdx] = useState(0);
  const [seatFilter, setSeatFilter] = useState<SeatFilterMode>('all');
  const [inspectedSeat, setInspectedSeat] = useState<SeatNode | null>(null);

  const occupiedSet = useMemo(() => new Set(occupiedSeats), [occupiedSeats]);
  const femaleSet = useMemo(() => new Set(route.reservedFemaleSeats || []), [route.reservedFemaleSeats]);
  const maleSet = useMemo(() => new Set(route.reservedMaleSeats || []), [route.reservedMaleSeats]);
  const selectedSet = useMemo(() => new Set(selectedSeats), [selectedSeats]);

  const occupancyStats = useMemo(
    () => computeSeatOccupancyStats(busModel.seatLayoutTemplate, occupiedSeats),
    [busModel.seatLayoutTemplate, occupiedSeats],
  );

  const deckOpenCounts = useMemo(
    () =>
      decks.map((deck) => {
        let open = 0;
        let total = 0;
        for (const row of deck.rows) {
          for (const seat of row.seats) {
            if (isNonBookableNode(seat.type) || !seat.number) continue;
            total += 1;
            if (!occupiedSet.has(seat.id)) open += 1;
          }
        }
        return { open, total };
      }),
    [decks, occupiedSet],
  );

  const hasSleeper = useMemo(
    () =>
      decks.some((d) =>
        d.rows.some((r) => r.seats.some((s) => isSleeperSeatType(s.type))),
      ),
    [decks],
  );

  const hasSeater = useMemo(
    () =>
      decks.some((d) =>
        d.rows.some((r) =>
          r.seats.some((s) => Boolean(s.number) && !isNonBookableNode(s.type) && !isSleeperSeatType(s.type)),
        ),
      ),
    [decks],
  );

  const hasMaleReserved = useMemo(
    () =>
      decks.some((d) =>
        d.rows.some((r) =>
          r.seats.some((s) => maleSet.has(s.id) || s.genderRestriction === 'male'),
        ),
      ),
    [decks, maleSet],
  );

  const filterOptions: { id: SeatFilterMode; label: string }[] = useMemo(() => {
    const opts: { id: SeatFilterMode; label: string }[] = [{ id: 'all', label: 'All' }];
    if (hasSleeper && hasSeater) {
      opts.push({ id: 'sleeper', label: 'Sleeper' });
      opts.push({ id: 'seater', label: 'Seater' });
    } else if (hasSleeper) {
      opts.push({ id: 'single', label: 'Single Berth' });
    } else {
      opts.push({ id: 'window', label: 'Window' });
    }
    opts.push({ id: 'ladies', label: 'For Female' });
    if (hasMaleReserved) {
      opts.push({ id: 'male', label: 'For Male' });
    }
    return opts;
  }, [hasSleeper, hasSeater, hasMaleReserved]);

  const activeDeck = decks[activeDeckIdx] || decks[0];

  const getSeatDescription = (seat: SeatNode): string => {
    const price = seatPriceMap[seat.id] ?? route.basePrice;
    const isFemale = femaleSet.has(seat.id) || seat.genderRestriction === 'female';
    const isMale = maleSet.has(seat.id) || seat.genderRestriction === 'male';
    const isOccupied = occupiedSet.has(seat.id);
    const kind =
      seat.type === 'sleeper_single'
        ? 'Single Sleeper Berth'
        : seat.type === 'sleeper_double' || seat.type === 'sleeper_berth'
        ? 'Double Sleeper Berth'
        : seat.type === 'wheelchair'
        ? 'Priority / Accessible Seat'
        : seat.type === 'window'
        ? 'Window Pushback Seat'
        : seat.type === 'middle'
        ? 'Rear Center Seat'
        : 'Aisle Pushback Seat';
    const statusText = isOccupied
      ? isFemale
        ? 'Female Booked'
        : 'Booked'
      : isFemale
      ? 'For Female'
      : isMale
      ? 'For Male'
      : 'Available';
    return `${seat.number} · ${kind} · ${activeDeck.deckName} · ${statusText} · ${formatINR(price)}`;
  };

  const acBadge = busModel.acType || (busModel.category.toLowerCase().includes('non-ac') ? 'Non-AC' : 'AC');

  return (
    <div className="border border-emerald-200 rounded-2xl p-4 sm:p-5 bg-emerald-50/35">
      {/* Header + Deck Switcher */}
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-emerald-100">
        <div>
          <h3 className="text-sm font-bold text-slate-900">
            Indian Coach Seat &amp; Berth Map ({acBadge})
          </h3>
          <p className="text-xs text-slate-600 tabular-nums">
            {occupancyStats.availableCount} available · {occupancyStats.occupiedCount} occupied
          </p>
        </div>

        {decks.length > 1 && (
          <div className="flex items-center gap-1 p-1 bg-emerald-100/70 rounded-lg shrink-0">
            {decks.map((d, idx) => (
              <button
                key={d.deckName}
                type="button"
                onClick={() => setActiveDeckIdx(idx)}
                className={`px-2.5 py-1.5 text-xs font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                  activeDeckIdx === idx
                    ? 'bg-white text-emerald-800 shadow-xs'
                    : 'text-emerald-950/70 hover:text-emerald-900'
                }`}
              >
                {d.deckName} ({deckOpenCounts[idx]?.open ?? 0})
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Real-time occupancy progress bar */}
      <div className="mt-3">
        <div className="w-full h-1.5 bg-slate-200 rounded-full overflow-hidden">
          <div
            className="h-full bg-emerald-600 rounded-full transition-all duration-300"
            style={{ width: `${occupancyStats.occupancyRatePct}%` }}
          />
        </div>
      </div>

      {/* Interactive Seat Type Filter Bar */}
      <div className="mt-3 flex flex-wrap items-center justify-between gap-2">
        <div
          className="flex flex-wrap items-center gap-1 p-1 bg-white border border-slate-200 rounded-lg"
          role="group"
          aria-label="Filter seats by preference"
        >
          {filterOptions.map((opt) => (
            <button
              key={opt.id}
              type="button"
              onClick={() => setSeatFilter(opt.id)}
              aria-pressed={seatFilter === opt.id}
              className={`px-2.5 py-1 text-[11px] font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 ${
                seatFilter === opt.id
                  ? 'bg-emerald-700 text-white'
                  : 'text-slate-600 hover:text-slate-900 hover:bg-slate-50'
              }`}
            >
              {opt.label}
            </button>
          ))}
        </div>

        <span className="text-[11px] text-slate-500 font-medium">
          {activeDeck.deckSubtitle || busModel.indianStyleTag}
        </span>
      </div>

      {/* Legend matching Indian Bus booking semantics */}
      <div className="mt-3 flex flex-wrap items-center gap-x-3.5 gap-y-1.5 text-[11px] text-slate-600">
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 rounded border-2 border-emerald-600/60 bg-white inline-block" />
          Available
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 rounded bg-emerald-700 inline-block" />
          Selected
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 rounded bg-rose-50 border-2 border-rose-400 inline-block" />
          For Female
        </span>
        {hasMaleReserved && (
          <span className="inline-flex items-center gap-1.5">
            <span className="w-3.5 h-3.5 rounded bg-sky-50 border-2 border-sky-400 inline-block" />
            For Male
          </span>
        )}
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 rounded bg-slate-200 border-b-2 border-b-rose-400 border border-slate-300 inline-block" />
          Female Booked
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="w-3.5 h-3.5 rounded bg-slate-200 border border-slate-300 inline-block" />
          Booked
        </span>
      </div>

      {/* Indian RHD Bus Chassis Frame */}
      <div className="mt-3.5 bg-white border-2 border-emerald-200 rounded-2xl p-4 shadow-xs">
        {/* RHD Front Cab: Entry Door on Left, Driver Steering on Right */}
        <div className="flex items-center justify-between pb-3 mb-3.5 border-b border-dashed border-emerald-200 text-[11px] text-slate-600">
          <span className="font-mono font-medium text-slate-500">
            FRONT · ENTRY DOOR
          </span>
          <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 font-semibold text-emerald-900">
            <SteeringWheelIcon className="w-3.5 h-3.5 text-emerald-700" />
            <span>Driver (RHD)</span>
          </span>
        </div>

        {/* Deck Seat / Sleeper Berth Matrix */}
        <div className="space-y-2.5" data-testid="seat-grid">
          {activeDeck.rows.map((row) => (
            <div key={row.rowNumber} className="flex items-center justify-center gap-1.5 sm:gap-2">
              {row.seats.map((seat) => {
                if (seat.type === 'corridor') {
                  return (
                    <div
                      key={seat.id}
                      className="w-5 sm:w-7 shrink-0 flex items-center justify-center"
                      aria-hidden="true"
                    >
                      <span className="w-px h-6 bg-slate-200/80" />
                    </div>
                  );
                }

                if (seat.type === 'empty') {
                  return (
                    <div
                      key={seat.id}
                      className="w-11 sm:w-12 h-12 shrink-0"
                      aria-hidden="true"
                    />
                  );
                }

                if (seat.type === 'restroom' || seat.type === 'stairwell') {
                  return (
                    <div
                      key={seat.id}
                      className="flex-1 h-11 rounded-lg bg-slate-100 border border-slate-200 flex items-center justify-center text-[11px] font-medium text-slate-500"
                    >
                      {seat.label || 'Stairs'}
                    </div>
                  );
                }

                const isOccupied = occupiedSet.has(seat.id);
                const isSelected = selectedSet.has(seat.id);
                const isFemaleOnly = femaleSet.has(seat.id) || seat.genderRestriction === 'female';
                const isMaleOnly = maleSet.has(seat.id) || seat.genderRestriction === 'male';
                const isSleeper = isSleeperSeatType(seat.type);
                const seatPrice = seatPriceMap[seat.id] ?? route.basePrice;
                const matchesFilter = matchesSeatFilter(seat, seatFilter, isFemaleOnly, isMaleOnly);

                const statusLabel = isOccupied
                  ? isFemaleOnly
                    ? 'female booked'
                    : 'occupied'
                  : isSelected
                  ? 'selected'
                  : isFemaleOnly
                  ? 'for female available'
                  : isMaleOnly
                  ? 'for male available'
                  : 'available';

                const berthShapeLabel = isSleeper
                  ? seat.type === 'sleeper_single'
                    ? 'Single Sleeper'
                    : 'Sleeper Berth'
                  : 'Seat';

                return (
                  <button
                    key={seat.id}
                    type="button"
                    disabled={isOccupied || disabled}
                    onClick={() => onToggleSeat(seat)}
                    onMouseEnter={() => setInspectedSeat(seat)}
                    onFocus={() => setInspectedSeat(seat)}
                    aria-label={`${berthShapeLabel} ${seat.number}, ${formatINR(seatPrice)}, ${statusLabel}`}
                    aria-pressed={isSelected}
                    className={`relative rounded-xl border-2 font-mono flex flex-col items-center justify-between transition-all focus:outline-none focus-visible:ring-2 focus-visible:ring-emerald-600 ${
                      isSleeper
                        ? 'w-[54px] sm:w-[60px] h-[74px] py-1.5 px-1'
                        : 'w-11 sm:w-12 h-12 py-1 px-1'
                    } ${
                      !matchesFilter ? 'opacity-30' : 'opacity-100'
                    } ${
                      isOccupied
                        ? isFemaleOnly
                          ? 'bg-slate-200/90 border-slate-300 border-b-rose-400 text-slate-400 cursor-not-allowed'
                          : 'bg-slate-200/90 border-slate-300 text-slate-400 cursor-not-allowed'
                        : isSelected
                        ? 'bg-emerald-700 border-emerald-800 text-white shadow-sm'
                        : isFemaleOnly
                        ? 'bg-rose-50/70 border-rose-400 text-rose-950 hover:bg-rose-100/70'
                        : isMaleOnly
                        ? 'bg-sky-50/70 border-sky-400 text-sky-950 hover:bg-sky-100/70'
                        : 'bg-white border-emerald-600/45 text-slate-900 hover:border-emerald-700 hover:bg-emerald-50/60'
                    }`}
                  >
                    {/* Pillow headboard for Indian sleeper berths / headrest for pushback seats */}
                    <span
                      aria-hidden="true"
                      className={`rounded-sm ${
                        isSleeper ? 'w-8 h-2' : 'w-6 h-1'
                      } ${
                        isOccupied
                          ? isFemaleOnly
                            ? 'bg-rose-300'
                            : 'bg-slate-300'
                          : isSelected
                          ? 'bg-emerald-300'
                          : isFemaleOnly
                          ? 'bg-rose-400'
                          : isMaleOnly
                          ? 'bg-sky-400'
                          : 'bg-emerald-200'
                      }`}
                    />

                    <span className="text-xs font-bold leading-none flex items-center gap-0.5">
                      {seat.number}
                      {seat.type === 'wheelchair' && (
                        <Accessibility className="w-3 h-3 shrink-0" aria-hidden="true" />
                      )}
                      {isFemaleOnly && !isSelected && !isOccupied && (
                        <UserCheck className="w-3 h-3 text-rose-600 shrink-0" aria-hidden="true" />
                      )}
                    </span>

                    <span
                      className={`text-[10px] font-medium leading-none tabular-nums ${
                        isOccupied
                          ? 'text-slate-400'
                          : isSelected
                          ? 'text-emerald-100'
                          : 'text-slate-500'
                      }`}
                    >
                      {isOccupied ? 'Sold' : formatINR(seatPrice)}
                    </span>
                  </button>
                );
              })}
            </div>
          ))}
        </div>

        {/* Rear engine bay / tail bar */}
        <div className="mt-4 pt-2.5 border-t border-dashed border-slate-200 flex items-center justify-between text-[11px] text-slate-400 font-mono">
          <span>REAR AXLE</span>
          <span>{busModel.seatLayoutTemplate.busCode}</span>
        </div>
      </div>

      {/* Live Inspected Seat / Berth Readout */}
      <p className="mt-2.5 text-[11px] text-slate-600 min-h-[16px] tabular-nums">
        {inspectedSeat
          ? getSeatDescription(inspectedSeat)
          : 'Tap or hover a seat/berth to inspect deck, gender status, and INR fare.'}
      </p>

      {/* Concession Type Selector (matching Indian coach booking workflow) */}
      {onConcessionChange && (
        <div className="mt-3 pt-3 border-t border-emerald-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <label htmlFor="concession-type-select" className="text-xs font-semibold text-slate-700">
            Concession Type
          </label>
          <select
            id="concession-type-select"
            value={concessionType}
            onChange={(e) => onConcessionChange(e.target.value as ConcessionType)}
            className="h-9 px-3 text-xs font-medium text-slate-900 bg-white border border-emerald-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
          >
            {(Object.keys(CONCESSION_LABELS) as ConcessionType[]).map((key) => (
              <option key={key} value={key}>
                {CONCESSION_LABELS[key].label}
              </option>
            ))}
          </select>
        </div>
      )}
    </div>
  );
};
