export type SeatNodeType =
  | 'window'
  | 'aisle'
  | 'middle'
  | 'sleeper_single'
  | 'sleeper_double'
  | 'sleeper_berth'
  | 'wheelchair'
  | 'corridor'
  | 'stairwell'
  | 'driver'
  | 'restroom'
  | 'empty';

export type SeatGenderRestriction = 'none' | 'female' | 'male';

export type SeatStatus = 'available' | 'occupied' | 'reserved_female' | 'reserved_male' | 'selected';

export type SeatFilterMode = 'all' | 'sleeper' | 'seater' | 'window' | 'single' | 'ladies' | 'male';

export type ConcessionType = 'general' | 'women' | 'senior' | 'student';

export type BusClimateType = 'AC' | 'Non-AC';

export type BusCoachStyle = 'Sleeper' | 'Seater' | 'Seater + Sleeper' | 'Semi-Sleeper';

export interface SeatNode {
  id: string;
  number?: string;
  type: SeatNodeType;
  genderRestriction?: SeatGenderRestriction;
  priceMultiplier?: number;
  customPrice?: number;
  label?: string;
}

export interface SeatRow {
  rowNumber: number;
  seats: SeatNode[];
}

export interface DeckLayout {
  deckName: 'Lower Deck' | 'Upper Deck' | 'Main Deck';
  deckSubtitle?: string;
  rows: SeatRow[];
}

export interface BusSeatLayoutJson {
  schemaStandard: string;
  busCode: string;
  layoutType: string;
  drivingSide: 'RHD';
  totalSeats: number;
  decks: DeckLayout[];
}

export interface GitHubBusRepoRecord {
  repo: string;
  url: string;
  apiUrl: string;
  role: string;
  schemaPattern: string;
  language: string;
  stars: number;
  license: string;
  description: string;
  updatedAt: string;
  defaultBranch: string;
}

export interface GtfsVehicleSpec {
  fleetId: string;
  manufacturer: string;
  model: string;
  year: number;
  lengthMeters: number;
  articulations: number;
  seatedCapacity: number;
  standingCapacity: number;
  wheelchairCapacity: number;
  bicycleCapacity: number;
  fuelType: 'Zero-Emission Electric' | 'Renewable HVO Biodiesel' | 'BS-VI Clean Diesel' | 'CNG Highway';
  euroEmissionStandard: string;
  gtfsRouteType: number;
  gtfsRouteTypeLabel: string;
  licensePlate: string;
  openSourceSchemaSource: string;
}

export interface BusModel {
  id: string;
  name: string;
  shortName: string;
  category: string;
  indianStyleTag: string;
  acType?: BusClimateType;
  coachStyle?: BusCoachStyle;
  isCustom?: boolean;
  operatorName: string;
  tagline: string;
  imageUrl: string;
  amenities: string[];
  seatPitchInches: number;
  seatReclineDegrees: number;
  githubRepo: string;
  gtfsSpec: GtfsVehicleSpec;
  seatLayoutTemplate: BusSeatLayoutJson;
}

export interface RouteStop {
  id: string;
  name: string;
  code: string;
  lat: number;
  lng: number;
  etaOffsetMinutes: number;
  landmark?: string;
}

export type RouteSortBy = 'recommended' | 'cheapest' | 'earliest' | 'fastest' | 'rating' | 'seats';

export type DepartureTimeSlot = 'all' | 'before6' | 'morning' | 'afternoon' | 'evening';

export type PassengerGender = 'female' | 'male' | 'other';

export interface BusRoute {
  id: string;
  tripId: string;
  routeCode: string;
  origin: string;
  originCode: string;
  destination: string;
  destinationCode: string;
  departureTime: string;
  arrivalTime: string;
  departureOffsetMinutes: number;
  durationMinutes: number;
  distanceKm: number;
  basePrice: number;
  busModelId: string;
  stops: RouteStop[];
  initialOccupiedSeats: string[];
  reservedFemaleSeats: string[];
  reservedMaleSeats?: string[];
  co2SavedKg: number;
  liveProgressPct: number;
  liveSpeedKmh: number;
  statusLabel: 'On Time' | 'Boarding Soon' | 'In Transit';
  isCustom?: boolean;
  rating?: number;
  reviewCount?: number;
  primoAssured?: boolean;
  mTicketAccepted?: boolean;
  freeCancellation?: boolean;
  hasRestroom?: boolean;
  liveTracking?: boolean;
}

export type PaymentMethod = 'upi' | 'card' | 'wallet';

export interface PassengerInput {
  fullName: string;
  email: string;
  phone: string;
  gender?: PassengerGender;
  age?: string;
}

export interface PaymentDetailsInput {
  cardNumber: string;
  expiry: string;
  cvc: string;
  cardHolder: string;
  upiId: string;
  walletProvider: string;
}

export interface BookingRecord {
  id: string;
  bookingRef: string;
  tripId: string;
  routeId: string;
  origin: string;
  destination: string;
  boardingPoint?: string;
  droppingPoint?: string;
  departureTime: string;
  arrivalTime: string;
  departureIso: string;
  busModelName: string;
  busModelId: string;
  seatNumbers: string[];
  passengerName: string;
  passengerEmail: string;
  passengerPhone: string;
  passengerGender?: PassengerGender;
  paymentMethod: PaymentMethod;
  promoCode?: string;
  promoDiscount?: number;
  insuranceSelected?: boolean;
  insuranceFee?: number;
  refundAmount?: number;
  cancelledAtIso?: string;
  totalPaid: number;
  status: 'confirmed' | 'cancelled';
  reminderLeadMinutes: number;
  reminderEnabled: boolean;
  createdAtIso: string;
}

export interface FavoriteRouteRecord {
  routeId: string;
  origin: string;
  destination: string;
  busModelId: string;
  createdAtIso: string;
}

export interface DepartureReminderRecord {
  id: string;
  bookingId: string;
  bookingRef: string;
  routeLabel: string;
  departureIso: string;
  departureTime: string;
  leadMinutes: number;
  status: 'scheduled' | 'sent' | 'dismissed';
}

export type AccountRole = 'user' | 'admin';

export interface AppAuthSession {
  uid: string;
  displayName: string;
  email: string;
  role: AccountRole;
  authProvider: 'google' | 'portal';
}
