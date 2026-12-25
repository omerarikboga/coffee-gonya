export interface CartCalculationItem {
  unitPriceKurus: number;
  extrasPriceKurus: number;
  quantity: number;
}

export type OrderType = 'pickup' | 'delivery' | 'dine_in';

export interface OrderTotals {
  subtotalKurus: number;
  deliveryFeeKurus: number;
  totalKurus: number;
  meetsMinimumOrder: boolean;
  minimumShortfallKurus: number;
}

export function formatTRY(kurus: number): string {
  const value = kurus / 100;
  return new Intl.NumberFormat('tr-TR', {
    style: 'currency',
    currency: 'TRY',
    minimumFractionDigits: value % 1 === 0 ? 0 : 2,
    maximumFractionDigits: 2,
  }).format(value);
}

export function tlToKurus(tl: number | string): number {
  const parsed = typeof tl === 'string' ? Number(tl.replace(',', '.')) : tl;
  if (!Number.isFinite(parsed) || parsed < 0) {
    throw new Error('Geçersiz fiyat değeri.');
  }
  return Math.round(parsed * 100);
}

export function calculateLineTotalKurus(
  unitPriceKurus: number,
  extrasPriceKurus: number,
  quantity: number,
): number {
  const safeQty = Math.max(0, Math.floor(quantity));
  return (Math.max(0, Math.round(unitPriceKurus)) + Math.max(0, Math.round(extrasPriceKurus))) * safeQty;
}

export function calculateOrderTotals(
  items: CartCalculationItem[],
  orderType: OrderType,
  configuredDeliveryFeeKurus: number,
  minimumOrderKurus: number,
): OrderTotals {
  const subtotalKurus = items.reduce(
    (sum, item) => sum + calculateLineTotalKurus(item.unitPriceKurus, item.extrasPriceKurus, item.quantity),
    0,
  );
  const deliveryFeeKurus = orderType === 'delivery' && subtotalKurus > 0 ? Math.max(0, configuredDeliveryFeeKurus) : 0;
  const meetsMinimumOrder = orderType !== 'delivery' || subtotalKurus >= minimumOrderKurus;
  const minimumShortfallKurus =
    orderType === 'delivery' && subtotalKurus < minimumOrderKurus ? minimumOrderKurus - subtotalKurus : 0;

  return {
    subtotalKurus,
    deliveryFeeKurus,
    totalKurus: subtotalKurus + deliveryFeeKurus,
    meetsMinimumOrder,
    minimumShortfallKurus,
  };
}

export function checkReservationAvailability(
  existingGuestsAtSlot: number,
  requestedGuests: number,
  slotCapacity: number,
): { available: boolean; remainingSeats: number } {
  const safeExisting = Math.max(0, Math.floor(existingGuestsAtSlot));
  const safeCapacity = Math.max(1, Math.floor(slotCapacity));
  const safeRequested = Math.max(1, Math.floor(requestedGuests));
  const remainingSeats = Math.max(0, safeCapacity - safeExisting);
  return {
    available: safeRequested <= remainingSeats,
    remainingSeats,
  };
}

export function isValidSafeUrl(url: string): boolean {
  if (!url) return false;
  if (url.startsWith('/') && !url.startsWith('//')) return true;
  try {
    const parsed = new URL(url);
    return parsed.protocol === 'https:' || parsed.protocol === 'http:';
  } catch {
    return false;
  }
}

export function slugifyTr(text: string): string {
  const map: Record<string, string> = {
    ç: 'c', Ç: 'c',
    ğ: 'g', Ğ: 'g',
    ı: 'i', İ: 'i', I: 'i',
    ö: 'o', Ö: 'o',
    ş: 's', Ş: 's',
    ü: 'u', Ü: 'u',
  };
  return text
    .split('')
    .map((ch) => map[ch] ?? ch)
    .join('')
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-');
}

export const ORDER_STATUS_LABELS: Record<string, string> = {
  new: 'Yeni Sipariş',
  confirmed: 'Onaylandı',
  preparing: 'Hazırlanıyor',
  ready: 'Hazır',
  on_the_way: 'Yola Çıktı',
  delivered: 'Teslim Edildi',
  cancelled: 'İptal Edildi',
};

export const ORDER_TYPE_LABELS: Record<string, string> = {
  pickup: 'Gel-Al',
  delivery: 'Paket Servis',
  dine_in: 'Masadan Sipariş',
};

export const RESERVATION_STATUS_LABELS: Record<string, string> = {
  pending: 'Beklemede',
  confirmed: 'Onaylandı',
  rejected: 'Reddedildi',
  cancelled: 'İptal Edildi',
  completed: 'Tamamlandı',
};
