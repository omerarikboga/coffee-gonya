import test from 'node:test';
import assert from 'node:assert/strict';
import {
  calculateCampaignDiscount,
  formatCampaignSchedule,
  getIstanbulNowParts,
  isCampaignWithinSchedule,
  normalizeCampaignCode,
  parseDaysOfWeek,
  serializeDaysOfWeek,
} from './campaigns';

test('calculateCampaignDiscount applies percentage to all or scoped products', () => {
  const items = [
    { productId: 1, unitPriceKurus: 10000, quantity: 2 },
    { productId: 2, unitPriceKurus: 5000, quantity: 1 },
  ];
  assert.equal(
    calculateCampaignDiscount({ discountType: 'percentage', discountValue: 15 }, items, 25000),
    3750,
  );
  assert.equal(
    calculateCampaignDiscount(
      { discountType: 'percentage', discountValue: 20, productIds: [2] },
      items,
      25000,
    ),
    1000,
  );
  assert.equal(
    calculateCampaignDiscount(
      { discountType: 'percentage', discountValue: 20, productIds: [99] },
      items,
      25000,
    ),
    0,
  );
});

test('calculateCampaignDiscount caps fixed discounts at subtotal and scope', () => {
  const items = [
    { productId: 1, unitPriceKurus: 10000, quantity: 2 },
    { productId: 2, unitPriceKurus: 5000, quantity: 1 },
  ];
  assert.equal(
    calculateCampaignDiscount({ discountType: 'fixed', discountValue: 5000 }, items, 25000),
    5000,
  );
  assert.equal(
    calculateCampaignDiscount({ discountType: 'fixed', discountValue: 5000 }, items, 3000),
    3000,
  );
  assert.equal(
    calculateCampaignDiscount(
      { discountType: 'fixed', discountValue: 5000, productIds: [2] },
      items,
      25000,
    ),
    5000,
  );
  assert.equal(
    calculateCampaignDiscount(
      { discountType: 'fixed', discountValue: 8000, productIds: [2] },
      items,
      25000,
    ),
    5000,
  );
  assert.equal(
    calculateCampaignDiscount(
      { discountType: 'fixed', discountValue: 5000, productIds: [99] },
      items,
      25000,
    ),
    0,
  );
  // Ödül indirimi sonrası kalan tutarla sınırlanır
  assert.equal(
    calculateCampaignDiscount({ discountType: 'fixed', discountValue: 5000 }, items, 25000, 1200),
    1200,
  );
});

test('calculateCampaignDiscount free product requires the product in the basket', () => {
  const items = [
    { productId: 1, unitPriceKurus: 9500, quantity: 2 },
    { productId: 7, unitPriceKurus: 13500, quantity: 1 },
  ];
  assert.equal(
    calculateCampaignDiscount(
      { discountType: 'free_product', discountValue: 0, productId: 7 },
      items,
      32500,
    ),
    13500,
  );
  assert.equal(
    calculateCampaignDiscount(
      { discountType: 'free_product', discountValue: 0, productId: 7 },
      [{ productId: 1, unitPriceKurus: 9500, quantity: 1 }],
      9500,
    ),
    0,
  );
  assert.equal(
    calculateCampaignDiscount(
      { discountType: 'free_product', discountValue: 0, productId: null },
      items,
      32500,
    ),
    0,
  );
});

test('calculateCampaignDiscount second item discounts every second eligible unit', () => {
  const twoCoffees = [
    { productId: 1, unitPriceKurus: 12000, quantity: 2 },
    { productId: 5, unitPriceKurus: 21500, quantity: 1 },
  ];
  // Kapsam sadece ürün 1: iki adet 12000 -> ikinciye %50 = 6000
  assert.equal(
    calculateCampaignDiscount(
      { discountType: 'second_item', discountValue: 50, productIds: [1] },
      twoCoffees,
      45500,
    ),
    6000,
  );
  // Tek ürün varsa indirim yok
  assert.equal(
    calculateCampaignDiscount(
      { discountType: 'second_item', discountValue: 50, productIds: [1] },
      [{ productId: 1, unitPriceKurus: 12000, quantity: 1 }],
      12000,
    ),
    0,
  );
  // Üç birim: pahalıdan ucuza [15000, 12000, 9000] -> ikinci (12000) %50 = 6000
  assert.equal(
    calculateCampaignDiscount(
      { discountType: 'second_item', discountValue: 50 },
      [
        { productId: 1, unitPriceKurus: 12000, quantity: 1 },
        { productId: 2, unitPriceKurus: 9000, quantity: 1 },
        { productId: 3, unitPriceKurus: 15000, quantity: 1 },
      ],
      36000,
    ),
    6000,
  );
  // Dört birim: [15000, 12000, 9000, 9000] -> 12000 + 9000 üzerinden %50 = 10500
  assert.equal(
    calculateCampaignDiscount(
      { discountType: 'second_item', discountValue: 50 },
      [
        { productId: 1, unitPriceKurus: 12000, quantity: 1 },
        { productId: 2, unitPriceKurus: 9000, quantity: 2 },
        { productId: 3, unitPriceKurus: 15000, quantity: 1 },
      ],
      45000,
    ),
    10500,
  );
});

test('normalizeCampaignCode and day serialization normalize inputs', () => {
  assert.equal(normalizeCampaignCode(' ilk-siparis '), 'ILK-SIPARIS');
  assert.deepEqual(parseDaysOfWeek('3,1,3,0,9,x'), [0, 1, 3]);
  assert.deepEqual(parseDaysOfWeek(''), []);
  assert.equal(serializeDaysOfWeek([5, 1, 1]), '1,5');
});

test('isCampaignWithinSchedule enforces date range, weekday and Istanbul time window', () => {
  // 2027-01-04 12:00 UTC = Pazartesi 15:00 İstanbul
  const mondayAfternoon = new Date('2027-01-04T12:00:00Z');
  assert.equal(getIstanbulNowParts(mondayAfternoon).weekday, 1);
  assert.equal(getIstanbulNowParts(mondayAfternoon).date, '2027-01-04');
  assert.equal(getIstanbulNowParts(mondayAfternoon).minutes, 15 * 60);

  const happyHour = {
    daysOfWeek: '1,2,3,4,5',
    startTime: '14:00',
    endTime: '17:00',
  };
  assert.equal(isCampaignWithinSchedule(happyHour, mondayAfternoon), true);
  assert.equal(
    isCampaignWithinSchedule(happyHour, new Date('2027-01-04T18:30:00Z')), // 21:30 İstanbul
    false,
  );
  assert.equal(
    isCampaignWithinSchedule(happyHour, new Date('2027-01-03T12:00:00Z')), // Pazar 15:00
    false,
  );
  // Bitiş saati hariç
  assert.equal(
    isCampaignWithinSchedule(happyHour, new Date('2027-01-04T14:00:00Z')), // 17:00 İstanbul
    false,
  );

  // Gece yarısını aşan aralık (22:00 - 02:00)
  const lateNight = { startTime: '22:00', endTime: '02:00' };
  assert.equal(isCampaignWithinSchedule(lateNight, new Date('2027-01-04T20:30:00Z')), true); // 23:30
  assert.equal(isCampaignWithinSchedule(lateNight, new Date('2027-01-04T22:30:00Z')), true); // 01:30
  assert.equal(isCampaignWithinSchedule(lateNight, new Date('2027-01-04T12:00:00Z')), false); // 15:00

  // Tarih aralığı
  const dated = {
    validFrom: '2027-01-04T00:00:00Z',
    validUntil: '2027-01-10T00:00:00Z',
  };
  assert.equal(isCampaignWithinSchedule(dated, mondayAfternoon), true);
  assert.equal(isCampaignWithinSchedule(dated, new Date('2027-01-11T12:00:00Z')), false);
  assert.equal(isCampaignWithinSchedule(dated, new Date('2027-01-03T12:00:00Z')), false);
});

test('formatCampaignSchedule builds readable condition summary', () => {
  const summary = formatCampaignSchedule({
    daysOfWeek: '1,2,3,4,5',
    startTime: '14:00',
    endTime: '17:00',
    minOrderKurus: 30000,
    firstOrderOnly: true,
  });
  assert.equal(summary, 'Pzt, Sal, Çar, Per, Cum · 14:00–17:00 · Min. ₺300 · İlk sipariş');
});
