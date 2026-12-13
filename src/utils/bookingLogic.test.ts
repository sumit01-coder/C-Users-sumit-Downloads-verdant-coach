import test from 'node:test';
import assert from 'node:assert/strict';
import {
  autoRenumberDeckRows,
  buildDeckRowsFromPreset,
  calculateCancellationRefund,
  calculateFareBreakdown,
  calculateSeatPrice,
  computeLiveBusSpeedKmh,
  computeSeatOccupancyStats,
  countBookableSeatsInDecks,
  evaluatePromoCode,
  formatDuration,
  formatINR,
  getDepartureTimeSlot,
  interpolateBusPosition,
  matchesSeatFilter,
  parseDepartureMinutesSinceMidnight,
  passesLuhnCheck,
  validateAccountLogin,
  validatePassengerInput,
  validatePaymentInput,
  validateSeatGenderCompliance,
} from './bookingLogic';
import { BUS_MODELS } from '../data/openSourceBusModels';
import { BUS_ROUTES } from '../data/routesData';

test('computeSeatOccupancyStats accurately counts Indian 2+1 sleeper berths', () => {
  const volvo = BUS_MODELS['volvo-9600-sleeper'];
  const stats = computeSeatOccupancyStats(volvo.seatLayoutTemplate, ['L2', 'U3', 'U9']);
  assert.equal(stats.totalSeats, 30);
  assert.equal(stats.occupiedCount, 3);
  assert.equal(stats.availableCount, 27);
  assert.equal(stats.occupancyRatePct, 10);
});

test('calculateFareBreakdown computes Indian INR subtotal, convenience fee, 5% GST, and total', () => {
  const empty = calculateFareBreakdown([]);
  assert.equal(empty.total, 0);

  const fare = calculateFareBreakdown([calculateSeatPrice(1000, 1.1), 1000]);
  assert.equal(fare.subtotal, 2100);
  assert.equal(fare.discount, 0);
  assert.equal(fare.serviceFee, 60); // 3% = 63 capped at 60
  assert.equal(fare.taxes, 105); // 5% Indian AC bus GST
  assert.equal(fare.total, 2265);
  assert.equal(formatINR(fare.total), '₹2,265');

  const nonAcSenior = calculateFareBreakdown([1000], 'senior', false);
  assert.equal(nonAcSenior.discount, 150);
  assert.equal(nonAcSenior.taxes, 0); // Non-AC has 0% GST
  assert.equal(nonAcSenior.serviceFee, 26); // 3% of 850 = 25.5 -> 26
  assert.equal(nonAcSenior.total, 876);
});

test('matchesSeatFilter filters Indian sleeper, single, window, ladies, and male berths correctly', () => {
  assert.equal(matchesSeatFilter({ id: 'L1', number: 'L1', type: 'sleeper_single' }, 'single', false), true);
  assert.equal(matchesSeatFilter({ id: 'L2', number: 'L2', type: 'sleeper_double' }, 'single', false), false);
  assert.equal(matchesSeatFilter({ id: 'L4', number: 'L4', type: 'sleeper_single' }, 'ladies', true), true);
  assert.equal(matchesSeatFilter({ id: 'L5', number: 'L5', type: 'sleeper_double' }, 'male', false, true), true);
  assert.equal(matchesSeatFilter({ id: 'S1A', number: 'S1A', type: 'window' }, 'sleeper', false), false);
  assert.equal(matchesSeatFilter({ id: 'S1A', number: 'S1A', type: 'window' }, 'seater', false), true);
});

test('buildDeckRowsFromPreset & autoRenumberDeckRows handle door gaps, 5-seat rear bench, and custom prices', () => {
  const rows = buildDeckRowsFromPreset('2+2_seater', 'L', 9, {
    hasBackBench: true,
    doorGapRow1: true,
  });
  assert.equal(rows.length, 9);
  const renumbered = autoRenumberDeckRows(rows, 'L');
  const count = countBookableSeatsInDecks([{ deckName: 'Lower Deck', rows: renumbered }]);
  // Row 1 has 3 seats (door gap skips L1B), Rows 2-8 have 4 seats (28), Row 9 has 5 seats = 36 total
  assert.equal(count, 36);
  assert.equal(calculateSeatPrice(480, 1, 620), 620);
});

test('validatePassengerInput catches missing or invalid Indian mobile inputs', () => {
  const invalid = validatePassengerInput({ fullName: 'A', email: 'bad-email', phone: '98765' });
  assert.ok(invalid.fullName);
  assert.ok(invalid.email);
  assert.ok(invalid.phone);

  const valid = validatePassengerInput({
    fullName: 'Ananya Sharma',
    email: 'ananya@example.in',
    phone: '+91 98765 43210',
  });
  assert.deepEqual(valid, {});
});

test('passesLuhnCheck and validatePaymentInput validate cards and Indian UPI IDs', () => {
  assert.equal(passesLuhnCheck('4242 4242 4242 4242'), true);
  assert.equal(passesLuhnCheck('4242 4242 4242 4241'), false);

  const badCard = validatePaymentInput('card', {
    cardNumber: '4111111111111112',
    expiry: '12/29',
    cvc: '12',
    cardHolder: 'A',
    upiId: '',
    walletProvider: '',
  });
  assert.ok(badCard.cardNumber);
  assert.ok(badCard.cvc);
  assert.ok(badCard.cardHolder);

  const goodUpi = validatePaymentInput('upi', {
    cardNumber: '',
    expiry: '',
    cvc: '',
    cardHolder: '',
    upiId: 'ananya.sharma@okicici',
    walletProvider: '',
  });
  assert.deepEqual(goodUpi, {});
});

test('interpolateBusPosition returns bounded Indian coordinates and accurate next stop', () => {
  const route = BUS_ROUTES[0];
  const start = interpolateBusPosition(route.stops, 0);
  assert.equal(start.lat, route.stops[0].lat);
  assert.equal(start.nextStopName, route.stops[1].name);

  const mid = interpolateBusPosition(route.stops, 50);
  assert.ok(mid.lat > route.stops[0].lat && mid.lat < route.stops[route.stops.length - 1].lat);
  assert.ok(mid.etaMinutesRemaining > 0);
  assert.ok(mid.bearingDeg >= 0 && mid.bearingDeg < 360);
});

test('formatDuration formats hours and minutes cleanly', () => {
  assert.equal(formatDuration(45), '45m');
  assert.equal(formatDuration(120), '2h');
  assert.equal(formatDuration(525), '8h 45m');
});

test('validateAccountLogin validates User and Admin sign-in credentials', () => {
  const invalid = validateAccountLogin({ email: 'not-an-email', password: '123' });
  assert.ok(invalid.email);
  assert.ok(invalid.password);

  assert.deepEqual(validateAccountLogin({ email: 'user@verdantcoach.in', password: 'user123' }), {});
  assert.deepEqual(validateAccountLogin({ email: 'admin@verdantcoach.in', password: 'admin123' }), {});
});

test('computeLiveBusSpeedKmh produces realistic bounded highway speed telemetry', () => {
  for (let p = 0; p <= 100; p += 10) {
    const s = computeLiveBusSpeedKmh(78, p, 2);
    assert.ok(s >= 35 && s <= 105);
  }
});

test('evaluatePromoCode and calculateFareBreakdown handle Indian coupons and travel insurance', () => {
  const valid = evaluatePromoCode('FIRST100', 1200, false);
  assert.equal(valid.valid, true);
  assert.equal(valid.discount, 100);

  const evRejected = evaluatePromoCode('GREENEV', 1200, false);
  assert.equal(evRejected.valid, false);

  const evAccepted = evaluatePromoCode('GREENEV', 500, true);
  assert.equal(evAccepted.valid, true);
  assert.equal(evAccepted.discount, 120);

  const fare = calculateFareBreakdown([1000, 1000], 'general', true, {
    promoCode: 'FIRST100',
    travelInsurance: true,
  });
  assert.equal(fare.promoDiscount, 100);
  assert.equal(fare.insuranceFee, 30);
  assert.equal(fare.taxes, 95); // 5% of 1900
  assert.equal(fare.serviceFee, 57); // 3% of 1900
  assert.equal(fare.total, 2082);
});

test('parseDepartureMinutesSinceMidnight and getDepartureTimeSlot categorize Indian bus timings', () => {
  assert.equal(parseDepartureMinutesSinceMidnight('05:30 AM'), 330);
  assert.equal(getDepartureTimeSlot('05:30 AM'), 'before6');
  assert.equal(getDepartureTimeSlot('07:00 AM'), 'morning');
  assert.equal(getDepartureTimeSlot('02:15 PM'), 'afternoon');
  assert.equal(getDepartureTimeSlot('09:30 PM'), 'evening');
});

test('validateSeatGenderCompliance blocks male passenger on Ladies seat and vice versa', () => {
  const conflictFemaleSeat = validateSeatGenderCompliance(['L4', 'L1'], 'male', ['L4', 'L5'], ['L8']);
  assert.equal(conflictFemaleSeat.valid, false);
  assert.deepEqual(conflictFemaleSeat.conflictingSeats, ['L4']);

  const okFemaleSeat = validateSeatGenderCompliance(['L4'], 'female', ['L4', 'L5'], ['L8']);
  assert.equal(okFemaleSeat.valid, true);

  const conflictMaleSeat = validateSeatGenderCompliance(['L8'], 'female', ['L4'], ['L8']);
  assert.equal(conflictMaleSeat.valid, false);
});

test('calculateCancellationRefund computes tiered Indian refund slabs accurately', () => {
  assert.equal(calculateCancellationRefund(1000, 30, true).refundAmount, 1000);
  assert.equal(calculateCancellationRefund(1000, 30, false).refundAmount, 900);
  assert.equal(calculateCancellationRefund(1000, 18, false).refundAmount, 750);
  assert.equal(calculateCancellationRefund(1000, 6, false).refundAmount, 500);
  assert.equal(calculateCancellationRefund(1000, 1, false).refundAmount, 0);
});
