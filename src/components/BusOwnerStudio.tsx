import React, { useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  Eye,
  Minus,
  Plus,
  RotateCcw,
  Save,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import { BUS_MODEL_LIST } from '../data/openSourceBusModels';
import { getIndianCityMeta, INDIAN_CITY_COORDS } from '../data/routesData';
import type {
  BusClimateType,
  BusCoachStyle,
  BusModel,
  BusRoute,
  DeckLayout,
  SeatGenderRestriction,
  SeatNode,
  SeatNodeType,
} from '../types/bus';
import {
  autoRenumberDeckRows,
  buildDeckRowsFromPreset,
  calculateSeatPrice,
  countBookableSeatsInDecks,
  type DeckPresetId,
  extractGenderReservedSeatIds,
  formatINR,
  isNonBookableNode,
  isSleeperSeatType,
} from '../utils/bookingLogic';

interface BusOwnerStudioProps {
  modelsById: Record<string, BusModel>;
  routes: BusRoute[];
  occupancyByTrip: Record<string, string[]>;
  onSaveBusAndRoute: (params: {
    model: BusModel;
    route: BusRoute;
    occupiedSeats: string[];
  }) => void;
  onDeleteCustomRoute: (routeId: string) => void;
  onResetDefaults: () => void;
  onPreviewBookingModal: (route: BusRoute) => void;
}

type StudioBrush =
  | 'inspect'
  | 'sleeper_single'
  | 'sleeper_double'
  | 'seater'
  | 'female'
  | 'male'
  | 'general'
  | 'occupied'
  | 'empty';

const AMENITY_OPTIONS = [
  'AC',
  'Non-AC Fan & Vent',
  'Sleeper Berths',
  'Pushback Seats',
  'Charging Point',
  'Wi-Fi 6',
  'Reading Light',
  'Blanket & Pillow',
  'Water Bottle',
  'CCTV',
  'Live GPS',
  'Privacy Curtains',
  'Emergency Exit',
];

const SAMPLE_PHOTOS = [
  {
    label: 'Volvo Multi-Axle',
    url: '/src/assets/images/bus_volvo_double_decker_1797171828710.jpg',
  },
  {
    label: 'Electric EV Coach',
    url: '/src/assets/images/bus_byd_electric_1797171828632.jpg',
  },
  {
    label: 'BharatBenz Glider',
    url: '/src/assets/images/bus_mercedes_tourismo_1797171829097.jpg',
  },
  {
    label: 'Scania Metrolink',
    url: '/src/assets/images/bus_scania_touring_1797171828654.jpg',
  },
  {
    label: 'Ashok Leyland 2+1',
    url: '/src/assets/images/bus_man_lions_coach_1797171828894.jpg',
  },
];

function cloneDecks(decks: DeckLayout[]): DeckLayout[] {
  return decks.map((d) => ({
    ...d,
    rows: d.rows.map((r) => ({
      ...r,
      seats: r.seats.map((s) => ({ ...s })),
    })),
  }));
}

function resizeImageDataUrl(file: File): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onerror = () => reject(new Error('Could not read photo file.'));
    reader.onload = () => {
      const src = String(reader.result || '');
      const img = new Image();
      img.onload = () => {
        const maxWidth = 960;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) {
          resolve(src);
          return;
        }
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        resolve(canvas.toDataURL('image/jpeg', 0.82));
      };
      img.onerror = () => resolve(src);
      img.src = src;
    };
    reader.readAsDataURL(file);
  });
}

export const BusOwnerStudio: React.FC<BusOwnerStudioProps> = ({
  modelsById,
  routes,
  occupancyByTrip,
  onSaveBusAndRoute,
  onDeleteCustomRoute,
  onResetDefaults,
  onPreviewBookingModal,
}) => {
  const initialRoute = routes[0];
  const initialModel = modelsById[initialRoute.busModelId] || BUS_MODEL_LIST[0];

  const [selectedEditRouteId, setSelectedEditRouteId] = useState<string>(initialRoute.id);
  const [isCreatingNew, setIsCreatingNew] = useState<boolean>(false);

  // Bus profile state
  const [busName, setBusName] = useState<string>(initialModel.name);
  const [operatorName, setOperatorName] = useState<string>(initialModel.operatorName);
  const [licensePlate, setLicensePlate] = useState<string>(initialModel.gtfsSpec.licensePlate);
  const [tagline, setTagline] = useState<string>(initialModel.tagline);
  const [imageUrl, setImageUrl] = useState<string>(initialModel.imageUrl);
  const [acType, setAcType] = useState<BusClimateType>(initialModel.acType || 'AC');
  const [coachStyle, setCoachStyle] = useState<BusCoachStyle>(initialModel.coachStyle || 'Sleeper');
  const [fuelType, setFuelType] = useState<BusModel['gtfsSpec']['fuelType']>(
    initialModel.gtfsSpec.fuelType,
  );
  const [lengthMeters, setLengthMeters] = useState<number>(initialModel.gtfsSpec.lengthMeters);
  const [amenities, setAmenities] = useState<string[]>(initialModel.amenities);
  const [customAmenity, setCustomAmenity] = useState<string>('');

  // Route & Schedule state
  const [routeCode, setRouteCode] = useState<string>(initialRoute.routeCode);
  const [origin, setOrigin] = useState<string>(initialRoute.origin);
  const [destination, setDestination] = useState<string>(initialRoute.destination);
  const [departureTime, setDepartureTime] = useState<string>(initialRoute.departureTime);
  const [arrivalTime, setArrivalTime] = useState<string>(initialRoute.arrivalTime);
  const [durationMinutes, setDurationMinutes] = useState<number>(initialRoute.durationMinutes);
  const [distanceKm, setDistanceKm] = useState<number>(initialRoute.distanceKm);
  const [basePrice, setBasePrice] = useState<number>(initialRoute.basePrice);
  const [boardingStopName, setBoardingStopName] = useState<string>(
    initialRoute.stops[0]?.name || `${initialRoute.origin} Central Stand`,
  );
  const [droppingStopName, setDroppingStopName] = useState<string>(
    initialRoute.stops[initialRoute.stops.length - 1]?.name || `${initialRoute.destination} Terminal`,
  );

  // Layout Editor state
  const [decks, setDecks] = useState<DeckLayout[]>(() =>
    cloneDecks(initialModel.seatLayoutTemplate.decks),
  );
  const [activeDeckIdx, setActiveDeckIdx] = useState<number>(0);
  const [occupiedSetState, setOccupiedSetState] = useState<Set<string>>(
    () => new Set(occupancyByTrip[initialRoute.tripId] || initialRoute.initialOccupiedSeats),
  );
  const [brush, setBrush] = useState<StudioBrush>('inspect');
  const [inspectedCell, setInspectedCell] = useState<{
    deckIdx: number;
    rowIdx: number;
    seatIdx: number;
  } | null>(null);
  const [hasDoorGapRow1, setHasDoorGapRow1] = useState<boolean>(false);
  const [hasBackBench, setHasBackBench] = useState<boolean>(false);

  const [savedFeedback, setSavedFeedback] = useState<string>('');
  const [formError, setFormError] = useState<string>('');
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const loadExistingRouteIntoStudio = (routeId: string) => {
    const r = routes.find((item) => item.id === routeId);
    if (!r) return;
    const m = modelsById[r.busModelId];
    if (!m) return;

    setIsCreatingNew(false);
    setSelectedEditRouteId(r.id);
    setBusName(m.name);
    setOperatorName(m.operatorName);
    setLicensePlate(m.gtfsSpec.licensePlate);
    setTagline(m.tagline);
    setImageUrl(m.imageUrl);
    setAcType(
      m.acType || (m.category.toLowerCase().includes('non-ac') ? 'Non-AC' : 'AC'),
    );
    const inferredStyle: BusCoachStyle =
      m.coachStyle ||
      (m.category.toLowerCase().includes('seater + sleeper')
        ? 'Seater + Sleeper'
        : m.category.toLowerCase().includes('semi-sleeper')
        ? 'Semi-Sleeper'
        : m.category.toLowerCase().includes('sleeper')
        ? 'Sleeper'
        : 'Seater');
    setCoachStyle(inferredStyle);
    setFuelType(m.gtfsSpec.fuelType);
    setLengthMeters(m.gtfsSpec.lengthMeters);
    setAmenities(m.amenities);
    setRouteCode(r.routeCode);
    setOrigin(r.origin);
    setDestination(r.destination);
    setDepartureTime(r.departureTime);
    setArrivalTime(r.arrivalTime);
    setDurationMinutes(r.durationMinutes);
    setDistanceKm(r.distanceKm);
    setBasePrice(r.basePrice);
    setBoardingStopName(r.stops[0]?.name || `${r.origin} Terminal`);
    setDroppingStopName(r.stops[r.stops.length - 1]?.name || `${r.destination} Terminal`);

    // Hydrate genderRestriction from route's reservedFemaleSeats / reservedMaleSeats
    const fSet = new Set(r.reservedFemaleSeats || []);
    const mSet = new Set(r.reservedMaleSeats || []);
    const hydratedDecks = cloneDecks(m.seatLayoutTemplate.decks).map((deck) => ({
      ...deck,
      rows: deck.rows.map((row) => ({
        ...row,
        seats: row.seats.map((seat) => ({
          ...seat,
          genderRestriction: fSet.has(seat.id)
            ? ('female' as const)
            : mSet.has(seat.id)
            ? ('male' as const)
            : seat.genderRestriction || 'none',
        })),
      })),
    }));

    setDecks(hydratedDecks);
    setActiveDeckIdx(0);
    setOccupiedSetState(new Set(occupancyByTrip[r.tripId] || r.initialOccupiedSeats));
    setInspectedCell(null);
    setSavedFeedback('');
    setFormError('');
  };

  const handleStartNewBus = (template: 'non_ac_seater' | 'ac_sleeper' | 'hybrid') => {
    setIsCreatingNew(true);
    setSelectedEditRouteId('');
    setSavedFeedback('');
    setFormError('');
    setInspectedCell(null);

    if (template === 'non_ac_seater') {
      setBusName('Gujarat Express 2+2 Non-AC Pushback');
      setOperatorName('Verdant State & Private Fleet');
      setLicensePlate('GJ-01-BX-4820');
      setTagline('Comfortable 2+2 non-sleeper pushback seats with 5-seat rear bench & entry door gap');
      setImageUrl(SAMPLE_PHOTOS[4].url);
      setAcType('Non-AC');
      setCoachStyle('Seater');
      setFuelType('BS-VI Clean Diesel');
      setLengthMeters(12.0);
      setAmenities(['Non-AC Fan & Vent', 'Pushback Seats', 'Charging Point', 'Live GPS', 'CCTV']);
      setRouteCode('VC-704');
      setOrigin('Ahmedabad');
      setDestination('Surat');
      setDepartureTime('08:15 AM');
      setArrivalTime('01:30 PM');
      setDurationMinutes(315);
      setDistanceKm(265);
      setBasePrice(480);
      setBoardingStopName('Ahmedabad Geeta Mandir Terminal');
      setDroppingStopName('Surat Central GSRTC Hub');
      setHasDoorGapRow1(true);
      setHasBackBench(true);
      const rows = buildDeckRowsFromPreset('2+2_seater', 'L', 9, {
        hasBackBench: true,
        doorGapRow1: true,
      });
      // Seed realistic female & male reserved seats matching user's example layout
      if (rows[3]?.seats[1]) rows[3].seats[1].genderRestriction = 'female';
      if (rows[3]?.seats[3]) rows[3].seats[3].genderRestriction = 'female';
      if (rows[4]?.seats[0]) rows[4].seats[0].genderRestriction = 'female';
      if (rows[4]?.seats[1]) rows[4].seats[1].genderRestriction = 'female';
      if (rows[2]?.seats[3]) rows[2].seats[3].genderRestriction = 'male';
      setDecks([
        {
          deckName: 'Main Deck',
          deckSubtitle: '2+2 Non-AC Pushback + 5-Bench Rear',
          rows,
        },
      ]);
      setActiveDeckIdx(0);
      setOccupiedSetState(new Set(['L1D', 'L2A', 'L2B', 'L2D', 'L3A', 'L3B', 'L3C', 'L3D', 'L4A', 'L4D']));
    } else if (template === 'ac_sleeper') {
      setBusName('Royal Deccan 2+1 AC Sleeper');
      setOperatorName('Verdant Partner Coach');
      setLicensePlate('KA-05-AC-9910');
      setTagline('Full 2+1 AC sleeper berths across Lower & Upper decks with privacy curtains');
      setImageUrl(SAMPLE_PHOTOS[0].url);
      setAcType('AC');
      setCoachStyle('Sleeper');
      setFuelType('BS-VI Clean Diesel');
      setLengthMeters(15.0);
      setAmenities(['AC', 'Sleeper Berths', 'Charging Point', 'Wi-Fi 6', 'Blanket & Pillow', 'Live GPS']);
      setRouteCode('VC-808');
      setOrigin('Pune');
      setDestination('Bengaluru');
      setDepartureTime('08:30 PM');
      setArrivalTime('10:00 AM');
      setDurationMinutes(810);
      setDistanceKm(840);
      setBasePrice(1490);
      setBoardingStopName('Pune Wakad Hinjewadi Flyover');
      setDroppingStopName('Bengaluru Majestic Terminal');
      setHasDoorGapRow1(false);
      setHasBackBench(false);
      setDecks([
        {
          deckName: 'Lower Deck',
          deckSubtitle: '2+1 Lower AC Sleeper Berths',
          rows: buildDeckRowsFromPreset('2+1_sleeper', 'L', 5),
        },
        {
          deckName: 'Upper Deck',
          deckSubtitle: '2+1 Upper AC Sleeper Berths',
          rows: buildDeckRowsFromPreset('2+1_sleeper', 'U', 5),
        },
      ]);
      setActiveDeckIdx(0);
      setOccupiedSetState(new Set(['L2', 'L3', 'U4', 'U5']));
    } else {
      setBusName('Malwa Express AC Hybrid Seater + Sleeper');
      setOperatorName('Verdant Partner Coach');
      setLicensePlate('MP-09-HY-3201');
      setTagline('Lower deck 2+2 pushback seats paired with Upper deck 2+1 sleeper berths');
      setImageUrl(SAMPLE_PHOTOS[2].url);
      setAcType('AC');
      setCoachStyle('Seater + Sleeper');
      setFuelType('BS-VI Clean Diesel');
      setLengthMeters(13.5);
      setAmenities(['AC', 'Sleeper Berths', 'Pushback Seats', 'Charging Point', 'Reading Light', 'Live GPS']);
      setRouteCode('VC-905');
      setOrigin('Indore');
      setDestination('Mumbai');
      setDepartureTime('09:00 PM');
      setArrivalTime('07:30 AM');
      setDurationMinutes(630);
      setDistanceKm(585);
      setBasePrice(850);
      setBoardingStopName('Indore Sarwate Bus Stand');
      setDroppingStopName('Mumbai Borivali National Park');
      setHasDoorGapRow1(false);
      setHasBackBench(true);
      setDecks([
        {
          deckName: 'Lower Deck',
          deckSubtitle: '2+2 Lower AC Seaters',
          rows: buildDeckRowsFromPreset('2+2_seater', 'S', 6, { hasBackBench: true }),
        },
        {
          deckName: 'Upper Deck',
          deckSubtitle: '2+1 Upper AC Sleepers',
          rows: buildDeckRowsFromPreset('2+1_sleeper', 'U', 5),
        },
      ]);
      setActiveDeckIdx(0);
      setOccupiedSetState(new Set(['S2B', 'U2', 'U3']));
    }
  };

  const handlePhotoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await resizeImageDataUrl(file);
      setImageUrl(dataUrl);
      setFormError('');
    } catch {
      setFormError('Could not process the selected bus photo. Try a PNG or JPG image.');
    }
  };

  const toggleAmenity = (label: string) => {
    setAmenities((prev) =>
      prev.includes(label) ? prev.filter((a) => a !== label) : [...prev, label],
    );
  };

  const handleAddCustomAmenity = () => {
    const clean = customAmenity.trim();
    if (!clean) return;
    if (!amenities.includes(clean)) {
      setAmenities((prev) => [...prev, clean]);
    }
    setCustomAmenity('');
  };

  const activeDeck = decks[activeDeckIdx] || decks[0];

  const handleDeckCountChange = (targetCount: 1 | 2) => {
    if (targetCount === decks.length) return;
    setInspectedCell(null);
    if (targetCount === 1) {
      setDecks((prev) => [{ ...prev[0], deckName: 'Main Deck' }]);
      setActiveDeckIdx(0);
    } else {
      const lower = { ...decks[0], deckName: 'Lower Deck' as const };
      const upper: DeckLayout = {
        deckName: 'Upper Deck',
        deckSubtitle: '2+1 Upper Sleeper Berths',
        rows: buildDeckRowsFromPreset('2+1_sleeper', 'U', 5),
      };
      setDecks([lower, upper]);
    }
  };

  const handleApplyDeckPreset = (preset: DeckPresetId) => {
    const prefix = activeDeckIdx === 0 ? 'L' : 'U';
    const defaultRows = preset === '2+1_sleeper' || preset === '1+1_sleeper' ? 5 : 8;
    const subtitleMap: Record<DeckPresetId, string> = {
      '2+1_sleeper': `2+1 ${acType} Sleeper Berths`,
      '2+2_seater': `2+2 ${acType} Pushback Seater`,
      '2+1_semi_sleeper': `2+1 ${acType} Semi-Sleeper`,
      '1+1_sleeper': `1+1 ${acType} Luxury Cabin Berths`,
    };
    const nextRows = buildDeckRowsFromPreset(preset, prefix, defaultRows, {
      hasBackBench: preset === '2+2_seater' ? hasBackBench : false,
      doorGapRow1: preset === '2+2_seater' ? hasDoorGapRow1 : false,
    });
    setDecks((prev) =>
      prev.map((d, idx) =>
        idx === activeDeckIdx ? { ...d, deckSubtitle: subtitleMap[preset], rows: nextRows } : d,
      ),
    );
    setInspectedCell(null);
  };

  const handleAddRow = () => {
    setDecks((prev) =>
      prev.map((deck, idx) => {
        if (idx !== activeDeckIdx) return deck;
        const lastRow = deck.rows[deck.rows.length - 1];
        const nextRowNum = deck.rows.length + 1;
        const prefix = activeDeckIdx === 0 ? 'L' : 'U';
        const isSleeperDeck = lastRow?.seats.some((s) => isSleeperSeatType(s.type));
        const newSeats: SeatNode[] = isSleeperDeck
          ? [
              { id: `${prefix}${nextRowNum}A-tmp`, number: `${prefix}X1`, type: 'sleeper_single', genderRestriction: 'none', priceMultiplier: 1.1 },
              { id: `${prefix}-cor-${nextRowNum}`, type: 'corridor' },
              { id: `${prefix}${nextRowNum}B-tmp`, number: `${prefix}X2`, type: 'sleeper_double', genderRestriction: 'none', priceMultiplier: 1.0 },
              { id: `${prefix}${nextRowNum}C-tmp`, number: `${prefix}X3`, type: 'sleeper_double', genderRestriction: 'none', priceMultiplier: 1.0 },
            ]
          : [
              { id: `${prefix}${nextRowNum}A`, number: `${prefix}${nextRowNum}A`, type: 'window', genderRestriction: 'none', priceMultiplier: 1 },
              { id: `${prefix}${nextRowNum}B`, number: `${prefix}${nextRowNum}B`, type: 'aisle', genderRestriction: 'none', priceMultiplier: 1 },
              { id: `${prefix}-cor-${nextRowNum}`, type: 'corridor' },
              { id: `${prefix}${nextRowNum}C`, number: `${prefix}${nextRowNum}C`, type: 'aisle', genderRestriction: 'none', priceMultiplier: 1 },
              { id: `${prefix}${nextRowNum}D`, number: `${prefix}${nextRowNum}D`, type: 'window', genderRestriction: 'none', priceMultiplier: 1 },
            ];
        const updatedRows = autoRenumberDeckRows(
          [...deck.rows, { rowNumber: nextRowNum, seats: newSeats }],
          prefix,
        );
        return { ...deck, rows: updatedRows };
      }),
    );
  };

  const handleRemoveLastRow = () => {
    setDecks((prev) =>
      prev.map((deck, idx) => {
        if (idx !== activeDeckIdx || deck.rows.length <= 2) return deck;
        const prefix = activeDeckIdx === 0 ? 'L' : 'U';
        const trimmed = deck.rows.slice(0, -1);
        return { ...deck, rows: autoRenumberDeckRows(trimmed, prefix) };
      }),
    );
    setInspectedCell(null);
  };

  const handleAutoRenumber = () => {
    const prefix = activeDeckIdx === 0 ? 'L' : 'U';
    setDecks((prev) =>
      prev.map((deck, idx) =>
        idx === activeDeckIdx ? { ...deck, rows: autoRenumberDeckRows(deck.rows, prefix) } : deck,
      ),
    );
  };

  const updateSeatAt = (
    deckIdx: number,
    rowIdx: number,
    seatIdx: number,
    updater: (seat: SeatNode) => SeatNode,
  ) => {
    setDecks((prev) =>
      prev.map((deck, dI) => {
        if (dI !== deckIdx) return deck;
        return {
          ...deck,
          rows: deck.rows.map((row, rI) => {
            if (rI !== rowIdx) return row;
            return {
              ...row,
              seats: row.seats.map((seat, sI) => (sI === seatIdx ? updater(seat) : seat)),
            };
          }),
        };
      }),
    );
  };

  const handleCellClickInEditor = (rowIdx: number, seatIdx: number, seat: SeatNode) => {
    if (seat.type === 'corridor') return;

    if (brush === 'inspect') {
      setInspectedCell({ deckIdx: activeDeckIdx, rowIdx, seatIdx });
      return;
    }

    const prefix = activeDeckIdx === 0 ? 'L' : 'U';
    const fallbackLabel = seat.number || `${prefix}${rowIdx + 1}S${seatIdx + 1}`;

    if (brush === 'empty') {
      updateSeatAt(activeDeckIdx, rowIdx, seatIdx, (s) =>
        s.type === 'empty'
          ? { id: fallbackLabel, number: fallbackLabel, type: 'window', genderRestriction: 'none', priceMultiplier: 1 }
          : { id: `${prefix}-gap-${rowIdx + 1}-${seatIdx}`, type: 'empty', label: 'Door / Space' },
      );
      return;
    }

    if (brush === 'sleeper_single' || brush === 'sleeper_double') {
      updateSeatAt(activeDeckIdx, rowIdx, seatIdx, (s) => ({
        ...s,
        id: s.number || fallbackLabel,
        number: s.number || fallbackLabel,
        type: brush,
        priceMultiplier: brush === 'sleeper_single' ? 1.12 : 1.0,
      }));
      return;
    }

    if (brush === 'seater') {
      updateSeatAt(activeDeckIdx, rowIdx, seatIdx, (s) => ({
        ...s,
        id: s.number || fallbackLabel,
        number: s.number || fallbackLabel,
        type: seatIdx === 0 || seatIdx >= 3 ? 'window' : 'aisle',
        priceMultiplier: 1.0,
      }));
      return;
    }

    if (brush === 'female' || brush === 'male' || brush === 'general') {
      const nextGender: SeatGenderRestriction = brush === 'general' ? 'none' : brush;
      updateSeatAt(activeDeckIdx, rowIdx, seatIdx, (s) => ({
        ...s,
        genderRestriction: nextGender,
      }));
      return;
    }

    if (brush === 'occupied' && seat.number) {
      setOccupiedSetState((prev) => {
        const next = new Set(prev);
        if (next.has(seat.id)) next.delete(seat.id);
        else next.add(seat.id);
        return next;
      });
    }
  };

  const inspectedSeat: SeatNode | null = useMemo(() => {
    if (!inspectedCell) return null;
    return (
      decks[inspectedCell.deckIdx]?.rows[inspectedCell.rowIdx]?.seats[inspectedCell.seatIdx] ||
      null
    );
  }, [decks, inspectedCell]);

  const layoutSummary = useMemo(() => {
    let sleepers = 0;
    let seaters = 0;
    let female = 0;
    let male = 0;
    for (const d of decks) {
      for (const r of d.rows) {
        for (const s of r.seats) {
          if (isNonBookableNode(s.type) || !s.number) continue;
          if (isSleeperSeatType(s.type)) sleepers += 1;
          else seaters += 1;
          if (s.genderRestriction === 'female') female += 1;
          if (s.genderRestriction === 'male') male += 1;
        }
      }
    }
    return {
      total: sleepers + seaters,
      sleepers,
      seaters,
      female,
      male,
      occupied: occupiedSetState.size,
    };
  }, [decks, occupiedSetState]);

  const handleSavePublish = (previewAfterSave = false) => {
    setFormError('');
    if (busName.trim().length < 3) {
      setFormError('Enter a Bus Name (at least 3 characters).');
      return;
    }
    if (origin.trim().length < 2 || destination.trim().length < 2) {
      setFormError('Enter valid Origin and Destination cities.');
      return;
    }
    if (layoutSummary.total === 0) {
      setFormError('Add at least one bookable seat or sleeper berth in the berth map.');
      return;
    }

    const totalSeats = countBookableSeatsInDecks(decks);
    const { femaleSeats, maleSeats } = extractGenderReservedSeatIds(decks);
    const existingRoute = !isCreatingNew
      ? routes.find((r) => r.id === selectedEditRouteId)
      : undefined;

    const cleanSlug = routeCode
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-|-$/g, '') || `bus-${Date.now()}`;

    const modelId = existingRoute?.busModelId || `custom-${cleanSlug}-${Date.now().toString().slice(-4)}`;
    const routeId = existingRoute?.id || `route-${cleanSlug}-${Date.now().toString().slice(-4)}`;
    const tripId = existingRoute?.tripId || `TRIP-${cleanSlug.toUpperCase()}-${Date.now().toString().slice(-4)}`;

    const originMeta = getIndianCityMeta(origin);
    const destMeta = getIndianCityMeta(destination);
    const midLat = Number(((originMeta.lat + destMeta.lat) / 2).toFixed(4));
    const midLng = Number(((originMeta.lng + destMeta.lng) / 2).toFixed(4));

    const stops =
      existingRoute &&
      existingRoute.origin === origin.trim() &&
      existingRoute.destination === destination.trim()
        ? existingRoute.stops.map((st, idx, arr) => {
            if (idx === 0) return { ...st, name: boardingStopName.trim() || st.name };
            if (idx === arr.length - 1) return { ...st, name: droppingStopName.trim() || st.name };
            return st;
          })
        : [
            {
              id: `st-${routeId}-1`,
              name: boardingStopName.trim() || `${origin.trim()} Central Bus Stand`,
              code: `${originMeta.code}-1`,
              lat: originMeta.lat,
              lng: originMeta.lng,
              etaOffsetMinutes: 0,
              landmark: 'Main Boarding Gate',
            },
            {
              id: `st-${routeId}-mid`,
              name: `${origin.trim()}–${destination.trim()} Highway Stop`,
              code: 'HWY-M',
              lat: midLat,
              lng: midLng,
              etaOffsetMinutes: Math.round(durationMinutes / 2),
              landmark: 'Midway Food Plaza',
            },
            {
              id: `st-${routeId}-2`,
              name: droppingStopName.trim() || `${destination.trim()} Terminus`,
              code: `${destMeta.code}-1`,
              lat: destMeta.lat,
              lng: destMeta.lng,
              etaOffsetMinutes: durationMinutes,
              landmark: 'Arrival Bay',
            },
          ];

    const categoryLabel = `${acType} ${coachStyle}`;
    const indianStyleLabel = `${acType} ${coachStyle} (${totalSeats} ${
      layoutSummary.sleepers > 0 && layoutSummary.seaters === 0
        ? 'Berths'
        : layoutSummary.sleepers > 0
        ? 'Seats/Berths'
        : 'Seats'
    } · ${decks.length} Deck${decks.length > 1 ? 's' : ''})`;

    const prevModel = existingRoute ? modelsById[existingRoute.busModelId] : undefined;

    const newModel: BusModel = {
      id: modelId,
      name: busName.trim(),
      shortName: busName.trim().slice(0, 24),
      category: categoryLabel,
      indianStyleTag: indianStyleLabel,
      acType,
      coachStyle,
      isCustom: true,
      operatorName: operatorName.trim() || 'Verdant Partner Coach',
      tagline: tagline.trim() || `${categoryLabel} operating ${origin.trim()} to ${destination.trim()}`,
      imageUrl: imageUrl.trim() || SAMPLE_PHOTOS[0].url,
      amenities: amenities.length > 0 ? amenities : [acType, coachStyle, 'Live GPS'],
      seatPitchInches: coachStyle === 'Sleeper' ? 74 : 35,
      seatReclineDegrees: coachStyle === 'Sleeper' ? 180 : 135,
      githubRepo: prevModel?.githubRepo || 'Mindinventory/react-native-bus-seat-layout',
      gtfsSpec: {
        fleetId: prevModel?.gtfsSpec.fleetId || `IN-${cleanSlug.toUpperCase()}`,
        manufacturer: prevModel?.gtfsSpec.manufacturer || 'Custom Coach Builder',
        model: busName.trim().slice(0, 32),
        year: 2026,
        lengthMeters: Number(lengthMeters) || 12,
        articulations: 0,
        seatedCapacity: totalSeats,
        standingCapacity: 0,
        wheelchairCapacity: 1,
        bicycleCapacity: 2,
        fuelType,
        euroEmissionStandard:
          fuelType === 'Zero-Emission Electric' ? 'Zero Tailpipe EV' : 'BS-VI OBD-2',
        gtfsRouteType: 702,
        gtfsRouteTypeLabel: `${categoryLabel} (702)`,
        licensePlate: licensePlate.trim() || 'IN-01-VC-2026',
        openSourceSchemaSource: 'Verdant Owner Studio + Mindinventory/react-native-bus-seat-layout',
      },
      seatLayoutTemplate: {
        schemaStandard: 'indian-bus-seat-layout/v2',
        busCode: `${cleanSlug.toUpperCase()}-CUSTOM`,
        layoutType: `${acType.toLowerCase()}_${coachStyle.toLowerCase().replace(/[^a-z]+/g, '_')}`,
        drivingSide: 'RHD',
        totalSeats,
        decks: cloneDecks(decks),
      },
    };

    const newRoute: BusRoute = {
      id: routeId,
      tripId,
      routeCode: routeCode.trim().toUpperCase() || 'VC-701',
      origin: origin.trim(),
      originCode: originMeta.code,
      destination: destination.trim(),
      destinationCode: destMeta.code,
      departureTime: departureTime.trim() || '09:00 PM',
      arrivalTime: arrivalTime.trim() || '06:00 AM',
      departureOffsetMinutes: existingRoute?.departureOffsetMinutes ?? 65,
      durationMinutes: Math.max(30, Number(durationMinutes) || 300),
      distanceKm: Math.max(20, Number(distanceKm) || 250),
      basePrice: Math.max(100, Number(basePrice) || 480),
      busModelId: modelId,
      stops,
      initialOccupiedSeats: Array.from(occupiedSetState),
      reservedFemaleSeats: femaleSeats,
      reservedMaleSeats: maleSeats,
      co2SavedKg: existingRoute?.co2SavedKg ?? 24.5,
      liveProgressPct: existingRoute?.liveProgressPct ?? 35,
      liveSpeedKmh: existingRoute?.liveSpeedKmh ?? 80,
      statusLabel: existingRoute?.statusLabel ?? 'On Time',
      isCustom: existingRoute ? existingRoute.isCustom : true,
    };

    onSaveBusAndRoute({
      model: newModel,
      route: newRoute,
      occupiedSeats: Array.from(occupiedSetState),
    });

    setIsCreatingNew(false);
    setSelectedEditRouteId(newRoute.id);
    setSavedFeedback(`Saved ${newRoute.routeCode} (${newModel.name}) · ${totalSeats} seats/berths live.`);

    if (previewAfterSave) {
      onPreviewBookingModal(newRoute);
    }
  };

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-6">
      {/* Studio Header */}
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-4 pb-6 border-b border-emerald-100">
        <div>
          <p className="text-xs font-semibold text-emerald-700">
            Bus Owner &amp; Admin Configuration Portal
          </p>
          <h1 className="mt-1 text-2xl sm:text-3xl font-bold text-slate-900">
            Bus Photo, Coach Specs &amp; Berth Map Studio
          </h1>
          <p className="mt-1 text-sm text-slate-600 max-w-3xl">
            Add your own bus with a custom photo, toggle AC / Non-AC and Sleeper / Seater formats, reserve Ladies or Male berths, set per-berth INR pricing, and publish live to passengers.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => handleStartNewBus('non_ac_seater')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>New Non-AC Seater</span>
          </button>
          <button
            type="button"
            onClick={() => handleStartNewBus('ac_sleeper')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>New AC Sleeper</span>
          </button>
          <button
            type="button"
            onClick={() => handleStartNewBus('hybrid')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors whitespace-nowrap"
          >
            <Plus className="w-3.5 h-3.5" aria-hidden="true" />
            <span>New Hybrid</span>
          </button>
          <button
            type="button"
            onClick={onResetDefaults}
            className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-slate-600 hover:text-slate-900 border border-slate-200 rounded-lg transition-colors whitespace-nowrap"
          >
            <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Reset Fleet</span>
          </button>
        </div>
      </div>

      {/* Existing Bus Selector + Status Banner */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 bg-emerald-50/40 border border-emerald-100 rounded-xl">
        <div className="flex flex-wrap items-center gap-3">
          <label htmlFor="studio-bus-select" className="text-xs font-semibold text-slate-700">
            {isCreatingNew ? 'Creating Brand-New Bus:' : 'Editing Live Bus:'}
          </label>
          <select
            id="studio-bus-select"
            value={isCreatingNew ? '__new__' : selectedEditRouteId}
            onChange={(e) => {
              if (e.target.value !== '__new__') {
                loadExistingRouteIntoStudio(e.target.value);
              }
            }}
            className="h-9 px-3 text-xs font-semibold text-slate-900 bg-white border border-emerald-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
          >
            {isCreatingNew && (
              <option value="__new__">Unsaved New Bus ({routeCode} · {origin} → {destination})</option>
            )}
            {routes.map((r) => {
              const m = modelsById[r.busModelId];
              return (
                <option key={r.id} value={r.id}>
                  {r.routeCode} · {r.origin} → {r.destination} ({m?.shortName || r.busModelId})
                </option>
              );
            })}
          </select>

          {!isCreatingNew && routes.find((r) => r.id === selectedEditRouteId)?.isCustom && (
            <button
              type="button"
              onClick={() => {
                onDeleteCustomRoute(selectedEditRouteId);
                if (routes[0] && routes[0].id !== selectedEditRouteId) {
                  loadExistingRouteIntoStudio(routes[0].id);
                }
              }}
              className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-red-700 bg-white border border-red-200 hover:bg-red-50 rounded-lg transition-colors"
            >
              <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
              <span>Remove Bus</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={() => handleSavePublish(true)}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-semibold text-emerald-800 bg-white border border-emerald-300 hover:bg-emerald-50 rounded-lg transition-colors whitespace-nowrap"
          >
            <Eye className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Save &amp; Preview Map</span>
          </button>
          <button
            type="button"
            onClick={() => handleSavePublish(false)}
            className="inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-emerald-700 hover:bg-emerald-800 rounded-lg transition-colors whitespace-nowrap shadow-xs"
          >
            <Save className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Save &amp; Publish Bus</span>
          </button>
        </div>
      </div>

      {savedFeedback && (
        <div className="p-3.5 rounded-xl bg-emerald-50 border border-emerald-300 flex items-center gap-2.5 text-xs font-semibold text-emerald-900">
          <CheckCircle2 className="w-4 h-4 text-emerald-700 shrink-0" aria-hidden="true" />
          <span>{savedFeedback}</span>
        </div>
      )}

      {formError && (
        <div className="p-3.5 rounded-xl bg-red-50 border border-red-200 text-xs font-medium text-red-700">
          {formError}
        </div>
      )}

      {/* Main 3-Column Studio Workspace */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
        {/* Column 1: Photo, AC/Non-AC, Coach Details & Route */}
        <div className="lg:col-span-4 space-y-5">
          {/* Bus Photo Upload Card */}
          <section className="border border-slate-200 rounded-2xl p-4 bg-white space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-bold text-slate-900">1. Bus Photo &amp; Identity</h2>
              <button
                type="button"
                onClick={() => fileInputRef.current?.click()}
                className="inline-flex items-center gap-1.5 px-2.5 py-1.5 text-xs font-semibold text-emerald-800 bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 rounded-lg transition-colors"
              >
                <Upload className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Upload Photo</span>
              </button>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/*"
                onChange={handlePhotoUpload}
                className="hidden"
                aria-label="Upload bus photo"
              />
            </div>

            <div className="aspect-[16/10] rounded-xl overflow-hidden border border-slate-200 bg-slate-100">
              <img
                src={imageUrl}
                alt={busName || 'Uploaded Bus Preview'}
                className="w-full h-full object-cover"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              {SAMPLE_PHOTOS.map((sample) => (
                <button
                  key={sample.url}
                  type="button"
                  onClick={() => setImageUrl(sample.url)}
                  title={sample.label}
                  className={`w-12 h-9 rounded-md overflow-hidden border-2 shrink-0 transition-all ${
                    imageUrl === sample.url ? 'border-emerald-700' : 'border-slate-200 opacity-75 hover:opacity-100'
                  }`}
                >
                  <img src={sample.url} alt={sample.label} className="w-full h-full object-cover" />
                </button>
              ))}
            </div>

            <div>
              <label htmlFor="studio-photo-url" className="block text-[11px] font-medium text-slate-600 mb-1">
                Or Paste Photo URL
              </label>
              <input
                id="studio-photo-url"
                type="text"
                value={imageUrl}
                onChange={(e) => setImageUrl(e.target.value)}
                placeholder="https://... or uploaded image"
                className="w-full h-9 px-2.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            {/* AC / Non-AC & Coach Style Selectors */}
            <div className="grid grid-cols-2 gap-3 pt-2 border-t border-slate-100">
              <div>
                <p className="text-[11px] font-medium text-slate-600 mb-1">Climate Control</p>
                <div className="grid grid-cols-2 gap-1 p-1 bg-slate-100 rounded-lg">
                  {(['AC', 'Non-AC'] as const).map((climate) => (
                    <button
                      key={climate}
                      type="button"
                      onClick={() => setAcType(climate)}
                      className={`py-1.5 text-xs font-semibold rounded-md transition-colors ${
                        acType === climate
                          ? 'bg-emerald-700 text-white shadow-xs'
                          : 'text-slate-600 hover:text-slate-900'
                      }`}
                    >
                      {climate}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label htmlFor="studio-coach-style" className="block text-[11px] font-medium text-slate-600 mb-1">
                  Coach Layout Style
                </label>
                <select
                  id="studio-coach-style"
                  value={coachStyle}
                  onChange={(e) => setCoachStyle(e.target.value as BusCoachStyle)}
                  className="w-full h-9 px-2.5 text-xs font-semibold text-slate-900 bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                >
                  <option value="Sleeper">Sleeper</option>
                  <option value="Seater">Non-Sleeper (Seater)</option>
                  <option value="Seater + Sleeper">Hybrid (Seater + Sleeper)</option>
                  <option value="Semi-Sleeper">Semi-Sleeper</option>
                </select>
              </div>
            </div>

            <div>
              <label htmlFor="studio-bus-name" className="block text-[11px] font-medium text-slate-600 mb-1">
                Bus Name / Model Title
              </label>
              <input
                id="studio-bus-name"
                type="text"
                value={busName}
                onChange={(e) => setBusName(e.target.value)}
                className="w-full h-9 px-2.5 text-xs font-medium border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="studio-operator" className="block text-[11px] font-medium text-slate-600 mb-1">
                  Travels / Operator
                </label>
                <input
                  id="studio-operator"
                  type="text"
                  value={operatorName}
                  onChange={(e) => setOperatorName(e.target.value)}
                  className="w-full h-9 px-2.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
              <div>
                <label htmlFor="studio-plate" className="block text-[11px] font-medium text-slate-600 mb-1">
                  RTO Number Plate
                </label>
                <input
                  id="studio-plate"
                  type="text"
                  value={licensePlate}
                  onChange={(e) => setLicensePlate(e.target.value)}
                  className="w-full h-9 px-2.5 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>

            <div>
              <label htmlFor="studio-tagline" className="block text-[11px] font-medium text-slate-600 mb-1">
                Coach Description
              </label>
              <textarea
                id="studio-tagline"
                rows={2}
                value={tagline}
                onChange={(e) => setTagline(e.target.value)}
                className="w-full p-2.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
              />
            </div>

            {/* Amenities Multi-toggle */}
            <div className="pt-2 border-t border-slate-100">
              <p className="text-[11px] font-semibold text-slate-700 mb-1.5">Bus Amenities</p>
              <div className="flex flex-wrap gap-1.5">
                {AMENITY_OPTIONS.map((item) => {
                  const active = amenities.includes(item);
                  return (
                    <button
                      key={item}
                      type="button"
                      onClick={() => toggleAmenity(item)}
                      className={`px-2 py-1 text-[11px] font-medium rounded-md border transition-colors ${
                        active
                          ? 'bg-emerald-700 border-emerald-800 text-white'
                          : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-emerald-300'
                      }`}
                    >
                      {item}
                    </button>
                  );
                })}
              </div>
              <div className="mt-2 flex gap-1.5">
                <input
                  type="text"
                  value={customAmenity}
                  onChange={(e) => setCustomAmenity(e.target.value)}
                  placeholder="Add custom amenity..."
                  className="flex-1 h-8 px-2.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
                <button
                  type="button"
                  onClick={handleAddCustomAmenity}
                  className="px-2.5 h-8 text-xs font-semibold text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg hover:bg-emerald-100"
                >
                  Add
                </button>
              </div>
            </div>
          </section>

          {/* Route & Fare Schedule Card */}
          <section className="border border-slate-200 rounded-2xl p-4 bg-white space-y-3">
            <h2 className="text-sm font-bold text-slate-900">2. Route, Timings &amp; Base Fare</h2>
            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="studio-origin" className="block text-[11px] font-medium text-slate-600 mb-1">
                  Origin City
                </label>
                <input
                  id="studio-origin"
                  list="indian-cities-list"
                  value={origin}
                  onChange={(e) => setOrigin(e.target.value)}
                  className="w-full h-9 px-2.5 text-xs font-medium border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
              <div>
                <label htmlFor="studio-destination" className="block text-[11px] font-medium text-slate-600 mb-1">
                  Destination City
                </label>
                <input
                  id="studio-destination"
                  list="indian-cities-list"
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  className="w-full h-9 px-2.5 text-xs font-medium border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
              <datalist id="indian-cities-list">
                {Object.keys(INDIAN_CITY_COORDS).map((city) => (
                  <option key={city} value={city} />
                ))}
              </datalist>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label htmlFor="studio-code" className="block text-[11px] font-medium text-slate-600 mb-1">
                  Bus Code
                </label>
                <input
                  id="studio-code"
                  type="text"
                  value={routeCode}
                  onChange={(e) => setRouteCode(e.target.value)}
                  className="w-full h-9 px-2 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
              <div>
                <label htmlFor="studio-dep" className="block text-[11px] font-medium text-slate-600 mb-1">
                  Departure
                </label>
                <input
                  id="studio-dep"
                  type="text"
                  value={departureTime}
                  onChange={(e) => setDepartureTime(e.target.value)}
                  className="w-full h-9 px-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
              <div>
                <label htmlFor="studio-arr" className="block text-[11px] font-medium text-slate-600 mb-1">
                  Arrival
                </label>
                <input
                  id="studio-arr"
                  type="text"
                  value={arrivalTime}
                  onChange={(e) => setArrivalTime(e.target.value)}
                  className="w-full h-9 px-2 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-3 gap-2">
              <div>
                <label htmlFor="studio-base-price" className="block text-[11px] font-medium text-slate-600 mb-1">
                  Base Fare (₹)
                </label>
                <input
                  id="studio-base-price"
                  type="number"
                  min={50}
                  value={basePrice}
                  onChange={(e) => setBasePrice(Number(e.target.value))}
                  className="w-full h-9 px-2 text-xs font-mono font-semibold border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
              <div>
                <label htmlFor="studio-duration" className="block text-[11px] font-medium text-slate-600 mb-1">
                  Duration (min)
                </label>
                <input
                  id="studio-duration"
                  type="number"
                  min={30}
                  value={durationMinutes}
                  onChange={(e) => setDurationMinutes(Number(e.target.value))}
                  className="w-full h-9 px-2 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
              <div>
                <label htmlFor="studio-distance" className="block text-[11px] font-medium text-slate-600 mb-1">
                  Distance (km)
                </label>
                <input
                  id="studio-distance"
                  type="number"
                  min={10}
                  value={distanceKm}
                  onChange={(e) => setDistanceKm(Number(e.target.value))}
                  className="w-full h-9 px-2 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-2.5">
              <div>
                <label htmlFor="studio-boarding" className="block text-[11px] font-medium text-slate-600 mb-1">
                  Main Boarding Point
                </label>
                <input
                  id="studio-boarding"
                  type="text"
                  value={boardingStopName}
                  onChange={(e) => setBoardingStopName(e.target.value)}
                  className="w-full h-9 px-2.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
              <div>
                <label htmlFor="studio-dropping" className="block text-[11px] font-medium text-slate-600 mb-1">
                  Main Dropping Point
                </label>
                <input
                  id="studio-dropping"
                  type="text"
                  value={droppingStopName}
                  onChange={(e) => setDroppingStopName(e.target.value)}
                  className="w-full h-9 px-2.5 text-xs border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                />
              </div>
            </div>
          </section>
        </div>

        {/* Column 2: Interactive Visual Berth & Seat Map Editor */}
        <section className="lg:col-span-5 border border-emerald-200 rounded-2xl p-4 sm:p-5 bg-emerald-50/35 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-emerald-100">
            <div>
              <h2 className="text-sm font-bold text-slate-900">
                3. Visual Berth &amp; Seat Map Editor
              </h2>
              <p className="text-xs text-slate-600">
                Toggle 1 or 2 decks, switch Sleeper vs Non-Sleeper presets, and click any cell to customize.
              </p>
            </div>

            {/* Deck count switcher (1 Deck vs 2 Decks) */}
            <div className="flex items-center gap-1 p-1 bg-white border border-emerald-200 rounded-lg">
              <button
                type="button"
                onClick={() => handleDeckCountChange(1)}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
                  decks.length === 1
                    ? 'bg-emerald-700 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                1 Deck
              </button>
              <button
                type="button"
                onClick={() => handleDeckCountChange(2)}
                className={`px-2.5 py-1 text-xs font-semibold rounded-md transition-colors ${
                  decks.length === 2
                    ? 'bg-emerald-700 text-white'
                    : 'text-slate-600 hover:text-slate-900'
                }`}
              >
                2 Decks
              </button>
            </div>
          </div>

          {/* Active Deck Tabs + Preset Layout Buttons */}
          <div className="space-y-2.5">
            {decks.length > 1 && (
              <div className="flex items-center gap-1.5">
                {decks.map((d, idx) => (
                  <button
                    key={d.deckName}
                    type="button"
                    onClick={() => {
                      setActiveDeckIdx(idx);
                      setInspectedCell(null);
                    }}
                    className={`px-3 py-1.5 text-xs font-semibold rounded-lg border transition-colors ${
                      activeDeckIdx === idx
                        ? 'bg-white border-emerald-600 text-emerald-900 shadow-xs'
                        : 'bg-emerald-100/50 border-transparent text-emerald-900/70 hover:bg-white'
                    }`}
                  >
                    {d.deckName} ({d.rows.length} rows)
                  </button>
                ))}
              </div>
            )}

            <div className="flex flex-wrap items-center gap-1.5">
              {(
                [
                  { id: '2+1_sleeper', label: '2+1 Sleeper' },
                  { id: '2+2_seater', label: '2+2 Pushback' },
                  { id: '2+1_semi_sleeper', label: '2+1 Semi-Sleeper' },
                  { id: '1+1_sleeper', label: '1+1 Sleeper' },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => handleApplyDeckPreset(preset.id)}
                  className="px-2.5 py-1 text-[11px] font-semibold text-emerald-800 bg-white border border-emerald-200 hover:bg-emerald-50 rounded-md transition-colors"
                >
                  {preset.label}
                </button>
              ))}
            </div>

            {/* Row & Structural Controls */}
            <div className="flex flex-wrap items-center gap-2 text-[11px]">
              <button
                type="button"
                onClick={handleAddRow}
                className="inline-flex items-center gap-1 px-2.5 py-1 font-semibold bg-white border border-slate-200 hover:border-emerald-400 rounded-md text-slate-700"
              >
                <Plus className="w-3 h-3" /> Add Row
              </button>
              <button
                type="button"
                onClick={handleRemoveLastRow}
                className="inline-flex items-center gap-1 px-2.5 py-1 font-semibold bg-white border border-slate-200 hover:border-red-300 rounded-md text-slate-700"
              >
                <Minus className="w-3 h-3" /> Remove Row
              </button>
              <button
                type="button"
                onClick={handleAutoRenumber}
                className="inline-flex items-center gap-1 px-2.5 py-1 font-semibold bg-white border border-slate-200 hover:border-emerald-400 rounded-md text-slate-700"
              >
                <Wand2 className="w-3 h-3" /> Auto-Number
              </button>
              <label className="inline-flex items-center gap-1.5 px-2 py-1 bg-white border border-slate-200 rounded-md text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hasBackBench}
                  onChange={(e) => setHasBackBench(e.target.checked)}
                  className="accent-emerald-700"
                />
                <span>5-Seat Rear Bench</span>
              </label>
              <label className="inline-flex items-center gap-1.5 px-2 py-1 bg-white border border-slate-200 rounded-md text-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={hasDoorGapRow1}
                  onChange={(e) => setHasDoorGapRow1(e.target.checked)}
                  className="accent-emerald-700"
                />
                <span>Row 1 Door Gap</span>
              </label>
            </div>
          </div>

          {/* Click Paint Tool Palette */}
          <div className="p-2.5 bg-white border border-emerald-200 rounded-xl space-y-1.5">
            <p className="text-[11px] font-semibold text-slate-700">
              Click Tool (Select a tool, then click any berth/seat below):
            </p>
            <div className="flex flex-wrap gap-1">
              {(
                [
                  { id: 'inspect', label: 'Inspect / Edit' },
                  { id: 'sleeper_single', label: 'Single Berth' },
                  { id: 'sleeper_double', label: 'Double Berth' },
                  { id: 'seater', label: 'Pushback Seat' },
                  { id: 'female', label: 'For Female' },
                  { id: 'male', label: 'For Male' },
                  { id: 'general', label: 'Clear Gender' },
                  { id: 'occupied', label: 'Booked / Block' },
                  { id: 'empty', label: 'Door / Gap' },
                ] as const
              ).map((tool) => (
                <button
                  key={tool.id}
                  type="button"
                  onClick={() => setBrush(tool.id)}
                  className={`px-2 py-1 text-[11px] font-semibold rounded-md border transition-colors ${
                    brush === tool.id
                      ? 'bg-emerald-700 border-emerald-800 text-white'
                      : 'bg-slate-50 border-slate-200 text-slate-700 hover:bg-emerald-50'
                  }`}
                >
                  {tool.label}
                </button>
              ))}
            </div>
          </div>

          {/* Interactive RHD Bus Chassis Canvas */}
          <div className="bg-white border-2 border-emerald-200 rounded-2xl p-4 shadow-xs">
            <div className="flex items-center justify-between pb-3 mb-3.5 border-b border-dashed border-emerald-200 text-[11px] text-slate-600">
              <span className="font-mono font-semibold text-slate-700">
                {activeDeck.deckName} · {acType}
              </span>
              <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md bg-emerald-50 border border-emerald-200 font-semibold text-emerald-900">
                <span>Driver (RHD)</span>
              </span>
            </div>

            <div className="space-y-2.5" data-testid="studio-seat-grid">
              {activeDeck.rows.map((row, rowIdx) => (
                <div key={row.rowNumber} className="flex items-center justify-center gap-1.5 sm:gap-2">
                  {row.seats.map((seat, seatIdx) => {
                    if (seat.type === 'corridor') {
                      return (
                        <div
                          key={`${row.rowNumber}-${seatIdx}`}
                          className="w-5 sm:w-6 shrink-0 flex items-center justify-center"
                          aria-hidden="true"
                        >
                          <span className="w-px h-6 bg-slate-200" />
                        </div>
                      );
                    }

                    const isSelectedForEdit =
                      inspectedCell?.deckIdx === activeDeckIdx &&
                      inspectedCell?.rowIdx === rowIdx &&
                      inspectedCell?.seatIdx === seatIdx;

                    if (seat.type === 'empty') {
                      return (
                        <button
                          key={seat.id}
                          type="button"
                          onClick={() => handleCellClickInEditor(rowIdx, seatIdx, seat)}
                          title="Empty Door Space — click to restore seat"
                          className={`w-11 sm:w-12 h-12 rounded-xl border border-dashed text-[10px] font-mono flex items-center justify-center transition-colors ${
                            isSelectedForEdit
                              ? 'border-emerald-700 bg-emerald-50 text-emerald-800'
                              : 'border-slate-300 bg-slate-50/50 text-slate-400 hover:border-emerald-400'
                          }`}
                        >
                          Gap
                        </button>
                      );
                    }

                    const isSleeper = isSleeperSeatType(seat.type);
                    const isOccupied = occupiedSetState.has(seat.id);
                    const price = calculateSeatPrice(
                      basePrice,
                      seat.priceMultiplier ?? 1,
                      seat.customPrice,
                    );
                    const isFemale = seat.genderRestriction === 'female';
                    const isMale = seat.genderRestriction === 'male';

                    return (
                      <button
                        key={seat.id}
                        type="button"
                        onClick={() => handleCellClickInEditor(rowIdx, seatIdx, seat)}
                        aria-label={`Edit ${seat.number || 'cell'} (${seat.type})`}
                        className={`relative rounded-xl border-2 font-mono flex flex-col items-center justify-between transition-all ${
                          isSleeper
                            ? 'w-[54px] sm:w-[58px] h-[72px] py-1.5 px-1'
                            : 'w-11 sm:w-12 h-12 py-1 px-1'
                        } ${
                          isSelectedForEdit
                            ? 'ring-2 ring-emerald-700 ring-offset-1'
                            : ''
                        } ${
                          isOccupied
                            ? 'bg-slate-200 border-slate-300 text-slate-500'
                            : isFemale
                            ? 'bg-rose-50 border-rose-400 text-rose-950'
                            : isMale
                            ? 'bg-sky-50 border-sky-400 text-sky-950'
                            : 'bg-white border-emerald-600/50 text-slate-900 hover:border-emerald-700'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`rounded-sm ${isSleeper ? 'w-8 h-1.5' : 'w-6 h-1'} ${
                            isOccupied
                              ? 'bg-slate-300'
                              : isFemale
                              ? 'bg-rose-400'
                              : isMale
                              ? 'bg-sky-400'
                              : 'bg-emerald-300'
                          }`}
                        />
                        <span className="text-[11px] font-bold leading-none">
                          {seat.number}
                        </span>
                        <span className="text-[9px] font-medium leading-none tabular-nums opacity-80">
                          {isOccupied ? 'Booked' : formatINR(price)}
                        </span>
                      </button>
                    );
                  })}
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* Column 3: Cell Inspector + Layout Counts */}
        <div className="lg:col-span-3 space-y-4">
          <section className="border border-slate-200 rounded-2xl p-4 bg-white space-y-3">
            <h2 className="text-sm font-bold text-slate-900">Coach Capacity Summary</h2>
            <div className="grid grid-cols-2 gap-2.5 text-xs">
              <div className="p-2.5 rounded-lg bg-emerald-50/70 border border-emerald-100">
                <span className="text-slate-500 block">Total Capacity</span>
                <span className="font-mono font-bold text-lg text-emerald-900 tabular-nums">
                  {layoutSummary.total}
                </span>
              </div>
              <div className="p-2.5 rounded-lg bg-slate-50 border border-slate-100">
                <span className="text-slate-500 block">Pre-Booked</span>
                <span className="font-mono font-bold text-lg text-slate-900 tabular-nums">
                  {layoutSummary.occupied}
                </span>
              </div>
              <div className="p-2 rounded-lg border border-slate-100">
                <span className="text-slate-500 block">Sleeper Berths</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {layoutSummary.sleepers}
                </span>
              </div>
              <div className="p-2 rounded-lg border border-slate-100">
                <span className="text-slate-500 block">Pushback Seats</span>
                <span className="font-mono font-semibold text-slate-900 tabular-nums">
                  {layoutSummary.seaters}
                </span>
              </div>
              <div className="p-2 rounded-lg bg-rose-50/60 border border-rose-100">
                <span className="text-rose-700 block">For Female</span>
                <span className="font-mono font-semibold text-rose-900 tabular-nums">
                  {layoutSummary.female}
                </span>
              </div>
              <div className="p-2 rounded-lg bg-sky-50/60 border border-sky-100">
                <span className="text-sky-700 block">For Male</span>
                <span className="font-mono font-semibold text-sky-900 tabular-nums">
                  {layoutSummary.male}
                </span>
              </div>
            </div>
          </section>

          <section className="border border-emerald-200 rounded-2xl p-4 bg-white space-y-3">
            <h2 className="text-sm font-bold text-slate-900">Selected Seat / Berth Inspector</h2>
            {!inspectedCell || !inspectedSeat ? (
              <p className="text-xs text-slate-600 leading-relaxed">
                With <span className="font-semibold text-emerald-800">Inspect / Edit</span> selected, click any seat or berth in the map to change its number, convert between Sleeper &amp; Seater, set Female/Male reservation, or override its ₹ fare.
              </p>
            ) : (
              <div className="space-y-3">
                <div>
                  <label htmlFor="cell-number-input" className="block text-[11px] font-medium text-slate-600 mb-1">
                    Seat / Berth Code
                  </label>
                  <input
                    id="cell-number-input"
                    type="text"
                    disabled={inspectedSeat.type === 'empty'}
                    value={inspectedSeat.number || ''}
                    onChange={(e) => {
                      const val = e.target.value.toUpperCase().slice(0, 8);
                      updateSeatAt(inspectedCell.deckIdx, inspectedCell.rowIdx, inspectedCell.seatIdx, (s) => ({
                        ...s,
                        id: val || s.id,
                        number: val,
                      }));
                    }}
                    className="w-full h-9 px-2.5 text-xs font-mono font-bold border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  />
                </div>

                <div>
                  <label htmlFor="cell-type-select" className="block text-[11px] font-medium text-slate-600 mb-1">
                    Berth / Seat Type
                  </label>
                  <select
                    id="cell-type-select"
                    value={inspectedSeat.type}
                    onChange={(e) => {
                      const nextType = e.target.value as SeatNodeType;
                      updateSeatAt(inspectedCell.deckIdx, inspectedCell.rowIdx, inspectedCell.seatIdx, (s) => ({
                        ...s,
                        type: nextType,
                        number:
                          nextType === 'empty'
                            ? undefined
                            : s.number || `${inspectedCell.deckIdx === 0 ? 'L' : 'U'}${inspectedCell.rowIdx + 1}`,
                      }));
                    }}
                    className="w-full h-9 px-2.5 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                  >
                    <option value="sleeper_single">Single Sleeper Berth</option>
                    <option value="sleeper_double">Double Sleeper Berth</option>
                    <option value="window">Window Pushback Seat</option>
                    <option value="aisle">Aisle Pushback Seat</option>
                    <option value="middle">Rear Center Seat</option>
                    <option value="wheelchair">Priority / Accessible Seat</option>
                    <option value="empty">Empty Space / Entry Door Gap</option>
                  </select>
                </div>

                {inspectedSeat.type !== 'empty' && (
                  <>
                    <div>
                      <label htmlFor="cell-gender-select" className="block text-[11px] font-medium text-slate-600 mb-1">
                        Gender Reservation
                      </label>
                      <select
                        id="cell-gender-select"
                        value={inspectedSeat.genderRestriction || 'none'}
                        onChange={(e) => {
                          const val = e.target.value as SeatGenderRestriction;
                          updateSeatAt(inspectedCell.deckIdx, inspectedCell.rowIdx, inspectedCell.seatIdx, (s) => ({
                            ...s,
                            genderRestriction: val,
                          }));
                        }}
                        className="w-full h-9 px-2.5 text-xs font-medium bg-slate-50 border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      >
                        <option value="none">General (Available to All)</option>
                        <option value="female">For Female Only</option>
                        <option value="male">For Male Only</option>
                      </select>
                    </div>

                    <div>
                      <label htmlFor="cell-custom-price" className="block text-[11px] font-medium text-slate-600 mb-1">
                        Custom Fare Override (₹, optional)
                      </label>
                      <input
                        id="cell-custom-price"
                        type="number"
                        min={0}
                        placeholder={`Default ${formatINR(
                          calculateSeatPrice(basePrice, inspectedSeat.priceMultiplier ?? 1),
                        )}`}
                        value={inspectedSeat.customPrice ?? ''}
                        onChange={(e) => {
                          const raw = e.target.value;
                          updateSeatAt(inspectedCell.deckIdx, inspectedCell.rowIdx, inspectedCell.seatIdx, (s) => ({
                            ...s,
                            customPrice: raw === '' ? undefined : Number(raw),
                          }));
                        }}
                        className="w-full h-9 px-2.5 text-xs font-mono border border-slate-200 rounded-lg focus:outline-none focus:ring-2 focus:ring-emerald-600"
                      />
                    </div>

                    <label className="flex items-center gap-2 text-xs font-medium text-slate-700 pt-1 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={occupiedSetState.has(inspectedSeat.id)}
                        onChange={() => {
                          setOccupiedSetState((prev) => {
                            const next = new Set(prev);
                            if (next.has(inspectedSeat.id)) next.delete(inspectedSeat.id);
                            else next.add(inspectedSeat.id);
                            return next;
                          });
                        }}
                        className="accent-emerald-700"
                      />
                      <span>Mark as Booked / Unavailable</span>
                    </label>
                  </>
                )}
              </div>
            )}
          </section>
        </div>
      </div>
    </div>
  );
};
