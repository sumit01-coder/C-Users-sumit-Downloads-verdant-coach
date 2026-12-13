import type {
  BusModel,
  BusRoute,
  BusSeatLayoutJson,
  ConcessionType,
  DeckLayout,
  DepartureTimeSlot,
  PassengerGender,
  PassengerInput,
  PaymentDetailsInput,
  PaymentMethod,
  RouteStop,
  SeatFilterMode,
  SeatNode,
  SeatRow,
} from '../types/bus';

export interface SeatOccupancyStats {
  totalSeats: number;
  occupiedCount: number;
  availableCount: number;
  occupancyRatePct: number;
}

export interface FareBreakdown {
  subtotal: number;
  discount: number;
  promoDiscount: number;
  appliedPromoCode?: string;
  insuranceFee: number;
  serviceFee: number;
  taxes: number;
  total: number;
}

export interface InterpolatedPosition {
  lat: number;
  lng: number;
  bearingDeg: number;
  nextStopName: string;
  etaMinutesRemaining: number;
  completedStopIndex: number;
}

function roundCurrency(value: number): number {
  return Math.round(value * 100) / 100;
}

export function formatINR(amount: number, includeDecimals = false): string {
  const formatted = new Intl.NumberFormat('en-IN', {
    minimumFractionDigits: includeDecimals ? 2 : 0,
    maximumFractionDigits: includeDecimals ? 2 : 0,
  }).format(includeDecimals ? amount : Math.round(amount));
  return `₹${formatted}`;
}

export function isSleeperSeatType(type: SeatNode['type']): boolean {
  return type === 'sleeper_single' || type === 'sleeper_double' || type === 'sleeper_berth';
}

export function isNonBookableNode(type: SeatNode['type']): boolean {
  return (
    type === 'corridor' ||
    type === 'stairwell' ||
    type === 'driver' ||
    type === 'restroom' ||
    type === 'empty'
  );
}

export function matchesSeatFilter(
  seat: SeatNode,
  filter: SeatFilterMode,
  isFemaleOnly: boolean,
  isMaleOnly = false,
): boolean {
  if (!seat.number || isNonBookableNode(seat.type)) return true;
  switch (filter) {
    case 'all':
      return true;
    case 'sleeper':
      return isSleeperSeatType(seat.type);
    case 'seater':
      return !isSleeperSeatType(seat.type);
    case 'window':
      return seat.type === 'window' || seat.type === 'sleeper_single';
    case 'single':
      return seat.type === 'sleeper_single' || seat.type === 'wheelchair';
    case 'ladies':
      return isFemaleOnly;
    case 'male':
      return isMaleOnly;
    default:
      return true;
  }
}

export function computeSeatOccupancyStats(
  layout: BusSeatLayoutJson,
  occupiedSeats: string[],
): SeatOccupancyStats {
  const occupiedSet = new Set(occupiedSeats);
  let totalSeats = 0;
  let occupiedCount = 0;

  for (const deck of layout.decks) {
    for (const row of deck.rows) {
      for (const seat of row.seats) {
        if (isNonBookableNode(seat.type) || !seat.number) {
          continue;
        }
        totalSeats += 1;
        if (occupiedSet.has(seat.id)) {
          occupiedCount += 1;
        }
      }
    }
  }

  const availableCount = Math.max(0, totalSeats - occupiedCount);
  const occupancyRatePct = totalSeats > 0 ? Math.round((occupiedCount / totalSeats) * 100) : 0;
  return { totalSeats, occupiedCount, availableCount, occupancyRatePct };
}

export function calculateSeatPrice(
  basePrice: number,
  priceMultiplier = 1,
  customPrice?: number,
): number {
  if (typeof customPrice === 'number' && customPrice > 0) {
    return Math.round(customPrice);
  }
  return Math.round(basePrice * priceMultiplier);
}

export const CONCESSION_LABELS: Record<ConcessionType, { label: string; discountPct: number }> = {
  general: { label: 'General Public', discountPct: 0 },
  women: { label: 'Women / Ladies Concession (5% off)', discountPct: 5 },
  senior: { label: 'Senior Citizen (15% off)', discountPct: 15 },
  student: { label: 'Student Pass (10% off)', discountPct: 10 },
};

export const TRAVEL_INSURANCE_PER_SEAT_INR = 15;

export interface IndianPromoCodeSpec {
  code: string;
  label: string;
  description: string;
  minSubtotal: number;
  type: 'flat' | 'pct';
  value: number;
  maxCap?: number;
  evOnly?: boolean;
}

export const INDIAN_PROMO_CODES: IndianPromoCodeSpec[] = [
  {
    code: 'FIRST100',
    label: '₹100 OFF',
    description: 'Flat ₹100 off on bookings ₹400+',
    minSubtotal: 400,
    type: 'flat',
    value: 100,
  },
  {
    code: 'MONSOON15',
    label: '15% OFF',
    description: '15% off up to ₹200 across Indian routes',
    minSubtotal: 500,
    type: 'pct',
    value: 15,
    maxCap: 200,
  },
  {
    code: 'GREENEV',
    label: '₹120 EV',
    description: '₹120 off on Zero-Emission Electric coaches',
    minSubtotal: 300,
    type: 'flat',
    value: 120,
    evOnly: true,
  },
  {
    code: 'ZING50',
    label: '₹50 OFF',
    description: 'Instant ₹50 off on any AC or Non-AC seat',
    minSubtotal: 250,
    type: 'flat',
    value: 50,
  },
];

export function evaluatePromoCode(
  code: string,
  subtotalAfterConcession: number,
  isEV = false,
): { valid: boolean; discount: number; appliedCode?: string; message?: string } {
  const clean = (code || '').trim().toUpperCase();
  if (!clean) {
    return { valid: false, discount: 0 };
  }
  const spec = INDIAN_PROMO_CODES.find((c) => c.code === clean);
  if (!spec) {
    return { valid: false, discount: 0, message: 'Invalid promo code. Try FIRST100, MONSOON15, or ZING50.' };
  }
  if (spec.evOnly && !isEV) {
    return { valid: false, discount: 0, message: `${spec.code} is valid on Electric EV coaches only.` };
  }
  if (subtotalAfterConcession < spec.minSubtotal) {
    return {
      valid: false,
      discount: 0,
      message: `${spec.code} requires a minimum fare of ${formatINR(spec.minSubtotal)}.`,
    };
  }
  const rawDiscount =
    spec.type === 'flat'
      ? spec.value
      : Math.round((subtotalAfterConcession * spec.value) / 100);
  const capped = spec.maxCap ? Math.min(rawDiscount, spec.maxCap) : rawDiscount;
  const discount = Math.min(subtotalAfterConcession, Math.max(0, capped));
  return {
    valid: true,
    discount,
    appliedCode: spec.code,
    message: `${spec.code} applied — you saved ${formatINR(discount)}!`,
  };
}

/**
 * Indian coach fare calculation in INR:
 * - Optional Concession discount
 * - Optional Indian Promo Coupon (FIRST100, MONSOON15, GREENEV, ZING50)
 * - Optional Trip Travel Insurance (₹15/seat)
 * - Convenience Fee: 3% capped between ₹25 and ₹60
 * - GST: 5% on AC coaches, 0% on Non-AC stage carriages
 */
export function calculateFareBreakdown(
  selectedSeatPrices: number[],
  concession: ConcessionType = 'general',
  isAC = true,
  options?: {
    promoCode?: string;
    isEV?: boolean;
    travelInsurance?: boolean;
  },
): FareBreakdown {
  const rawSubtotal = roundCurrency(selectedSeatPrices.reduce((sum, p) => sum + p, 0));
  if (rawSubtotal <= 0) {
    return {
      subtotal: 0,
      discount: 0,
      promoDiscount: 0,
      insuranceFee: 0,
      serviceFee: 0,
      taxes: 0,
      total: 0,
    };
  }
  const discountPct = CONCESSION_LABELS[concession]?.discountPct ?? 0;
  const discount = roundCurrency((rawSubtotal * discountPct) / 100);
  const afterConcession = Math.max(0, roundCurrency(rawSubtotal - discount));

  const promoResult = options?.promoCode
    ? evaluatePromoCode(options.promoCode, afterConcession, options?.isEV)
    : { valid: false, discount: 0, appliedCode: undefined };
  const promoDiscount = promoResult.valid ? promoResult.discount : 0;

  const discountedSubtotal = Math.max(0, roundCurrency(afterConcession - promoDiscount));
  const insuranceFee = options?.travelInsurance
    ? roundCurrency(selectedSeatPrices.length * TRAVEL_INSURANCE_PER_SEAT_INR)
    : 0;
  const serviceFee = roundCurrency(Math.min(60, Math.max(25, Math.round(discountedSubtotal * 0.03))));
  const taxes = isAC ? roundCurrency(discountedSubtotal * 0.05) : 0;
  const total = roundCurrency(discountedSubtotal + insuranceFee + serviceFee + taxes);
  return {
    subtotal: rawSubtotal,
    discount,
    promoDiscount,
    appliedPromoCode: promoResult.appliedCode,
    insuranceFee,
    serviceFee,
    taxes,
    total,
  };
}

export function validatePassengerInput(input: PassengerInput): Record<string, string> {
  const errors: Record<string, string> = {};
  if (!input.fullName || input.fullName.trim().length < 2) {
    errors.fullName = 'Enter passenger full name (at least 2 characters).';
  }
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!input.email || !emailRegex.test(input.email.trim())) {
    errors.email = 'Enter a valid email address for your e-ticket.';
  }
  const digits = (input.phone || '').replace(/\D/g, '');
  if (digits.length < 10 || digits.length > 15) {
    errors.phone = 'Enter a valid 10-digit Indian mobile number (e.g. +91 98765 43210).';
  }
  return errors;
}

export function passesLuhnCheck(cardDigits: string): boolean {
  const clean = cardDigits.replace(/\D/g, '');
  if (clean.length < 13 || clean.length > 19) return false;
  let sum = 0;
  let shouldDouble = false;
  for (let i = clean.length - 1; i >= 0; i--) {
    let digit = Number(clean[i]);
    if (shouldDouble) {
      digit *= 2;
      if (digit > 9) digit -= 9;
    }
    sum += digit;
    shouldDouble = !shouldDouble;
  }
  return sum % 10 === 0;
}

export function validatePaymentInput(
  method: PaymentMethod,
  details: PaymentDetailsInput,
): Record<string, string> {
  const errors: Record<string, string> = {};
  if (method === 'card') {
    const cleanCard = (details.cardNumber || '').replace(/\D/g, '');
    if (!passesLuhnCheck(cleanCard)) {
      errors.cardNumber = 'Enter a valid RuPay / Visa / Mastercard number.';
    }
    if (!details.cardHolder || details.cardHolder.trim().length < 2) {
      errors.cardHolder = 'Enter the name printed on the card.';
    }
    const expMatch = /^(0[1-9]|1[0-2])\/(\d{2})$/.exec((details.expiry || '').trim());
    if (!expMatch) {
      errors.expiry = 'Use MM/YY format.';
    } else {
      const mm = Number(expMatch[1]);
      const yy = 2000 + Number(expMatch[2]);
      const now = new Date();
      if (yy < now.getFullYear() || (yy === now.getFullYear() && mm < now.getMonth() + 1)) {
        errors.expiry = 'Card expiry date is in the past.';
      }
    }
    if (!/^\d{3,4}$/.test((details.cvc || '').trim())) {
      errors.cvc = 'Enter a 3 or 4 digit security code.';
    }
  } else if (method === 'upi') {
    if (!/^[a-zA-Z0-9._-]{2,}@[a-zA-Z0-9]{2,}$/.test((details.upiId || '').trim())) {
      errors.upiId = 'Enter a valid UPI ID (e.g. ananya@okicici or 9876543210@ybl).';
    }
  } else if (method === 'wallet') {
    if (!details.walletProvider) {
      errors.walletProvider = 'Select an Indian UPI wallet provider.';
    }
  }
  return errors;
}

export function calculateBearingDegrees(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const toDeg = (rad: number) => (rad * 180) / Math.PI;
  const dLng = toRad(lng2 - lng1);
  const y = Math.sin(dLng) * Math.cos(toRad(lat2));
  const x =
    Math.cos(toRad(lat1)) * Math.sin(toRad(lat2)) -
    Math.sin(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.cos(dLng);
  return (toDeg(Math.atan2(y, x)) + 360) % 360;
}

export function interpolateBusPosition(stops: RouteStop[], progressPct: number): InterpolatedPosition {
  if (stops.length === 0) {
    return { lat: 12.9716, lng: 77.5946, bearingDeg: 0, nextStopName: 'Majestic Terminal', etaMinutesRemaining: 0, completedStopIndex: 0 };
  }
  if (stops.length === 1) {
    return {
      lat: stops[0].lat,
      lng: stops[0].lng,
      bearingDeg: 0,
      nextStopName: stops[0].name,
      etaMinutesRemaining: 0,
      completedStopIndex: 0,
    };
  }

  const clamped = Math.max(0, Math.min(100, progressPct));
  const totalDuration = stops[stops.length - 1].etaOffsetMinutes || 1;
  const elapsedMinutes = (clamped / 100) * totalDuration;

  let segIdx = 0;
  for (let i = 0; i < stops.length - 1; i++) {
    if (elapsedMinutes >= stops[i].etaOffsetMinutes && elapsedMinutes <= stops[i + 1].etaOffsetMinutes) {
      segIdx = i;
      break;
    }
    if (elapsedMinutes > stops[i + 1].etaOffsetMinutes) {
      segIdx = i + 1;
    }
  }
  segIdx = Math.min(segIdx, stops.length - 2);

  const start = stops[segIdx];
  const end = stops[segIdx + 1];
  const segSpan = Math.max(1, end.etaOffsetMinutes - start.etaOffsetMinutes);
  const localRatio = Math.max(0, Math.min(1, (elapsedMinutes - start.etaOffsetMinutes) / segSpan));

  const lat = start.lat + (end.lat - start.lat) * localRatio;
  const lng = start.lng + (end.lng - start.lng) * localRatio;
  const bearingDeg = calculateBearingDegrees(start.lat, start.lng, end.lat, end.lng);
  const etaMinutesRemaining = Math.max(0, Math.round(totalDuration - elapsedMinutes));

  return {
    lat,
    lng,
    bearingDeg,
    nextStopName: end.name,
    etaMinutesRemaining,
    completedStopIndex: segIdx,
  };
}

export function formatDuration(minutes: number): string {
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m}m`;
  if (m === 0) return `${h}h`;
  return `${h}h ${m}m`;
}

export function buildOpenSourceFleetExport(model: BusModel, route?: BusRoute) {
  return {
    github_repository: model.githubRepo,
    gtfs_vehicles_txt_record: model.gtfsSpec,
    gtfs_realtime_vehicle_descriptor: {
      id: model.gtfsSpec.fleetId,
      label: route ? `${route.routeCode} · ${model.shortName}` : model.shortName,
      license_plate: model.gtfsSpec.licensePlate,
    },
    indian_seat_layout_schema: model.seatLayoutTemplate,
  };
}

export type DeckPresetId = '2+1_sleeper' | '2+2_seater' | '2+1_semi_sleeper' | '1+1_sleeper';

export function buildDeckRowsFromPreset(
  preset: DeckPresetId,
  prefix: string,
  rowCount: number,
  options?: { hasBackBench?: boolean; doorGapRow1?: boolean },
): SeatRow[] {
  const safeRows = Math.max(2, Math.min(14, Math.round(rowCount)));
  const rows: SeatRow[] = [];

  for (let i = 0; i < safeRows; i++) {
    const r = i + 1;
    const isLast = Boolean(options?.hasBackBench && i === safeRows - 1);
    const isDoorGap = Boolean(options?.doorGapRow1 && i === 0);

    if (preset === '2+1_sleeper') {
      const baseNum = i * 3 + 1;
      rows.push({
        rowNumber: r,
        seats: [
          {
            id: `${prefix}${baseNum}`,
            number: `${prefix}${baseNum}`,
            type: 'sleeper_single',
            genderRestriction: 'none',
            priceMultiplier: 1.1,
            label: 'Single Berth',
          },
          { id: `${prefix}-cor-${r}`, type: 'corridor' },
          {
            id: `${prefix}${baseNum + 1}`,
            number: `${prefix}${baseNum + 1}`,
            type: 'sleeper_double',
            genderRestriction: 'none',
            priceMultiplier: 1.0,
            label: 'Double Berth',
          },
          {
            id: `${prefix}${baseNum + 2}`,
            number: `${prefix}${baseNum + 2}`,
            type: 'sleeper_double',
            genderRestriction: 'none',
            priceMultiplier: 1.0,
            label: 'Double Berth',
          },
        ],
      });
    } else if (preset === '1+1_sleeper') {
      const baseNum = i * 2 + 1;
      rows.push({
        rowNumber: r,
        seats: [
          {
            id: `${prefix}${baseNum}`,
            number: `${prefix}${baseNum}`,
            type: 'sleeper_single',
            genderRestriction: 'none',
            priceMultiplier: 1.15,
            label: 'Single Berth',
          },
          { id: `${prefix}-cor-${r}`, type: 'corridor' },
          {
            id: `${prefix}${baseNum + 1}`,
            number: `${prefix}${baseNum + 1}`,
            type: 'sleeper_single',
            genderRestriction: 'none',
            priceMultiplier: 1.15,
            label: 'Single Berth',
          },
        ],
      });
    } else if (preset === '2+1_semi_sleeper') {
      rows.push({
        rowNumber: r,
        seats: [
          {
            id: `${prefix}${r}A`,
            number: `${prefix}${r}A`,
            type: 'window',
            genderRestriction: 'none',
            priceMultiplier: 1.12,
          },
          { id: `${prefix}-cor-${r}`, type: 'corridor' },
          {
            id: `${prefix}${r}B`,
            number: `${prefix}${r}B`,
            type: 'aisle',
            genderRestriction: 'none',
            priceMultiplier: 1.0,
          },
          {
            id: `${prefix}${r}C`,
            number: `${prefix}${r}C`,
            type: 'window',
            genderRestriction: 'none',
            priceMultiplier: 1.0,
          },
        ],
      });
    } else {
      // 2+2 pushback seater (supports optional 5-bench rear & door gap at row 1)
      if (isLast) {
        rows.push({
          rowNumber: r,
          seats: [
            { id: `${prefix}${r}A`, number: `${prefix}${r}A`, type: 'window', genderRestriction: 'none', priceMultiplier: 1 },
            { id: `${prefix}${r}B`, number: `${prefix}${r}B`, type: 'aisle', genderRestriction: 'none', priceMultiplier: 1 },
            { id: `${prefix}${r}M`, number: `${prefix}${r}M`, type: 'middle', genderRestriction: 'none', priceMultiplier: 0.92 },
            { id: `${prefix}${r}C`, number: `${prefix}${r}C`, type: 'aisle', genderRestriction: 'none', priceMultiplier: 1 },
            { id: `${prefix}${r}D`, number: `${prefix}${r}D`, type: 'window', genderRestriction: 'none', priceMultiplier: 1 },
          ],
        });
      } else {
        rows.push({
          rowNumber: r,
          seats: [
            { id: `${prefix}${r}A`, number: `${prefix}${r}A`, type: 'window', genderRestriction: 'none', priceMultiplier: 1 },
            isDoorGap
              ? { id: `${prefix}-gap-${r}`, type: 'empty', label: 'Door Space' }
              : { id: `${prefix}${r}B`, number: `${prefix}${r}B`, type: 'aisle', genderRestriction: 'none', priceMultiplier: 1 },
            { id: `${prefix}-cor-${r}`, type: 'corridor' },
            { id: `${prefix}${r}C`, number: `${prefix}${r}C`, type: 'aisle', genderRestriction: 'none', priceMultiplier: 1 },
            { id: `${prefix}${r}D`, number: `${prefix}${r}D`, type: 'window', genderRestriction: 'none', priceMultiplier: 1 },
          ],
        });
      }
    }
  }
  return rows;
}

export function autoRenumberDeckRows(rows: SeatRow[], prefix: string, sequentialNumeric = false): SeatRow[] {
  let seq = 1;
  const colLetters = ['A', 'B', 'C', 'D', 'E'];

  return rows.map((row, rowIdx) => {
    const r = rowIdx + 1;
    let colIdx = 0;
    const nextSeats = row.seats.map((seat) => {
      if (isNonBookableNode(seat.type)) {
        return seat;
      }
      if (sequentialNumeric || isSleeperSeatType(seat.type)) {
        const code = `${prefix}${seq++}`;
        return { ...seat, id: code, number: code };
      }
      const letter = seat.type === 'middle' ? 'M' : colLetters[colIdx] || String(colIdx + 1);
      colIdx += 1;
      const code = `${prefix}${r}${letter}`;
      return { ...seat, id: code, number: code };
    });
    return { ...row, rowNumber: r, seats: nextSeats };
  });
}

export function countBookableSeatsInDecks(decks: DeckLayout[]): number {
  let count = 0;
  for (const deck of decks) {
    for (const row of deck.rows) {
      for (const seat of row.seats) {
        if (!isNonBookableNode(seat.type) && seat.number) {
          count += 1;
        }
      }
    }
  }
  return count;
}

export function extractGenderReservedSeatIds(decks: DeckLayout[]): {
  femaleSeats: string[];
  maleSeats: string[];
} {
  const femaleSeats: string[] = [];
  const maleSeats: string[] = [];
  for (const deck of decks) {
    for (const row of deck.rows) {
      for (const seat of row.seats) {
        if (isNonBookableNode(seat.type) || !seat.number) continue;
        if (seat.genderRestriction === 'female') femaleSeats.push(seat.id);
        if (seat.genderRestriction === 'male') maleSeats.push(seat.id);
      }
    }
  }
  return { femaleSeats, maleSeats };
}

export function validateAccountLogin(input: {
  email: string;
  password: string;
}): { email?: string; password?: string } {
  const errors: { email?: string; password?: string } = {};
  const email = input.email.trim();
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    errors.email = 'Enter a valid email address.';
  }
  if (input.password.trim().length < 6) {
    errors.password = 'Password must be at least 6 characters.';
  }
  return errors;
}

export function computeLiveBusSpeedKmh(
  baseSpeedKmh: number,
  progressPct: number,
  routeSeed = 0,
): number {
  const safeBase = Math.max(30, Math.min(120, Math.round(baseSpeedKmh || 72)));
  const wave = Math.sin((progressPct * 0.55) + routeSeed * 1.7) * 6;
  const microWave = Math.cos((progressPct * 1.1) + routeSeed) * 3;
  return Math.max(35, Math.min(105, Math.round(safeBase + wave + microWave)));
}

export function parseDepartureMinutesSinceMidnight(clockTime: string): number {
  const match = /^(\d{1,2}):(\d{2})\s*(AM|PM)$/i.exec((clockTime || '').trim());
  if (!match) return 12 * 60;
  let hours = Number(match[1]) % 12;
  const mins = Number(match[2]);
  if (match[3].toUpperCase() === 'PM') hours += 12;
  return hours * 60 + mins;
}

export function getDepartureTimeSlot(clockTime: string): Exclude<DepartureTimeSlot, 'all'> {
  const mins = parseDepartureMinutesSinceMidnight(clockTime);
  if (mins < 6 * 60) return 'before6';
  if (mins < 12 * 60) return 'morning';
  if (mins < 18 * 60) return 'afternoon';
  return 'evening';
}

export function validateSeatGenderCompliance(
  selectedSeats: string[],
  passengerGender: PassengerGender | undefined,
  reservedFemaleSeats: string[],
  reservedMaleSeats: string[] = [],
): { valid: boolean; conflictingSeats: string[]; reason?: string } {
  if (!passengerGender) {
    return { valid: true, conflictingSeats: [] };
  }
  const femaleSet = new Set(reservedFemaleSeats);
  const maleSet = new Set(reservedMaleSeats);

  if (passengerGender !== 'female') {
    const conflicts = selectedSeats.filter((id) => femaleSet.has(id));
    if (conflicts.length > 0) {
      return {
        valid: false,
        conflictingSeats: conflicts,
        reason: `Seat${conflicts.length > 1 ? 's' : ''} ${conflicts.join(', ')} reserved exclusively for Female passengers.`,
      };
    }
  }

  if (passengerGender !== 'male') {
    const conflicts = selectedSeats.filter((id) => maleSet.has(id));
    if (conflicts.length > 0) {
      return {
        valid: false,
        conflictingSeats: conflicts,
        reason: `Seat${conflicts.length > 1 ? 's' : ''} ${conflicts.join(', ')} reserved exclusively for Male passengers.`,
      };
    }
  }

  return { valid: true, conflictingSeats: [] };
}

export const CANCELLATION_SLABS = [
  { window: 'More than 24 hrs before departure', deductionPct: 10, refundPct: 90 },
  { window: '12 to 24 hrs before departure', deductionPct: 25, refundPct: 75 },
  { window: '2 to 12 hrs before departure', deductionPct: 50, refundPct: 50 },
  { window: 'Less than 2 hrs before departure', deductionPct: 100, refundPct: 0 },
];

export function calculateCancellationRefund(
  totalPaid: number,
  hoursBeforeDeparture: number,
  freeCancellation = false,
): { refundPct: number; refundAmount: number; deductionAmount: number } {
  if (totalPaid <= 0 || hoursBeforeDeparture < 2) {
    return { refundPct: 0, refundAmount: 0, deductionAmount: roundCurrency(totalPaid) };
  }
  let refundPct = 50;
  if (hoursBeforeDeparture >= 24) {
    refundPct = freeCancellation ? 100 : 90;
  } else if (hoursBeforeDeparture >= 12) {
    refundPct = 75;
  }
  const refundAmount = Math.round((totalPaid * refundPct) / 100);
  const deductionAmount = Math.max(0, roundCurrency(totalPaid - refundAmount));
  return { refundPct, refundAmount, deductionAmount };
}



