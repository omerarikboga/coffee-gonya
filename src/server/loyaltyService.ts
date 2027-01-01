import { and, asc, desc, eq, inArray } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { loyaltyTransactions, products, rewards, settings, users } from '../db/schema.ts';
import { normalizeEarnRate } from '../utils/loyalty.ts';

export interface LoyaltySettings {
  enabled: boolean;
  earnRate: number;
}

/** İş kuralı ihlallerinde (ör. yetersiz puan) fırlatılan hata. */
export class LoyaltyRuleError extends Error {}

export async function getLoyaltySettings(): Promise<LoyaltySettings> {
  const rows = await db
    .select({ key: settings.key, value: settings.value })
    .from(settings)
    .where(inArray(settings.key, ['loyalty_enabled', 'loyalty_earn_rate']));
  const map = new Map(rows.map((r) => [r.key, r.value]));
  return {
    enabled: map.get('loyalty_enabled') !== 'false',
    earnRate: normalizeEarnRate(map.get('loyalty_earn_rate') ?? '1'),
  };
}

/** Müşteri paneli ve ödeme ekranı için puan bakiyesi, ödüller ve son hareketler. */
export async function getCustomerLoyalty(userId: number) {
  const [userRows, loyaltySettings, rewardRows, txRows] = await Promise.all([
    db.select({ points: users.points }).from(users).where(eq(users.id, userId)).limit(1),
    getLoyaltySettings(),
    db
      .select({
        id: rewards.id,
        name: rewards.name,
        description: rewards.description,
        pointsCost: rewards.pointsCost,
        type: rewards.type,
        discountKurus: rewards.discountKurus,
        productId: rewards.productId,
        productName: products.name,
        isActive: rewards.isActive,
        sortOrder: rewards.sortOrder,
      })
      .from(rewards)
      .leftJoin(products, eq(rewards.productId, products.id))
      .where(eq(rewards.isActive, true))
      .orderBy(asc(rewards.sortOrder), asc(rewards.id)),
    db
      .select({
        id: loyaltyTransactions.id,
        userId: loyaltyTransactions.userId,
        orderId: loyaltyTransactions.orderId,
        rewardId: loyaltyTransactions.rewardId,
        type: loyaltyTransactions.type,
        points: loyaltyTransactions.points,
        description: loyaltyTransactions.description,
        createdAt: loyaltyTransactions.createdAt,
      })
      .from(loyaltyTransactions)
      .where(eq(loyaltyTransactions.userId, userId))
      .orderBy(desc(loyaltyTransactions.createdAt), desc(loyaltyTransactions.id))
      .limit(50),
  ]);

  const balance = userRows[0]?.points ?? 0;
  const activeRewards = rewardRows
    .filter((r) => r.type !== 'free_product' || (r.productId != null && r.productName != null))
    .map((r) => ({
      ...r,
      eligible: balance >= r.pointsCost,
      missingPoints: Math.max(0, r.pointsCost - balance),
    }));

  return {
    loyaltyEnabled: loyaltySettings.enabled,
    earnRate: loyaltySettings.earnRate,
    balance,
    rewards: activeRewards,
    transactions: txRows,
  };
}

/** Belirtilen ödülün güncel ürün adıyla birlikte getirilmesi (admin listesi için). */
export async function listRewardsWithProduct() {
  return db
    .select({
      id: rewards.id,
      name: rewards.name,
      description: rewards.description,
      pointsCost: rewards.pointsCost,
      type: rewards.type,
      discountKurus: rewards.discountKurus,
      productId: rewards.productId,
      productName: products.name,
      isActive: rewards.isActive,
      sortOrder: rewards.sortOrder,
      createdAt: rewards.createdAt,
      updatedAt: rewards.updatedAt,
    })
    .from(rewards)
    .leftJoin(products, eq(rewards.productId, products.id))
    .orderBy(asc(rewards.sortOrder), asc(rewards.id));
}

export async function findActiveReward(rewardId: number) {
  const [row] = await db
    .select()
    .from(rewards)
    .where(and(eq(rewards.id, rewardId), eq(rewards.isActive, true)))
    .limit(1);
  return row ?? null;
}
