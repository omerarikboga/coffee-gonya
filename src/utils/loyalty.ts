export type RewardType = 'discount' | 'free_product';

export const LOYALTY_TX_TYPES = ['earn', 'redeem', 'manual_add', 'manual_deduct', 'refund', 'revoke'] as const;
export type LoyaltyTxType = (typeof LOYALTY_TX_TYPES)[number];

export const LOYALTY_TX_TYPE_LABELS: Record<LoyaltyTxType, string> = {
  earn: 'Sipariş Puanı',
  redeem: 'Ödül Kullanımı',
  manual_add: 'Manuel Ekleme',
  manual_deduct: 'Manuel Düşme',
  refund: 'İade',
  revoke: 'Puan İptali',
};

export const REWARD_TYPE_LABELS: Record<RewardType, string> = {
  discount: 'İndirim',
  free_product: 'Ücretsiz Ürün',
};

export const DEFAULT_LOYALTY_EARN_RATE = 1;

/** "loyalty_earn_rate" ayarını güvenli tam sayıya çevirir (her 1 TL için kazanılan puan). */
export function normalizeEarnRate(value: string | number | null | undefined): number {
  if (value === null || value === undefined) return DEFAULT_LOYALTY_EARN_RATE;
  if (typeof value === 'string' && value.trim() === '') return DEFAULT_LOYALTY_EARN_RATE;
  const parsed = typeof value === 'number' ? value : Number(value.replace(',', '.'));
  if (!Number.isFinite(parsed) || parsed < 0) return DEFAULT_LOYALTY_EARN_RATE;
  return Math.min(100, Math.floor(parsed));
}

/**
 * Sipariş teslim edildiğinde kazanılacak puan.
 * Puanlar ürünler üzerinden (teslimat ücreti hariç) ve indirim sonrası tutar üzerinden hesaplanır.
 */
export function calculateEarnedPoints(payableBaseKurus: number, earnRate: number): number {
  const safeBase = Math.max(0, Math.floor(payableBaseKurus));
  const safeRate = Math.max(0, Math.floor(earnRate));
  return Math.floor(safeBase / 100) * safeRate;
}

export interface RewardCalculationInput {
  type: string;
  discountKurus: number;
  productId?: number | null;
}

export interface RewardCalculationItem {
  productId?: number | null;
  unitPriceKurus: number;
  quantity?: number;
}

/**
 * Bir ödülün siparişte uygulanabilecek indirim tutarını (kuruş) hesaplar.
 * - discount: tanımlı indirim tutarı, ara toplamı aşamaz.
 * - free_product: ilgili ürün sepetteyse bir adedinin birim fiyatı, ara toplamı aşamaz.
 * Ödül bu siparişte kullanılamıyorsa 0 döner.
 */
export function calculateRewardDiscount(
  reward: RewardCalculationInput,
  items: RewardCalculationItem[],
  subtotalKurus: number,
): number {
  const subtotal = Math.max(0, Math.floor(subtotalKurus));
  if (subtotal <= 0) return 0;

  if (reward.type === 'free_product') {
    if (!reward.productId) return 0;
    const match = items.find((item) => item.productId === reward.productId && (item.quantity ?? 1) > 0);
    if (!match) return 0;
    return Math.min(Math.max(0, Math.floor(match.unitPriceKurus)), subtotal);
  }

  return Math.min(Math.max(0, Math.floor(reward.discountKurus)), subtotal);
}

export function formatPoints(points: number): string {
  return `${new Intl.NumberFormat('tr-TR').format(points)} puan`;
}
