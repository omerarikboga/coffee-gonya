import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateLineTotalKurus,
  calculateOrderTotals,
  checkReservationAvailability,
  isValidSafeUrl,
  slugifyTr,
  tlToKurus,
} from './pricing';

test('calculateLineTotalKurus includes extras and quantity accurately', () => {
  assert.equal(calculateLineTotalKurus(12000, 2500, 2), 29000);
  assert.equal(calculateLineTotalKurus(9500, 0, 3), 28500);
  assert.equal(calculateLineTotalKurus(9500, 1000, 0), 0);
});

test('calculateOrderTotals applies delivery fee and minimum order only for delivery', () => {
  const items = [{ unitPriceKurus: 12000, extrasPriceKurus: 0, quantity: 1 }];
  const pickup = calculateOrderTotals(items, 'pickup', 3500, 20000);
  assert.equal(pickup.subtotalKurus, 12000);
  assert.equal(pickup.deliveryFeeKurus, 0);
  assert.equal(pickup.totalKurus, 12000);
  assert.equal(pickup.meetsMinimumOrder, true);

  const deliveryShort = calculateOrderTotals(items, 'delivery', 3500, 20000);
  assert.equal(deliveryShort.deliveryFeeKurus, 3500);
  assert.equal(deliveryShort.totalKurus, 15500);
  assert.equal(deliveryShort.meetsMinimumOrder, false);
  assert.equal(deliveryShort.minimumShortfallKurus, 8000);

  const deliveryOk = calculateOrderTotals(
    [{ unitPriceKurus: 12000, extrasPriceKurus: 0, quantity: 2 }],
    'delivery',
    3500,
    20000,
  );
  assert.equal(deliveryOk.meetsMinimumOrder, true);
  assert.equal(deliveryOk.minimumShortfallKurus, 0);
  assert.equal(deliveryOk.totalKurus, 27500);
});

test('checkReservationAvailability prevents overbooking a time slot', () => {
  const ok = checkReservationAvailability(14, 4, 20);
  assert.equal(ok.available, true);
  assert.equal(ok.remainingSeats, 6);

  const full = checkReservationAvailability(18, 4, 20);
  assert.equal(full.available, false);
  assert.equal(full.remainingSeats, 2);
});

test('slugifyTr converts Turkish characters cleanly', () => {
  assert.equal(slugifyTr('Soğuk Kahveler & Çaylar'), 'soguk-kahveler-caylar');
  assert.equal(slugifyTr('Türk Kahvesi Özel'), 'turk-kahvesi-ozel');
});

test('tlToKurus handles Turkish comma decimal input', () => {
  assert.equal(tlToKurus('145,50'), 14550);
  assert.equal(tlToKurus(120), 12000);
});

test('isValidSafeUrl rejects unsafe schemes and allows relative or http(s) URLs', () => {
  assert.equal(isValidSafeUrl('/src/assets/images/hero.jpg'), true);
  assert.equal(isValidSafeUrl('https://example.com/photo.jpg'), true);
  assert.equal(isValidSafeUrl('javascript:alert(1)'), false);
  assert.equal(isValidSafeUrl('data:text/html,<script>alert(1)</script>'), false);
  assert.equal(isValidSafeUrl('//evil.com/x.js'), false);
});
