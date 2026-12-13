import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  Bell,
  Check,
  CheckCircle2,
  ChevronDown,
  ChevronUp,
  Code2,
  Copy,
  CreditCard,
  ExternalLink,
  Lock,
  MapPin,
  RefreshCw,
  ShieldCheck,
  Smartphone,
  Tag,
  Wallet,
  X,
} from 'lucide-react';
import { BUS_MODELS } from '../data/openSourceBusModels';
import type {
  BookingRecord,
  BusModel,
  BusRoute,
  ConcessionType,
  GitHubBusRepoRecord,
  PassengerGender,
  PassengerInput,
  PaymentDetailsInput,
  PaymentMethod,
  SeatNode,
} from '../types/bus';
import {
  buildOpenSourceFleetExport,
  calculateFareBreakdown,
  calculateSeatPrice,
  CANCELLATION_SLABS,
  evaluatePromoCode,
  formatDuration,
  formatINR,
  INDIAN_PROMO_CODES,
  isNonBookableNode,
  TRAVEL_INSURANCE_PER_SEAT_INR,
  validatePassengerInput,
  validatePaymentInput,
  validateSeatGenderCompliance,
} from '../utils/bookingLogic';
import { IndianBusSeatLayout } from './IndianBusSeatLayout';

interface SeatBookingModalProps {
  route: BusRoute;
  busModelsById: Record<string, BusModel>;
  occupiedSeats: string[];
  githubRepos: GitHubBusRepoRecord[];
  githubSyncSource: 'github-api' | 'cached' | 'fallback';
  onRefreshGitHubRepos: () => void;
  onClose: () => void;
  onConfirmBooking: (params: {
    route: BusRoute;
    seatNumbers: string[];
    boardingPoint: string;
    droppingPoint: string;
    passenger: PassengerInput;
    paymentMethod: PaymentMethod;
    totalPaid: number;
    reminderLeadMinutes: number;
    promoCode?: string;
    promoDiscount?: number;
    insuranceSelected?: boolean;
    insuranceFee?: number;
  }) => Promise<BookingRecord>;
  onTrackLiveBus: (route: BusRoute) => void;
  onSendTestNotification: (booking: BookingRecord) => void;
  defaultEmail?: string;
  defaultName?: string;
}

export const SeatBookingModal: React.FC<SeatBookingModalProps> = ({
  route,
  busModelsById,
  occupiedSeats,
  githubRepos,
  githubSyncSource,
  onRefreshGitHubRepos,
  onClose,
  onConfirmBooking,
  onTrackLiveBus,
  onSendTestNotification,
  defaultEmail = '',
  defaultName = '',
}) => {
  const busModel = busModelsById[route.busModelId] || BUS_MODELS[route.busModelId] || Object.values(busModelsById)[0];
  const decks = busModel.seatLayoutTemplate.decks;
  const isAC = busModel.acType !== 'Non-AC' && !busModel.category.toLowerCase().includes('non-ac');
  const isEV = busModel.gtfsSpec.fuelType === 'Zero-Emission Electric';
  const matchedGitHubRepo =
    githubRepos.find((r) => r.repo === busModel.githubRepo) || githubRepos[0];

  const [selectedSeats, setSelectedSeats] = useState<string[]>([]);
  const [boardingPoint, setBoardingPoint] = useState<string>(route.stops[0]?.name || route.origin);
  const [droppingPoint, setDroppingPoint] = useState<string>(
    route.stops[route.stops.length - 1]?.name || route.destination,
  );
  const [showOpenSourceJson, setShowOpenSourceJson] = useState(false);
  const [showCancellationSlabs, setShowCancellationSlabs] = useState(false);
  const [step, setStep] = useState<'seats' | 'checkout' | 'confirmed'>('seats');
  const [confirmedBooking, setConfirmedBooking] = useState<BookingRecord | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string>('');
  const [imgFailed, setImgFailed] = useState(false);
  const [copiedMTicket, setCopiedMTicket] = useState(false);

  const [passenger, setPassenger] = useState<PassengerInput>({
    fullName: defaultName,
    email: defaultEmail,
    phone: '',
    gender: 'male',
    age: '',
  });
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('upi');
  const [paymentDetails, setPaymentDetails] = useState<PaymentDetailsInput>({
    cardNumber: '',
    cardHolder: defaultName,
    expiry: '',
    cvc: '',
    upiId: '',
    walletProvider: 'PhonePe',
  });
  const [concessionType, setConcessionType] = useState<ConcessionType>('general');
  const [promoInput, setPromoInput] = useState<string>('');
  const [appliedPromoCode, setAppliedPromoCode] = useState<string>('');
  const [promoFeedback, setPromoFeedback] = useState<{ valid: boolean; message: string } | null>(null);
  const [travelInsurance, setTravelInsurance] = useState<boolean>(false);
  const [reminderLeadMinutes, setReminderLeadMinutes] = useState<number>(30);
  const [fieldErrors, setFieldErrors] = useState<Record<string, string>>({});

  const occupiedSet = useMemo(() => new Set(occupiedSeats), [occupiedSeats]);

  const seatPriceMap = useMemo(() => {
    const map: Record<string, number> = {};
    for (const deck of decks) {
      for (const row of deck.rows) {
        for (const seat of row.seats) {
          if (seat.number && !isNonBookableNode(seat.type)) {
            map[seat.id] = calculateSeatPrice(
              route.basePrice,
              seat.priceMultiplier ?? 1,
              seat.customPrice,
            );
          }
        }
      }
    }
    return map;
  }, [decks, route.basePrice]);

  const fare = useMemo(() => {
    const prices = selectedSeats.map((id) => seatPriceMap[id] ?? route.basePrice);
    return calculateFareBreakdown(prices, concessionType, isAC, {
      promoCode: appliedPromoCode,
      isEV,
      travelInsurance,
    });
  }, [selectedSeats, seatPriceMap, route.basePrice, concessionType, isAC, appliedPromoCode, isEV, travelInsurance]);

  const genderCompliance = useMemo(
    () =>
      validateSeatGenderCompliance(
        selectedSeats,
        passenger.gender,
        route.reservedFemaleSeats,
        route.reservedMaleSeats || [],
      ),
    [selectedSeats, passenger.gender, route.reservedFemaleSeats, route.reservedMaleSeats],
  );

  const handleConcessionChange = (next: ConcessionType) => {
    setConcessionType(next);
    if (next === 'women') {
      setPassenger((p) => ({ ...p, gender: 'female' }));
      setFieldErrors((errs) => {
        const nextErrs = { ...errs };
        delete nextErrs.gender;
        return nextErrs;
      });
    }
  };

  const handleApplyPromo = (codeOverride?: string) => {
    const raw = (codeOverride ?? promoInput).trim().toUpperCase();
    if (!raw) {
      setAppliedPromoCode('');
      setPromoFeedback(null);
      return;
    }
    if (selectedSeats.length === 0) {
      setPromoFeedback({
        valid: false,
        message: 'Select at least 1 seat or berth before applying a coupon.',
      });
      return;
    }
    const subtotalAfterConcession = Math.max(0, fare.subtotal - fare.discount);
    const result = evaluatePromoCode(raw, subtotalAfterConcession, isEV);
    setPromoInput(raw);
    if (result.valid && result.appliedCode) {
      setAppliedPromoCode(result.appliedCode);
      setPromoFeedback({
        valid: true,
        message: result.message || `${result.appliedCode} applied.`,
      });
    } else {
      setAppliedPromoCode('');
      setPromoFeedback({
        valid: false,
        message: result.message || 'Promo code could not be applied.',
      });
    }
  };

  const toggleSeat = (seat: SeatNode) => {
    if (!seat.number || isNonBookableNode(seat.type) || occupiedSet.has(seat.id)) return;
    setSelectedSeats((prev) => {
      if (prev.includes(seat.id)) {
        return prev.filter((id) => id !== seat.id);
      }
      if (prev.length >= 6) {
        return prev;
      }
      return [...prev, seat.id];
    });
  };

  const handleContinueToCheckout = () => {
    if (selectedSeats.length === 0) return;
    setFieldErrors({});
    setStep('checkout');
  };

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSubmitError('');

    const pErrors = validatePassengerInput(passenger);
    const payErrors = validatePaymentInput(paymentMethod, paymentDetails);
    const merged: Record<string, string> = { ...pErrors, ...payErrors };
    if (!genderCompliance.valid && genderCompliance.reason) {
      merged.gender = genderCompliance.reason;
    }
    setFieldErrors(merged);
    if (Object.keys(merged).length > 0) return;

    setSubmitting(true);
    try {
      const booking = await onConfirmBooking({
        route,
        seatNumbers: selectedSeats,
        boardingPoint,
        droppingPoint,
        passenger,
        paymentMethod,
        totalPaid: fare.total,
        reminderLeadMinutes,
        promoCode: fare.appliedPromoCode,
        promoDiscount: fare.promoDiscount > 0 ? fare.promoDiscount : undefined,
        insuranceSelected: travelInsurance,
        insuranceFee: fare.insuranceFee > 0 ? fare.insuranceFee : undefined,
      });
      setConfirmedBooking(booking);
      setStep('confirmed');
    } catch (err) {
      setSubmitError(err instanceof Error ? err.message : 'Unable to process booking. Please retry.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleCopyMTicket = async () => {
    if (!confirmedBooking) return;
    const summary = [
      `Verdant Coach mTicket · PNR ${confirmedBooking.bookingRef}`,
      `Route: ${confirmedBooking.origin} -> ${confirmedBooking.destination}`,
      `Boarding: ${confirmedBooking.boardingPoint || boardingPoint} (${confirmedBooking.departureTime})`,
      `Dropping: ${confirmedBooking.droppingPoint || droppingPoint} (${confirmedBooking.arrivalTime})`,
      `Passenger: ${confirmedBooking.passengerName}`,
      `Seats: ${confirmedBooking.seatNumbers.join(', ')}`,
      `Total Paid: ${formatINR(confirmedBooking.totalPaid, true)}`,
    ].join('\n');
    try {
      await navigator.clipboard.writeText(summary);
      setCopiedMTicket(true);
      window.setTimeout(() => setCopiedMTicket(false), 2500);
    } catch {
      setCopiedMTicket(false);
    }
  };

  const openSourceJson = useMemo(
    () => JSON.stringify(buildOpenSourceFleetExport(busModel, route), null, 2),
    [busModel, route],
  );

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/50 backdrop-blur-xs flex items-center justify-center p-2 sm:p-4 overflow-y-auto"
      role="dialog"
      aria-modal="true"
      aria-labelledby="seat-modal-title"
    >
      <div className="bg-white w-full max-w-6xl rounded-2xl border border-emerald-200 shadow-2xl overflow-hidden my-auto max-h-[94vh] flex flex-col">
        {/* Modal Header */}
        <div className="px-5 sm:px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4 bg-white shrink-0">
          <div>
            <p className="text-xs font-mono text-emerald-700 font-semibold">
              {route.routeCode} · {route.departureTime} → {route.arrivalTime} ({formatDuration(route.durationMinutes)})
            </p>
            <h2 id="seat-modal-title" className="text-lg sm:text-xl font-bold text-slate-900">
              {route.origin} to {route.destination} — {busModel.name}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close seat selection modal"
            className="p-2 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 transition-colors"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Body */}
        <div className="overflow-y-auto flex-1 p-5 sm:p-6">
          {step === 'confirmed' && confirmedBooking ? (
            <div className="max-w-2xl mx-auto py-4">
              <div className="border border-emerald-200 rounded-2xl p-6 sm:p-8 bg-emerald-50/40 text-center">
                <div className="w-12 h-12 mx-auto rounded-full bg-emerald-700 text-white flex items-center justify-center">
                  <CheckCircle2 className="w-6 h-6" />
                </div>
                <p className="mt-3 text-xs font-mono font-semibold text-emerald-800">
                  mTICKET CONFIRMED (NO PRINTOUT NEEDED) · PNR {confirmedBooking.bookingRef}
                </p>
                <h3 className="mt-1 text-2xl font-bold text-slate-900">
                  Your Indian coach seats are booked
                </h3>
                <p className="mt-1 text-sm text-slate-600">
                  Boarding: <span className="font-medium text-slate-900">{confirmedBooking.boardingPoint || boardingPoint}</span> →{' '}
                  Dropping: <span className="font-medium text-slate-900">{confirmedBooking.droppingPoint || droppingPoint}</span> · Reminder{' '}
                  <span className="font-semibold text-slate-900">
                    {confirmedBooking.reminderLeadMinutes} min prior
                  </span>
                  .
                </p>

                <div className="mt-6 bg-white border border-emerald-100 rounded-xl p-5 text-left grid grid-cols-2 sm:grid-cols-4 gap-4">
                  <div>
                    <p className="text-xs text-slate-500">Passenger</p>
                    <p className="mt-0.5 text-sm font-semibold text-slate-900 truncate">
                      {confirmedBooking.passengerName}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Seats / Berths</p>
                    <p className="mt-0.5 text-sm font-mono font-semibold text-emerald-800">
                      {confirmedBooking.seatNumbers.join(', ')}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Coach</p>
                    <p className="mt-0.5 text-sm font-semibold text-slate-900 truncate">
                      {confirmedBooking.busModelName}
                    </p>
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">Total Paid</p>
                    <p className="mt-0.5 text-sm font-mono font-bold text-slate-900 tabular-nums">
                      {formatINR(confirmedBooking.totalPaid, true)}
                    </p>
                  </div>
                </div>

                {(confirmedBooking.promoCode || confirmedBooking.insuranceSelected) && (
                  <div className="mt-3 flex flex-wrap items-center justify-center gap-2 text-xs">
                    {confirmedBooking.promoCode && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-emerald-200 text-emerald-800 font-medium">
                        <Tag className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>
                          Promo {confirmedBooking.promoCode} (−{formatINR(confirmedBooking.promoDiscount || 0)})
                        </span>
                      </span>
                    )}
                    {confirmedBooking.insuranceSelected && (
                      <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-md bg-white border border-emerald-200 text-emerald-800 font-medium">
                        <ShieldCheck className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>Trip Travel Insured ({formatINR(confirmedBooking.insuranceFee || 0)})</span>
                      </span>
                    )}
                  </div>
                )}

                <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
                  <button
                    type="button"
                    onClick={() => void handleCopyMTicket()}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-slate-800 bg-white border border-slate-300 hover:border-emerald-300 hover:bg-emerald-50/40 rounded-lg transition-colors whitespace-nowrap"
                  >
                    {copiedMTicket ? <Check className="w-4 h-4 text-emerald-700" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedMTicket ? 'mTicket Copied' : 'Copy mTicket Details'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => onSendTestNotification(confirmedBooking)}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-emerald-800 bg-white border border-emerald-300 hover:bg-emerald-50 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <Bell className="w-4 h-4" />
                    <span>Trigger Departure Reminder</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onTrackLiveBus(route);
                    }}
                    className="inline-flex items-center gap-2 px-4 py-2.5 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap"
                  >
                    <MapPin className="w-4 h-4" />
                    <span>Track Live Bus on Map</span>
                  </button>
                </div>
              </div>
            </div>
          ) : (
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
              {/* Column 1: Bus Image, Details, Amenities & GitHub Open-Source Model */}
              <div className="lg:col-span-3 space-y-4">
                <div className="rounded-xl overflow-hidden border border-slate-200 bg-slate-50 aspect-[4/3]">
                  {!imgFailed ? (
                    <img
                      src={busModel.imageUrl}
                      alt={busModel.name}
                      referrerPolicy="no-referrer"
                      onError={() => setImgFailed(true)}
                      className="w-full h-full object-cover"
                    />
                  ) : (
                    <div className="w-full h-full flex items-center justify-center bg-emerald-50 text-emerald-800 text-sm font-semibold">
                      {busModel.name}
                    </div>
                  )}
                </div>

                <div className="border border-slate-200 rounded-xl p-4 space-y-3">
                  <div>
                    <p className="text-xs font-medium text-emerald-700">{busModel.category}</p>
                    <h3 className="text-base font-bold text-slate-900">{busModel.name}</h3>
                    <p className="mt-1 text-xs text-slate-600 leading-relaxed">{busModel.tagline}</p>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 pt-3 border-t border-slate-100 text-xs">
                    <div>
                      <span className="text-slate-500 block">Fleet Reg (RTO)</span>
                      <span className="font-mono font-semibold text-slate-900">{busModel.gtfsSpec.licensePlate}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Emission</span>
                      <span className="font-medium text-emerald-800">{busModel.gtfsSpec.euroEmissionStandard}</span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Coach Length</span>
                      <span className="font-mono font-medium text-slate-900 tabular-nums">
                        {busModel.gtfsSpec.lengthMeters}m · {busModel.gtfsSpec.seatedCapacity} seats
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block">Layout</span>
                      <span className="font-medium text-slate-900">
                        {busModel.seatLayoutTemplate.drivingSide} · {decks.length} Deck{decks.length > 1 ? 's' : ''}
                      </span>
                    </div>
                  </div>

                  <div className="pt-3 border-t border-slate-100">
                    <p className="text-xs font-medium text-slate-500">Bus Amenities</p>
                    <p className="mt-1 text-xs font-medium text-slate-800 leading-relaxed">
                      {busModel.amenities.join(' · ')}
                    </p>
                  </div>

                  {/* Integrated Open-Source GitHub Repo Box */}
                  {matchedGitHubRepo && (
                    <div className="pt-3 border-t border-slate-100 space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-emerald-800">
                          GitHub Bus Model ({githubSyncSource === 'github-api' ? 'Live API' : 'Synced'})
                        </span>
                        <button
                          type="button"
                          onClick={onRefreshGitHubRepos}
                          aria-label="Sync GitHub bus repositories"
                          className="inline-flex items-center gap-1 text-[11px] font-medium text-emerald-700 hover:text-emerald-900"
                        >
                          <RefreshCw className="w-3 h-3" aria-hidden="true" />
                          <span>Sync</span>
                        </button>
                      </div>
                      <a
                        href={matchedGitHubRepo.url}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 text-xs font-mono font-semibold text-slate-900 hover:text-emerald-700 break-all"
                      >
                        <span>{matchedGitHubRepo.repo}</span>
                        <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                      </a>
                      <p className="text-[11px] text-slate-500 tabular-nums">
                        {matchedGitHubRepo.language} · ★ {matchedGitHubRepo.stars} · {matchedGitHubRepo.license}
                      </p>
                    </div>
                  )}

                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => setShowOpenSourceJson((v) => !v)}
                      className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-700 hover:text-emerald-900"
                    >
                      <Code2 className="w-3.5 h-3.5" />
                      <span>{showOpenSourceJson ? 'Hide Open-Source JSON' : 'Inspect GTFS & Seat JSON'}</span>
                    </button>
                    {showOpenSourceJson && (
                      <pre className="mt-2 p-3 rounded-lg bg-slate-900 text-emerald-200 text-[11px] font-mono overflow-x-auto max-h-48">
                        {openSourceJson}
                      </pre>
                    )}
                  </div>
                </div>
              </div>

              {/* Column 2: Interactive Indian Bus Style Seat & Sleeper Layout */}
              <div className="lg:col-span-5">
                <IndianBusSeatLayout
                  busModel={busModel}
                  route={route}
                  occupiedSeats={occupiedSeats}
                  selectedSeats={selectedSeats}
                  seatPriceMap={seatPriceMap}
                  concessionType={concessionType}
                  onConcessionChange={handleConcessionChange}
                  disabled={step === 'checkout'}
                  onToggleSeat={toggleSeat}
                />
              </div>

              {/* Column 3: Boarding/Dropping + INR Fare Summary + Secure Checkout */}
              <div className="lg:col-span-4 border border-emerald-200 rounded-xl p-5 bg-white">
                {step === 'seats' ? (
                  <div>
                    <h3 className="text-base font-bold text-slate-900">Boarding &amp; Fare Summary</h3>
                    <p className="mt-1 text-xs text-slate-500">
                      Pick up to 6 seats or sleeper berths from the coach map.
                    </p>

                    {/* Indian Boarding & Dropping Points */}
                    <div className="mt-4 space-y-3">
                      <div>
                        <label htmlFor="boarding-select" className="block text-xs font-medium text-slate-700 mb-1">
                          Boarding Point
                        </label>
                        <select
                          id="boarding-select"
                          value={boardingPoint}
                          onChange={(e) => setBoardingPoint(e.target.value)}
                          className="w-full h-10 px-3 text-xs font-medium text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        >
                          {route.stops.slice(0, Math.max(1, route.stops.length - 1)).map((s) => (
                            <option key={s.id} value={s.name}>
                              {s.name} ({s.landmark || s.code})
                            </option>
                          ))}
                        </select>
                      </div>

                      <div>
                        <label htmlFor="dropping-select" className="block text-xs font-medium text-slate-700 mb-1">
                          Dropping Point
                        </label>
                        <select
                          id="dropping-select"
                          value={droppingPoint}
                          onChange={(e) => setDroppingPoint(e.target.value)}
                          className="w-full h-10 px-3 text-xs font-medium text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        >
                          {route.stops.slice(1).map((s) => (
                            <option key={s.id} value={s.name}>
                              {s.name} ({s.landmark || s.code})
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    {/* Promo Coupons & Offers (redBus / AbhiBus / Zingbus pattern) */}
                    <div className="mt-4 pt-4 border-t border-slate-100 space-y-2.5">
                      <label htmlFor="promo-code-input" className="block text-xs font-semibold text-slate-800">
                        Apply Indian Bus Promo Coupon
                      </label>
                      <div className="flex gap-2">
                        <input
                          id="promo-code-input"
                          type="text"
                          value={promoInput}
                          onChange={(e) => setPromoInput(e.target.value.toUpperCase())}
                          placeholder="FIRST100, MONSOON15, ZING50"
                          className="flex-1 min-w-0 h-9 px-3 text-xs font-mono uppercase bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        />
                        <button
                          type="button"
                          onClick={() => handleApplyPromo()}
                          className="h-9 px-3.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors whitespace-nowrap shrink-0"
                        >
                          Apply
                        </button>
                      </div>
                      <div className="flex flex-wrap gap-1.5">
                        {INDIAN_PROMO_CODES.map((spec) => {
                          const isApplied = appliedPromoCode === spec.code && fare.promoDiscount > 0;
                          const disabledEv = Boolean(spec.evOnly && !isEV);
                          return (
                            <button
                              key={spec.code}
                              type="button"
                              disabled={disabledEv}
                              onClick={() => handleApplyPromo(spec.code)}
                              title={spec.description}
                              className={`px-2 py-1 rounded-md border text-[11px] font-mono font-semibold transition-colors whitespace-nowrap ${
                                isApplied
                                  ? 'bg-emerald-700 text-white border-emerald-700'
                                  : disabledEv
                                    ? 'bg-slate-50 text-slate-400 border-slate-200 cursor-not-allowed'
                                    : 'bg-white text-emerald-800 border-emerald-200 hover:border-emerald-400'
                              }`}
                            >
                              {spec.code} ({spec.label})
                            </button>
                          );
                        })}
                      </div>
                      {promoFeedback && (
                        <p
                          className={`text-xs font-medium ${
                            promoFeedback.valid ? 'text-emerald-700' : 'text-red-600'
                          }`}
                        >
                          {promoFeedback.message}
                        </p>
                      )}
                    </div>

                    {/* Optional Trip Travel Insurance */}
                    <div className="mt-4 pt-4 border-t border-slate-100">
                      <label className="flex items-start gap-2.5 cursor-pointer p-3 rounded-lg border border-emerald-100 bg-emerald-50/30 hover:border-emerald-300 transition-colors">
                        <input
                          type="checkbox"
                          checked={travelInsurance}
                          onChange={(e) => setTravelInsurance(e.target.checked)}
                          className="mt-0.5 h-4 w-4 rounded border-slate-300 text-emerald-700 focus:ring-emerald-600"
                        />
                        <span className="flex-1 text-xs">
                          <span className="font-semibold text-slate-900 block">
                            Add Trip Travel Insurance ({formatINR(TRAVEL_INSURANCE_PER_SEAT_INR)}/seat)
                          </span>
                          <span className="text-slate-600">
                            Covers accident, baggage loss &amp; trip delay up to ₹2,00,000.
                          </span>
                        </span>
                      </label>
                    </div>

                    <div className="mt-4 pt-4 border-t border-slate-100 space-y-2.5 text-sm">
                      <div className="flex justify-between">
                        <span className="text-slate-600">Selected Seats</span>
                        <span className="font-mono font-semibold text-emerald-800">
                          {selectedSeats.length > 0 ? selectedSeats.join(', ') : 'None selected'}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">Base Fare</span>
                        <span className="font-mono text-slate-900 tabular-nums">
                          {formatINR(fare.subtotal, true)}
                        </span>
                      </div>
                      {fare.discount > 0 && (
                        <div className="flex justify-between text-emerald-700">
                          <span>Concession Savings</span>
                          <span className="font-mono tabular-nums">
                            −{formatINR(fare.discount, true)}
                          </span>
                        </div>
                      )}
                      {fare.promoDiscount > 0 && (
                        <div className="flex justify-between text-emerald-700">
                          <span>Promo ({fare.appliedPromoCode})</span>
                          <span className="font-mono tabular-nums">
                            −{formatINR(fare.promoDiscount, true)}
                          </span>
                        </div>
                      )}
                      {fare.insuranceFee > 0 && (
                        <div className="flex justify-between text-slate-700">
                          <span>Travel Insurance ({selectedSeats.length}×₹{TRAVEL_INSURANCE_PER_SEAT_INR})</span>
                          <span className="font-mono tabular-nums">
                            +{formatINR(fare.insuranceFee, true)}
                          </span>
                        </div>
                      )}
                      <div className="flex justify-between">
                        <span className="text-slate-600">Convenience Fee</span>
                        <span className="font-mono text-slate-900 tabular-nums">
                          {formatINR(fare.serviceFee, true)}
                        </span>
                      </div>
                      <div className="flex justify-between">
                        <span className="text-slate-600">{isAC ? 'GST (5%)' : 'GST (0% Non-AC)'}</span>
                        <span className="font-mono text-slate-900 tabular-nums">
                          {formatINR(fare.taxes, true)}
                        </span>
                      </div>
                      <div className="flex justify-between pt-3 border-t border-slate-200 text-base font-bold text-slate-900">
                        <span>Total Payable</span>
                        <span className="font-mono tabular-nums">{formatINR(fare.total, true)}</span>
                      </div>
                    </div>

                    <div className="mt-4 pt-3 border-t border-slate-100">
                      <button
                        type="button"
                        onClick={() => setShowCancellationSlabs((v) => !v)}
                        className="w-full flex items-center justify-between text-xs font-semibold text-slate-700 hover:text-emerald-800"
                      >
                        <span>
                          Cancellation Policy {route.freeCancellation ? '(100% Free >24h)' : '(Tiered Refund)'}
                        </span>
                        {showCancellationSlabs ? (
                          <ChevronUp className="w-3.5 h-3.5" aria-hidden="true" />
                        ) : (
                          <ChevronDown className="w-3.5 h-3.5" aria-hidden="true" />
                        )}
                      </button>
                      {showCancellationSlabs && (
                        <ul className="mt-2 space-y-1 text-[11px] text-slate-600 bg-slate-50 rounded-lg p-2.5 border border-slate-200">
                          {CANCELLATION_SLABS.map((slab) => (
                            <li key={slab.window} className="flex justify-between gap-2">
                              <span>{slab.window}</span>
                              <span className="font-mono font-semibold text-slate-800 shrink-0">
                                {route.freeCancellation && slab.deductionPct === 10
                                  ? '100% refund'
                                  : `${slab.refundPct}% refund`}
                              </span>
                            </li>
                          ))}
                        </ul>
                      )}
                    </div>

                    <button
                      type="button"
                      disabled={selectedSeats.length === 0}
                      onClick={handleContinueToCheckout}
                      className="mt-5 w-full py-3 px-4 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:bg-slate-200 disabled:text-slate-500 rounded-lg transition-colors"
                    >
                      {selectedSeats.length === 0
                        ? 'Select a Seat or Berth'
                        : `Proceed with ${selectedSeats.length} Seat${selectedSeats.length > 1 ? 's' : ''}`}
                    </button>
                  </div>
                ) : (
                  <form onSubmit={handleCheckoutSubmit} noValidate className="space-y-4">
                    <div className="flex items-center justify-between">
                      <h3 className="text-base font-bold text-slate-900 flex items-center gap-1.5">
                        <Lock className="w-4 h-4 text-emerald-700" aria-hidden="true" />
                        <span>Secure Checkout</span>
                      </h3>
                      <button
                        type="button"
                        onClick={() => setStep('seats')}
                        className="text-xs font-semibold text-emerald-700 hover:underline"
                      >
                        Edit Seats ({selectedSeats.join(', ')})
                      </button>
                    </div>

                    <div>
                      <label htmlFor="passenger-name" className="block text-xs font-medium text-slate-700 mb-1">
                        Passenger Full Name
                      </label>
                      <input
                        id="passenger-name"
                        type="text"
                        value={passenger.fullName}
                        onChange={(e) => setPassenger((p) => ({ ...p, fullName: e.target.value }))}
                        placeholder="Ananya Sharma"
                        className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                      {fieldErrors.fullName && (
                        <p className="mt-1 text-xs text-red-600">{fieldErrors.fullName}</p>
                      )}
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="passenger-gender" className="block text-xs font-medium text-slate-700 mb-1">
                          Gender (Seat Compliance)
                        </label>
                        <select
                          id="passenger-gender"
                          value={passenger.gender || 'male'}
                          onChange={(e) => {
                            const nextGender = e.target.value as PassengerGender;
                            setPassenger((p) => ({ ...p, gender: nextGender }));
                            setFieldErrors((errs) => {
                              const nextErrs = { ...errs };
                              delete nextErrs.gender;
                              return nextErrs;
                            });
                          }}
                          className="w-full h-10 px-3 text-sm bg-white border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        >
                          <option value="female">Female</option>
                          <option value="male">Male</option>
                          <option value="other">Other</option>
                        </select>
                      </div>
                      <div>
                        <label htmlFor="passenger-age" className="block text-xs font-medium text-slate-700 mb-1">
                          Age (Optional)
                        </label>
                        <input
                          id="passenger-age"
                          type="number"
                          min={1}
                          max={110}
                          value={passenger.age || ''}
                          onChange={(e) => setPassenger((p) => ({ ...p, age: e.target.value }))}
                          placeholder="28"
                          className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        />
                      </div>
                    </div>

                    {(!genderCompliance.valid || fieldErrors.gender) && (
                      <div
                        role="alert"
                        className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700 flex items-start gap-2"
                      >
                        <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
                        <span>{fieldErrors.gender || genderCompliance.reason}</span>
                      </div>
                    )}

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label htmlFor="passenger-email" className="block text-xs font-medium text-slate-700 mb-1">
                          Email for e-Ticket
                        </label>
                        <input
                          id="passenger-email"
                          type="email"
                          value={passenger.email}
                          onChange={(e) => setPassenger((p) => ({ ...p, email: e.target.value }))}
                          placeholder="ananya@example.in"
                          className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        />
                        {fieldErrors.email && (
                          <p className="mt-1 text-xs text-red-600">{fieldErrors.email}</p>
                        )}
                      </div>
                      <div>
                        <label htmlFor="passenger-phone" className="block text-xs font-medium text-slate-700 mb-1">
                          Mobile Number (+91)
                        </label>
                        <input
                          id="passenger-phone"
                          type="tel"
                          value={passenger.phone}
                          onChange={(e) => setPassenger((p) => ({ ...p, phone: e.target.value }))}
                          placeholder="+91 98765 43210"
                          className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                        />
                        {fieldErrors.phone && (
                          <p className="mt-1 text-xs text-red-600">{fieldErrors.phone}</p>
                        )}
                      </div>
                    </div>

                    {/* Departure Reminder Selector */}
                    <div>
                      <label htmlFor="reminder-lead" className="block text-xs font-medium text-slate-700 mb-1">
                        Push Notification Reminder
                      </label>
                      <select
                        id="reminder-lead"
                        value={reminderLeadMinutes}
                        onChange={(e) => setReminderLeadMinutes(Number(e.target.value))}
                        className="w-full h-10 px-3 text-sm bg-emerald-50/40 border border-emerald-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      >
                        <option value={15}>15 minutes before departure</option>
                        <option value={30}>30 minutes before departure</option>
                        <option value={60}>1 hour before departure</option>
                      </select>
                    </div>

                    {/* Indian Payment Method Selector (UPI first) */}
                    <div className="pt-2 border-t border-slate-100">
                      <p className="text-xs font-medium text-slate-700 mb-2">Payment Method</p>
                      <div className="grid grid-cols-3 gap-1.5 p-1 bg-slate-100 rounded-lg">
                        {(
                          [
                            { id: 'upi', label: 'UPI', Icon: Smartphone },
                            { id: 'card', label: 'Card', Icon: CreditCard },
                            { id: 'wallet', label: 'Wallet', Icon: Wallet },
                          ] as const
                        ).map(({ id, label, Icon }) => (
                          <button
                            key={id}
                            type="button"
                            onClick={() => setPaymentMethod(id)}
                            className={`py-2 px-2 rounded-md text-xs font-semibold flex items-center justify-center gap-1.5 transition-colors ${
                              paymentMethod === id
                                ? 'bg-white text-emerald-800 shadow-xs'
                                : 'text-slate-600 hover:text-slate-900'
                            }`}
                          >
                            <Icon className="w-3.5 h-3.5" aria-hidden="true" />
                            <span>{label}</span>
                          </button>
                        ))}
                      </div>

                      {paymentMethod === 'upi' && (
                        <div className="mt-3">
                          <label htmlFor="upi-id" className="block text-xs text-slate-600 mb-1">
                            UPI ID (GPay, PhonePe, Paytm, BHIM)
                          </label>
                          <input
                            id="upi-id"
                            type="text"
                            value={paymentDetails.upiId}
                            onChange={(e) =>
                              setPaymentDetails((p) => ({ ...p, upiId: e.target.value }))
                            }
                            placeholder="ananya@okicici"
                            className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                          />
                          {fieldErrors.upiId && (
                            <p className="mt-1 text-xs text-red-600">{fieldErrors.upiId}</p>
                          )}
                        </div>
                      )}

                      {paymentMethod === 'card' && (
                        <div className="mt-3 space-y-2.5">
                          <div>
                            <label htmlFor="card-number" className="block text-xs text-slate-600 mb-1">
                              RuPay / Visa / Mastercard Number
                            </label>
                            <input
                              id="card-number"
                              type="text"
                              inputMode="numeric"
                              value={paymentDetails.cardNumber}
                              onChange={(e) =>
                                setPaymentDetails((p) => ({ ...p, cardNumber: e.target.value }))
                              }
                              placeholder="4242 4242 4242 4242"
                              className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                            />
                            {fieldErrors.cardNumber && (
                              <p className="mt-1 text-xs text-red-600">{fieldErrors.cardNumber}</p>
                            )}
                          </div>
                          <div>
                            <label htmlFor="card-holder" className="block text-xs text-slate-600 mb-1">
                              Cardholder Name
                            </label>
                            <input
                              id="card-holder"
                              type="text"
                              value={paymentDetails.cardHolder}
                              onChange={(e) =>
                                setPaymentDetails((p) => ({ ...p, cardHolder: e.target.value }))
                              }
                              placeholder="Ananya Sharma"
                              className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                            />
                            {fieldErrors.cardHolder && (
                              <p className="mt-1 text-xs text-red-600">{fieldErrors.cardHolder}</p>
                            )}
                          </div>
                          <div className="grid grid-cols-2 gap-2.5">
                            <div>
                              <label htmlFor="card-expiry" className="block text-xs text-slate-600 mb-1">
                                Expiry (MM/YY)
                              </label>
                              <input
                                id="card-expiry"
                                type="text"
                                value={paymentDetails.expiry}
                                onChange={(e) =>
                                  setPaymentDetails((p) => ({ ...p, expiry: e.target.value }))
                                }
                                placeholder="09/28"
                                className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                              />
                              {fieldErrors.expiry && (
                                <p className="mt-1 text-xs text-red-600">{fieldErrors.expiry}</p>
                              )}
                            </div>
                            <div>
                              <label htmlFor="card-cvc" className="block text-xs text-slate-600 mb-1">
                                CVV / CVC
                              </label>
                              <input
                                id="card-cvc"
                                type="password"
                                inputMode="numeric"
                                maxLength={4}
                                value={paymentDetails.cvc}
                                onChange={(e) =>
                                  setPaymentDetails((p) => ({ ...p, cvc: e.target.value }))
                                }
                                placeholder="412"
                                className="w-full h-10 px-3 text-sm font-mono border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                              />
                              {fieldErrors.cvc && (
                                <p className="mt-1 text-xs text-red-600">{fieldErrors.cvc}</p>
                              )}
                            </div>
                          </div>
                        </div>
                      )}

                      {paymentMethod === 'wallet' && (
                        <div className="mt-3">
                          <label htmlFor="wallet-provider" className="block text-xs text-slate-600 mb-1">
                            Indian Wallet / UPI App
                          </label>
                          <select
                            id="wallet-provider"
                            value={paymentDetails.walletProvider}
                            onChange={(e) =>
                              setPaymentDetails((p) => ({ ...p, walletProvider: e.target.value }))
                            }
                            className="w-full h-10 px-3 text-sm border border-slate-300 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                          >
                            <option value="PhonePe">PhonePe</option>
                            <option value="Google Pay (GPay)">Google Pay (GPay)</option>
                            <option value="Paytm">Paytm</option>
                            <option value="Amazon Pay">Amazon Pay</option>
                          </select>
                        </div>
                      )}
                    </div>

                    {submitError && (
                      <p className="p-2.5 rounded-lg bg-red-50 border border-red-200 text-xs text-red-700">
                        {submitError}
                      </p>
                    )}

                    <button
                      type="submit"
                      disabled={submitting}
                      className="w-full py-3 px-4 text-sm font-semibold text-white bg-emerald-700 hover:bg-emerald-800 disabled:opacity-60 rounded-lg transition-colors flex items-center justify-center gap-2"
                    >
                      <ShieldCheck className="w-4 h-4" aria-hidden="true" />
                      <span>
                        {submitting ? 'Confirming Payment...' : `Pay ${formatINR(fare.total, true)} & Book`}
                      </span>
                    </button>
                  </form>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
