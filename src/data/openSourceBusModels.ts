import type { BusModel, DeckLayout, SeatRow } from '../types/bus';
import { FALLBACK_GITHUB_BUS_REPOS } from '../services/githubBusRepos';

/**
 * Indian 2+1 Sleeper Berth Builder:
 * Left side of corridor: 1 Single Sleeper Berth (Window)
 * Center: Walking Corridor
 * Right side of corridor: 2 Paired Double Sleeper Berths (Side + Window)
 */
function buildIndian2Plus1SleeperRows(
  prefix: string,
  rowCount: number,
  options?: {
    femaleRow?: number;
    wheelchairAtRow?: number;
    baseMultiplier?: number;
    singleMultiplier?: number;
  },
): SeatRow[] {
  const rows: SeatRow[] = [];
  const baseMult = options?.baseMultiplier ?? 1.0;
  const singleMult = options?.singleMultiplier ?? Number((baseMult + 0.1).toFixed(2));

  for (let i = 0; i < rowCount; i++) {
    const r = i + 1;
    const baseNum = i * 3 + 1;
    const isFemaleRow = options?.femaleRow === r;
    const isWheelchair = options?.wheelchairAtRow === r;

    rows.push({
      rowNumber: r,
      seats: [
        {
          id: `${prefix}${baseNum}`,
          number: `${prefix}${baseNum}`,
          type: 'sleeper_single',
          genderRestriction: isFemaleRow ? 'female' : 'none',
          priceMultiplier: singleMult,
          label: isWheelchair ? 'Accessible Single Berth' : 'Single Berth',
        },
        { id: `${prefix}-cor-${r}`, type: 'corridor' },
        {
          id: `${prefix}${baseNum + 1}`,
          number: `${prefix}${baseNum + 1}`,
          type: 'sleeper_double',
          genderRestriction: isFemaleRow ? 'female' : 'none',
          priceMultiplier: baseMult,
          label: 'Double Berth',
        },
        {
          id: `${prefix}${baseNum + 2}`,
          number: `${prefix}${baseNum + 2}`,
          type: 'sleeper_double',
          genderRestriction: isFemaleRow ? 'female' : 'none',
          priceMultiplier: baseMult,
          label: 'Double Berth',
        },
      ],
    });
  }
  return rows;
}

/**
 * Indian 2+2 Pushback Seater Builder with authentic 5-seat rear bench option
 */
function buildIndian2Plus2SeaterRows(
  prefix: string,
  rowCount: number,
  options?: {
    femaleRow?: number;
    wheelchairAtRow?: number;
    hasBackBench?: boolean;
    priceMultiplier?: number;
  },
): SeatRow[] {
  const rows: SeatRow[] = [];
  const mult = options?.priceMultiplier ?? 1.0;

  for (let i = 0; i < rowCount; i++) {
    const r = i + 1;
    const isFemale = options?.femaleRow === r;
    const isWheelchair = options?.wheelchairAtRow === r;
    const isLastRow = Boolean(options?.hasBackBench && i === rowCount - 1);

    if (isLastRow) {
      rows.push({
        rowNumber: r,
        seats: [
          { id: `${prefix}${r}A`, number: `${prefix}${r}A`, type: 'window', priceMultiplier: mult },
          { id: `${prefix}${r}B`, number: `${prefix}${r}B`, type: 'aisle', priceMultiplier: mult },
          { id: `${prefix}${r}M`, number: `${prefix}${r}M`, type: 'middle', priceMultiplier: Number((mult * 0.92).toFixed(2)) },
          { id: `${prefix}${r}C`, number: `${prefix}${r}C`, type: 'aisle', priceMultiplier: mult },
          { id: `${prefix}${r}D`, number: `${prefix}${r}D`, type: 'window', priceMultiplier: mult },
        ],
      });
      continue;
    }

    rows.push({
      rowNumber: r,
      seats: [
        {
          id: `${prefix}${r}A`,
          number: `${prefix}${r}A`,
          type: isWheelchair ? 'wheelchair' : 'window',
          genderRestriction: isFemale ? 'female' : 'none',
          priceMultiplier: i === 0 ? Number((mult + 0.08).toFixed(2)) : mult,
        },
        {
          id: `${prefix}${r}B`,
          number: `${prefix}${r}B`,
          type: 'aisle',
          genderRestriction: isFemale ? 'female' : 'none',
          priceMultiplier: mult,
        },
        { id: `${prefix}-cor-${r}`, type: 'corridor' },
        {
          id: `${prefix}${r}C`,
          number: `${prefix}${r}C`,
          type: 'aisle',
          priceMultiplier: mult,
        },
        {
          id: `${prefix}${r}D`,
          number: `${prefix}${r}D`,
          type: 'window',
          priceMultiplier: i === 0 ? Number((mult + 0.08).toFixed(2)) : mult,
        },
      ],
    });
  }
  return rows;
}

/**
 * Indian 2+1 Executive Semi-Sleeper Pushback (1 solo left + 2 paired right)
 */
function buildIndian2Plus1SeaterRows(
  prefix: string,
  rowCount: number,
  options?: { femaleRow?: number; wheelchairAtRow?: number; priceMultiplier?: number },
): SeatRow[] {
  const rows: SeatRow[] = [];
  const mult = options?.priceMultiplier ?? 1.08;
  for (let i = 0; i < rowCount; i++) {
    const r = i + 1;
    const isFemale = options?.femaleRow === r;
    const isWheelchair = options?.wheelchairAtRow === r;

    rows.push({
      rowNumber: r,
      seats: [
        {
          id: `${prefix}${r}A`,
          number: `${prefix}${r}A`,
          type: isWheelchair ? 'wheelchair' : 'window',
          genderRestriction: isFemale ? 'female' : 'none',
          priceMultiplier: Number((mult + 0.07).toFixed(2)),
        },
        { id: `${prefix}-cor-${r}`, type: 'corridor' },
        {
          id: `${prefix}${r}B`,
          number: `${prefix}${r}B`,
          type: 'aisle',
          genderRestriction: isFemale ? 'female' : 'none',
          priceMultiplier: mult,
        },
        {
          id: `${prefix}${r}C`,
          number: `${prefix}${r}C`,
          type: 'window',
          genderRestriction: isFemale ? 'female' : 'none',
          priceMultiplier: mult,
        },
      ],
    });
  }
  return rows;
}

function countSeats(decks: DeckLayout[]): number {
  return decks.reduce(
    (sum, deck) =>
      sum +
      deck.rows.reduce(
        (rSum, row) =>
          rSum +
          row.seats.filter(
            (s) => s.type !== 'corridor' && s.type !== 'stairwell' && s.type !== 'driver' && s.type !== 'restroom',
          ).length,
        0,
      ),
    0,
  );
}

const volvoIndianSleeperDecks: DeckLayout[] = [
  {
    deckName: 'Lower Deck',
    deckSubtitle: '2+1 Lower AC Sleeper Berths',
    rows: buildIndian2Plus1SleeperRows('L', 5, {
      wheelchairAtRow: 1,
      femaleRow: 2,
      baseMultiplier: 1.0,
      singleMultiplier: 1.12,
    }),
  },
  {
    deckName: 'Upper Deck',
    deckSubtitle: '2+1 Upper AC Sleeper Berths',
    rows: buildIndian2Plus1SleeperRows('U', 5, {
      femaleRow: 2,
      baseMultiplier: 0.96,
      singleMultiplier: 1.08,
    }),
  },
];

const bharatBenzHybridDecks: DeckLayout[] = [
  {
    deckName: 'Lower Deck',
    deckSubtitle: '2+2 Pushback AC Seaters + 5-Bench Rear',
    rows: buildIndian2Plus2SeaterRows('S', 6, {
      wheelchairAtRow: 1,
      femaleRow: 2,
      hasBackBench: true,
      priceMultiplier: 1.0,
    }),
  },
  {
    deckName: 'Upper Deck',
    deckSubtitle: '2+1 Upper AC Sleeper Berths',
    rows: buildIndian2Plus1SleeperRows('U', 5, {
      femaleRow: 2,
      baseMultiplier: 1.32,
      singleMultiplier: 1.42,
    }),
  },
];

const scaniaSleeperDecks: DeckLayout[] = [
  {
    deckName: 'Lower Deck',
    deckSubtitle: '2+1 Lower AC Sleeper Berths',
    rows: buildIndian2Plus1SleeperRows('L', 5, {
      femaleRow: 2,
      baseMultiplier: 1.04,
      singleMultiplier: 1.14,
    }),
  },
  {
    deckName: 'Upper Deck',
    deckSubtitle: '2+1 Upper AC Sleeper Berths',
    rows: buildIndian2Plus1SleeperRows('U', 5, {
      femaleRow: 3,
      baseMultiplier: 0.98,
      singleMultiplier: 1.08,
    }),
  },
];

const olectraEvDecks: DeckLayout[] = [
  {
    deckName: 'Main Deck',
    deckSubtitle: '2+2 Zero-Emission AC Pushback Seaters',
    rows: buildIndian2Plus2SeaterRows('E', 10, {
      wheelchairAtRow: 1,
      femaleRow: 2,
      hasBackBench: true,
      priceMultiplier: 1.0,
    }),
  },
];

const ashokExecutiveDecks: DeckLayout[] = [
  {
    deckName: 'Main Deck',
    deckSubtitle: '2+1 Executive Calf-Rest Semi-Sleeper',
    rows: buildIndian2Plus1SeaterRows('B', 10, {
      wheelchairAtRow: 1,
      femaleRow: 2,
      priceMultiplier: 1.0,
    }),
  },
];

export const OPEN_SOURCE_BUS_REPOS = FALLBACK_GITHUB_BUS_REPOS;

export const BUS_MODELS: Record<string, BusModel> = {
  'volvo-9600-sleeper': {
    id: 'volvo-9600-sleeper',
    name: 'Volvo 9600 Multi-Axle AC Sleeper',
    shortName: 'Volvo 9600 Sleeper',
    category: '2+1 AC Sleeper Coach',
    indianStyleTag: 'Indian 2+1 Sleeper (15 Lower + 15 Upper Berths)',
    operatorName: 'Verdant National Express',
    tagline: '30 full-length cushioned berths with privacy curtains, personal reading lamps & USB-C charging',
    imageUrl: '/src/assets/images/bus_volvo_double_decker_1797171828710.jpg',
    amenities: ['AC Sleeper Berths', 'Wi-Fi 6', '65W USB-C + 230V', 'Privacy Curtains', 'Blanket & Pillow', 'Live GPS'],
    seatPitchInches: 74,
    seatReclineDegrees: 180,
    githubRepo: 'Mindinventory/react-native-bus-seat-layout',
    gtfsSpec: {
      fleetId: 'IN-KA01-V9600',
      manufacturer: 'Volvo Buses India',
      model: '9600s 15m 6x2 Sleeper',
      year: 2025,
      lengthMeters: 15.0,
      articulations: 0,
      seatedCapacity: countSeats(volvoIndianSleeperDecks),
      standingCapacity: 0,
      wheelchairCapacity: 1,
      bicycleCapacity: 2,
      fuelType: 'BS-VI Clean Diesel',
      euroEmissionStandard: 'BS-VI OBD-2',
      gtfsRouteType: 702,
      gtfsRouteTypeLabel: 'Intercity Express AC Sleeper (702)',
      licensePlate: 'KA-01-AG-9600',
      openSourceSchemaSource: 'Mindinventory/react-native-bus-seat-layout + GTFS vehicles.txt',
    },
    seatLayoutTemplate: {
      schemaStandard: 'indian-bus-seat-layout/v2',
      busCode: 'VOLVO-9600-2PLUS1-SLEEPER',
      layoutType: 'indian_2+1_sleeper_lower_upper',
      drivingSide: 'RHD',
      totalSeats: countSeats(volvoIndianSleeperDecks),
      decks: volvoIndianSleeperDecks,
    },
  },
  'olectra-c9-ev': {
    id: 'olectra-c9-ev',
    name: 'Olectra CX2 Zero-Emission EV AC',
    shortName: 'Olectra CX2 EV',
    category: '2+2 Electric AC Seater',
    indianStyleTag: 'Indian 2+2 Pushback + 5-Bench Rear (41 Seats)',
    operatorName: 'Verdant Greenline EV',
    tagline: 'Whisper-quiet intercity battery-electric expressway coach with 5-seat rear bench & e-water',
    imageUrl: '/src/assets/images/bus_byd_electric_1797171828632.jpg',
    amenities: ['Zero Emission EV', 'AC Pushback', 'USB-C Fast Charge', 'Wi-Fi 6', 'Water Bottle', 'CCTV'],
    seatPitchInches: 34,
    seatReclineDegrees: 132,
    githubRepo: 'google/transit',
    gtfsSpec: {
      fleetId: 'IN-MH12-EV104',
      manufacturer: 'Olectra Greentech',
      model: 'CX2 12m Intercity EV',
      year: 2026,
      lengthMeters: 12.0,
      articulations: 0,
      seatedCapacity: countSeats(olectraEvDecks),
      standingCapacity: 0,
      wheelchairCapacity: 1,
      bicycleCapacity: 2,
      fuelType: 'Zero-Emission Electric',
      euroEmissionStandard: 'Zero Tailpipe (FAME-II EV)',
      gtfsRouteType: 701,
      gtfsRouteTypeLabel: 'Electric Expressway Coach (701)',
      licensePlate: 'MH-12-EV-2026',
      openSourceSchemaSource: 'google/transit vehicles.txt + angular-seat-charts',
    },
    seatLayoutTemplate: {
      schemaStandard: 'indian-bus-seat-layout/v2',
      busCode: 'OLECTRA-CX2-2PLUS2-EV',
      layoutType: 'indian_2+2_seater_rear5',
      drivingSide: 'RHD',
      totalSeats: countSeats(olectraEvDecks),
      decks: olectraEvDecks,
    },
  },
  'bharatbenz-1624-hybrid': {
    id: 'bharatbenz-1624-hybrid',
    name: 'BharatBenz 1624 Glider Seater + Sleeper',
    shortName: 'BharatBenz Hybrid',
    category: 'Hybrid AC Seater + Sleeper',
    indianStyleTag: 'Lower 2+2 Seater + Upper 2+1 Sleeper (40 Seats/Berths)',
    operatorName: 'Verdant Highway Cruiser',
    tagline: 'Popular Indian hybrid layout combining lower deck pushback seats and upper deck AC sleeper berths',
    imageUrl: '/src/assets/images/bus_mercedes_tourismo_1797171829097.jpg',
    amenities: ['Seater + Sleeper', '230V Socket', 'Reading Light', 'Blanket', 'Live GPS', 'First Aid'],
    seatPitchInches: 35,
    seatReclineDegrees: 140,
    githubRepo: 'sivadass/online-bus-booking',
    gtfsSpec: {
      fleetId: 'IN-DL01-BB1624',
      manufacturer: 'Daimler India (BharatBenz)',
      model: '1624 Glider Hybrid 13.5m',
      year: 2025,
      lengthMeters: 13.5,
      articulations: 0,
      seatedCapacity: countSeats(bharatBenzHybridDecks),
      standingCapacity: 0,
      wheelchairCapacity: 1,
      bicycleCapacity: 2,
      fuelType: 'BS-VI Clean Diesel',
      euroEmissionStandard: 'BS-VI OBD-2',
      gtfsRouteType: 200,
      gtfsRouteTypeLabel: 'Hybrid Seater-Sleeper Coach (200)',
      licensePlate: 'DL-01-PC-1624',
      openSourceSchemaSource: 'sivadass/online-bus-booking + GTFS vehicles.txt',
    },
    seatLayoutTemplate: {
      schemaStandard: 'indian-bus-seat-layout/v2',
      busCode: 'BHARATBENZ-1624-HYBRID',
      layoutType: 'indian_hybrid_seater_lower_sleeper_upper',
      drivingSide: 'RHD',
      totalSeats: countSeats(bharatBenzHybridDecks),
      decks: bharatBenzHybridDecks,
    },
  },
  'scania-metrolink-sleeper': {
    id: 'scania-metrolink-sleeper',
    name: 'Scania Metrolink HD 14.5m AC Sleeper',
    shortName: 'Scania Metrolink',
    category: 'Multi-Axle AC Sleeper',
    indianStyleTag: 'Indian 2+1 Overnight Sleeper (30 Berths)',
    operatorName: 'Verdant Overnight Gold',
    tagline: 'Air-suspension multi-axle overnight coach with wide lower single berths and silent cabin',
    imageUrl: '/src/assets/images/bus_scania_touring_1797171828654.jpg',
    amenities: ['2+1 AC Sleeper', 'Air Suspension', 'Wi-Fi 6', 'Pillow & Quilt', 'USB-C PD', 'SOS Button'],
    seatPitchInches: 74,
    seatReclineDegrees: 180,
    githubRepo: 'dharmikd2905/Ahmedabad-Bus-Seat-Booking-System',
    gtfsSpec: {
      fleetId: 'IN-GJ01-SC145',
      manufacturer: 'Scania Commercial India',
      model: 'Metrolink HD 14.5m 6x2',
      year: 2025,
      lengthMeters: 14.5,
      articulations: 0,
      seatedCapacity: countSeats(scaniaSleeperDecks),
      standingCapacity: 0,
      wheelchairCapacity: 0,
      bicycleCapacity: 2,
      fuelType: 'Renewable HVO Biodiesel',
      euroEmissionStandard: 'BS-VI Phase-2',
      gtfsRouteType: 705,
      gtfsRouteTypeLabel: 'Overnight Intercity Sleeper (705)',
      licensePlate: 'GJ-01-HT-5080',
      openSourceSchemaSource: 'dharmikd2905/Ahmedabad-Bus-Seat-Booking-System',
    },
    seatLayoutTemplate: {
      schemaStandard: 'indian-bus-seat-layout/v2',
      busCode: 'SCANIA-METROLINK-2PLUS1',
      layoutType: 'indian_2+1_sleeper_lower_upper',
      drivingSide: 'RHD',
      totalSeats: countSeats(scaniaSleeperDecks),
      decks: scaniaSleeperDecks,
    },
  },
  'ashok-leyland-executive': {
    id: 'ashok-leyland-executive',
    name: 'Ashok Leyland 13.5m 2+1 Semi-Sleeper',
    shortName: 'Ashok Leyland 2+1',
    category: '2+1 Executive Semi-Sleeper',
    indianStyleTag: 'Indian 2+1 Calf-Rest Lounge (30 Seats)',
    operatorName: 'Verdant Southern Express',
    tagline: 'Wide 2+1 calf-rest recliner seating with dedicated Ladies zone and charging deck',
    imageUrl: '/src/assets/images/bus_man_lions_coach_1797171828894.jpg',
    amenities: ['2+1 Calf-Rest', 'AC Loungers', 'Wi-Fi 6', '230V Socket', 'Water Bottle', 'Live Map'],
    seatPitchInches: 40,
    seatReclineDegrees: 150,
    githubRepo: 'Moustafa-Elgammal/bus-seats-reservation',
    gtfsSpec: {
      fleetId: 'IN-TN01-AL135',
      manufacturer: 'Ashok Leyland',
      model: '13.5m Executive 2+1 Coach',
      year: 2025,
      lengthMeters: 13.5,
      articulations: 0,
      seatedCapacity: countSeats(ashokExecutiveDecks),
      standingCapacity: 0,
      wheelchairCapacity: 1,
      bicycleCapacity: 2,
      fuelType: 'BS-VI Clean Diesel',
      euroEmissionStandard: 'BS-VI OBD-2',
      gtfsRouteType: 200,
      gtfsRouteTypeLabel: 'Executive Semi-Sleeper (200)',
      licensePlate: 'TN-01-AN-4120',
      openSourceSchemaSource: 'Moustafa-Elgammal/bus-seats-reservation + OneBusAway',
    },
    seatLayoutTemplate: {
      schemaStandard: 'indian-bus-seat-layout/v2',
      busCode: 'ASHOK-LEYLAND-2PLUS1-BIZ',
      layoutType: 'indian_2+1_semi_sleeper',
      drivingSide: 'RHD',
      totalSeats: countSeats(ashokExecutiveDecks),
      decks: ashokExecutiveDecks,
    },
  },
};

export const BUS_MODEL_LIST: BusModel[] = Object.values(BUS_MODELS);
