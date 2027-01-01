import { formatTRY } from './pricing';

export type CampaignDiscountType = 'percentage' | 'fixed' | 'free_product' | 'second_item';

export const CAMPAIGN_DISCOUNT_TYPES: readonly CampaignDiscountType[] = [
  'percentage',
  'fixed',
  'free_product',
  'second_item',
];

export const CAMPAIGN_DISCOUNT_TYPE_LABELS: Record<CampaignDiscountType, string> = {
  percentage: 'Yüzde İndirim',
  fixed: 'Sabit Tutar İndirimi',
  free_product: 'Ücretsiz Ürün',
  second_item: 'İkinci Ürüne İndirim',
};

/** Pazartesi=1 ... Pazar=0 (JavaScript getDay ile aynı) */
export const WEEKDAY_OPTIONS: ReadonlyArray<{ value: number; label: string; short: string }> = [
  { value: 1, label: 'Pazartesi', short: 'Pzt' },
  { value: 2, label: 'Salı', short: 'Sal' },
  { value: 3, label: 'Çarşamba', short: 'Çar' },
  { value: 4, label: 'Perşembe', short: 'Per' },
  { value: 5, label: 'Cuma', short: 'Cum' },
  { value: 6, label: 'Cumartesi', short: 'Cmt' },
  { value: 0, label: 'Pazar', short: 'Paz' },
];

export const CAMPAIGN_CODE_REGEX = /^[A-Z0-9][A-Z0-9_-]{2,29}$/;
export const CAMPAIGN_TIME_REGEX = /^([01]\d|2[0-3]):[0-5]\d$/;

export function normalizeCampaignCode(code: string): string {
  return code.trim().toUpperCase().replace(/\s+/g, '');
}

export function parseDaysOfWeek(value: string | number[] | null | undefined): number[] {
  if (value === null || value === undefined) return [];
  const raw = Array.isArray(value) ? value : value.split(',');
  const parsed = raw
    .map((part) => {
      if (typeof part === 'number') return part;
      const text = String(part).trim();
      return text === '' ? Number.NaN : Number(text);
    })
    .filter((day) => Number.isInteger(day) && day >= 0 && day <= 6);
  return Array.from(new Set(parsed)).sort((a, b) => a - b);
}

export function serializeDaysOfWeek(days: number[] | null | undefined): string {
  if (!days || days.length === 0) return '';
  return parseDaysOfWeek(days).join(',');
}

export function isValidTimeString(value: string): boolean {
  return CAMPAIGN_TIME_REGEX.test(value.trim());
}

function timeToMinutes(value: string): number {
  const [hours, minutes] = value.split(':').map((part) => Number(part));
  return hours * 60 + minutes;
}

const ISTANBUL_PARTS_FORMATTER = new Intl.DateTimeFormat('en-CA', {
  timeZone: 'Europe/Istanbul',
  year: 'numeric',
  month: '2-digit',
  day: '2-digit',
  hour: '2-digit',
  minute: '2-digit',
  hourCycle: 'h23',
  weekday: 'short',
});

const WEEKDAY_MAP: Record<string, number> = {
  Sun: 0,
  Mon: 1,
  Tue: 2,
  Wed: 3,
  Thu: 4,
  Fri: 5,
  Sat: 6,
};

export interface IstanbulDateParts {
  /** YYYY-MM-DD (İstanbul saatiyle) */
  date: string;
  /** 0 = Pazar ... 6 = Cumartesi */
  weekday: number;
  /** Gün içindeki dakika (0-1439) */
  minutes: number;
}

export function getIstanbulNowParts(now: Date = new Date()): IstanbulDateParts {
  const parts = ISTANBUL_PARTS_FORMATTER.formatToParts(now);
  const get = (type: Intl.DateTimeFormatPartTypes) =>
    parts.find((part) => part.type === type)?.value ?? '';
  const year = get('year');
  const month = get('month');
  const day = get('day');
  const hour = Number(get('hour'));
  const minute = Number(get('minute'));
  const weekday = WEEKDAY_MAP[get('weekday')] ?? 0;
  return {
    date: `${year}-${month}-${day}`,
    weekday,
    minutes: hour * 60 + minute,
  };
}

export interface CampaignSchedule {
  validFrom?: string | Date | null;
  validUntil?: string | Date | null;
  daysOfWeek?: string | number[] | null;
  startTime?: string | null;
  endTime?: string | null;
}

function toDate(value: string | Date | null | undefined): Date | null {
  if (!value) return null;
  const date = value instanceof Date ? value : new Date(value);
  return Number.isNaN(date.getTime()) ? null : date;
}

/** Yalnızca başlangıç/bitiş tarih aralığını kontrol eder. */
export function isCampaignDateRangeActive(schedule: CampaignSchedule, now: Date = new Date()): boolean {
  const from = toDate(schedule.validFrom);
  const until = toDate(schedule.validUntil);
  if (from && now.getTime() < from.getTime()) return false;
  if (until && now.getTime() > until.getTime()) return false;
  return true;
}

/** Tarih aralığı + haftanın günleri + saat aralığı (İstanbul saati) kontrolü. */
export function isCampaignWithinSchedule(schedule: CampaignSchedule, now: Date = new Date()): boolean {
  if (!isCampaignDateRangeActive(schedule, now)) return false;

  const days = parseDaysOfWeek(schedule.daysOfWeek);
  if (days.length > 0) {
    const { weekday } = getIstanbulNowParts(now);
    if (!days.includes(weekday)) return false;
  }

  const start = (schedule.startTime ?? '').trim();
  const end = (schedule.endTime ?? '').trim();
  if (start && end && isValidTimeString(start) && isValidTimeString(end)) {
    const current = getIstanbulNowParts(now).minutes;
    const startMinutes = timeToMinutes(start);
    const endMinutes = timeToMinutes(end);
    if (startMinutes <= endMinutes) {
      if (current < startMinutes || current >= endMinutes) return false;
    } else if (current < startMinutes && current >= endMinutes) {
      // Gece yarısını aşan saat aralığı (ör. 22:00 - 02:00)
      return false;
    }
  }

  return true;
}

export interface CampaignBenefitInput {
  discountType: CampaignDiscountType | string;
  discountValue: number;
  productName?: string | null;
}

/** Kampanya avantajının kısa etiketi: "%15 İndirim", "50 ₺ İndirim", "Ücretsiz Latte", "2. Ürüne %50 İndirim" */
export function describeCampaignBenefit(campaign: CampaignBenefitInput): string {
  switch (campaign.discountType) {
    case 'percentage':
      return `%${campaign.discountValue} İndirim`;
    case 'fixed':
      return `${formatTRY(campaign.discountValue)} İndirim`;
    case 'free_product':
      return `Ücretsiz ${campaign.productName || 'Ürün'}`;
    case 'second_item':
      return `2. Ürüne %${campaign.discountValue} İndirim`;
    default:
      return 'Kampanya';
  }
}

export interface CampaignScheduleDisplayInput extends CampaignSchedule {
  minOrderKurus?: number;
  firstOrderOnly?: boolean;
  birthdayOnly?: boolean;
}

/** Kampanya koşullarının okunabilir özeti (kart/tablo gösterimi için). */
export function formatCampaignSchedule(campaign: CampaignScheduleDisplayInput): string {
  const parts: string[] = [];

  const from = toDate(campaign.validFrom);
  const until = toDate(campaign.validUntil);
  if (from || until) {
    const fmt = (d: Date) => d.toLocaleDateString('tr-TR', { day: '2-digit', month: 'short', year: 'numeric' });
    if (from && until) parts.push(`${fmt(from)} – ${fmt(until)}`);
    else if (from) parts.push(`${fmt(from)} tarihinden itibaren`);
    else if (until) parts.push(`${fmt(until)} tarihine kadar`);
  }

  const days = parseDaysOfWeek(campaign.daysOfWeek);
  if (days.length > 0 && days.length < 7) {
    const labels = WEEKDAY_OPTIONS.filter((opt) => days.includes(opt.value)).map((opt) => opt.short);
    parts.push(labels.join(', '));
  }

  const start = (campaign.startTime ?? '').trim();
  const end = (campaign.endTime ?? '').trim();
  if (start && end) parts.push(`${start}–${end}`);

  if (campaign.minOrderKurus && campaign.minOrderKurus > 0) {
    parts.push(`Min. ${formatTRY(campaign.minOrderKurus)}`);
  }
  if (campaign.firstOrderOnly) parts.push('İlk sipariş');
  if (campaign.birthdayOnly) parts.push('Doğum günü');

  return parts.join(' · ');
}

export interface CampaignCalculationInput {
  discountType: CampaignDiscountType | string;
  /** percentage / second_item için yüzde (1-100), fixed için kuruş */
  discountValue: number;
  /** free_product için ücretsiz ürün */
  productId?: number | null;
  /** İndirime dahil ürünler; boşsa tüm ürünler */
  productIds?: number[];
}

export interface CampaignCalculationItem {
  productId?: number | null;
  unitPriceKurus: number;
  extrasTotalKurus?: number;
  quantity: number;
}

/**
 * Kampanyanın sipariş için indirim tutarını (kuruş) hesaplar.
 * - percentage: kapsamdaki ürünlerin ara toplamı üzerinden yüzde indirim.
 * - fixed: sabit tutar; ürün kapsamı seçiliyse kapsamdaki ürünlerin toplamıyla sınırlıdır.
 * - free_product: ilgili ürün sepetteyse bir adedinin temel fiyatı kadar indirim.
 * - second_item: kapsamdaki ürün birimleri (pahalıdan ucuza) ikili gruplanır; her ikinci birime yüzde indirim.
 * Sonuç her zaman maxDiscountKurus (ve ara toplam) ile sınırlıdır; uygulanamıyorsa 0 döner.
 */
export function calculateCampaignDiscount(
  campaign: CampaignCalculationInput,
  items: CampaignCalculationItem[],
  subtotalKurus: number,
  maxDiscountKurus: number = subtotalKurus,
): number {
  const subtotal = Math.max(0, Math.floor(subtotalKurus));
  const cap = Math.min(subtotal, Math.max(0, Math.floor(maxDiscountKurus)));
  if (cap <= 0) return 0;

  const scope = new Set((campaign.productIds ?? []).filter((id) => Number.isInteger(id) && id > 0));
  const inScope = (productId: number | null | undefined) =>
    scope.size === 0 || (productId != null && scope.has(productId));

  let eligibleSubtotal = 0;
  const eligibleUnits: number[] = [];
  for (const item of items) {
    const quantity = Math.max(0, Math.floor(item.quantity ?? 0));
    if (quantity <= 0) continue;
    if (!inScope(item.productId)) continue;
    const unitPrice =
      Math.max(0, Math.round(item.unitPriceKurus)) + Math.max(0, Math.round(item.extrasTotalKurus ?? 0));
    eligibleSubtotal += unitPrice * quantity;
    if (campaign.discountType === 'second_item') {
      for (let i = 0; i < quantity; i++) eligibleUnits.push(unitPrice);
    }
  }

  let discount = 0;
  switch (campaign.discountType) {
    case 'percentage': {
      const percent = Math.min(100, Math.max(0, Math.floor(campaign.discountValue)));
      discount = Math.floor((eligibleSubtotal * percent) / 100);
      break;
    }
    case 'fixed': {
      discount = Math.max(0, Math.floor(campaign.discountValue));
      if (scope.size > 0) discount = Math.min(discount, eligibleSubtotal);
      break;
    }
    case 'free_product': {
      if (!campaign.productId) return 0;
      const match = items.find(
        (item) => item.productId === campaign.productId && Math.floor(item.quantity ?? 0) > 0,
      );
      if (!match) return 0;
      discount = Math.max(0, Math.round(match.unitPriceKurus));
      break;
    }
    case 'second_item': {
      const percent = Math.min(100, Math.max(0, Math.floor(campaign.discountValue)));
      if (eligibleUnits.length < 2) return 0;
      eligibleUnits.sort((a, b) => b - a);
      for (let i = 1; i < eligibleUnits.length; i += 2) {
        discount += Math.floor((eligibleUnits[i] * percent) / 100);
      }
      break;
    }
    default:
      return 0;
  }

  return Math.max(0, Math.min(discount, cap));
}
