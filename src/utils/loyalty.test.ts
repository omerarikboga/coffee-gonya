import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_LOYALTY_EARN_RATE,
  calculateEarnedPoints,
  calculateRewardDiscount,
  normalizeEarnRate,
} from './loyalty';

test('calculateEarnedPoints grants points per whole lira spent', () => {
  assert.equal(calculateEarnedPoints(15000, 1), 150);
  assert.equal(calculateEarnedPoints(15099, 1), 150);
  assert.equal(calculateEarnedPoints(15000, 2), 300);
  assert.equal(calculateEarnedPoints(15000, 0), 0);
  assert.equal(calculateEarnedPoints(0, 1), 0);
  assert.equal(calculateEarnedPoints(-500, 1), 0);
});

test('normalizeEarnRate returns safe integer values', () => {
  assert.equal(normalizeEarnRate('2'), 2);
  assert.equal(normalizeEarnRate('1,9'), 1);
  assert.equal(normalizeEarnRate(''), DEFAULT_LOYALTY_EARN_RATE);
  assert.equal(normalizeEarnRate('-3'), DEFAULT_LOYALTY_EARN_RATE);
  assert.equal(normalizeEarnRate('500'), 100);
  assert.equal(normalizeEarnRate(undefined), DEFAULT_LOYALTY_EARN_RATE);
});

test('calculateRewardDiscount caps fixed discount at order subtotal', () => {
  const reward = { type: 'discount', discountKurus: 5000, productId: null };
  assert.equal(calculateRewardDiscount(reward, [], 20000), 5000);
  assert.equal(calculateRewardDiscount(reward, [], 3000), 3000);
  assert.equal(calculateRewardDiscount(reward, [], 0), 0);
});

test('calculateRewardDiscount free product requires the product in the basket', () => {
  const reward = { type: 'free_product', discountKurus: 0, productId: 7 };
  const items = [
    { productId: 1, unitPriceKurus: 9500, quantity: 2 },
    { productId: 7, unitPriceKurus: 13500, quantity: 1 },
  ];
  assert.equal(calculateRewardDiscount(reward, items, 32500), 13500);
  assert.equal(calculateRewardDiscount(reward, [{ productId: 1, unitPriceKurus: 9500, quantity: 1 }], 9500), 0);
  assert.equal(calculateRewardDiscount({ type: 'free_product', discountKurus: 0, productId: null }, items, 32500), 0);
  // Ürün fiyatı ara toplamı aşamaz
  assert.equal(calculateRewardDiscount(reward, [{ productId: 7, unitPriceKurus: 13500, quantity: 1 }], 5000), 5000);
});
