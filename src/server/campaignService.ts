import { and, asc, desc, eq, ne, sql, type SQL } from 'drizzle-orm';
import { db } from '../db/index.ts';
import {
  campaignProducts,
  campaignRedemptions,
  campaigns,
  coupons,
  orders,
  products,
  users,
} from '../db/schema.ts';
import {
  calculateCampaignDiscount,
  getIstanbulNowParts,
  isCampaignDateRangeActive,
  isCampaignWithinSchedule,
  normalizeCampaignCode,
  type CampaignDiscountType,
} from '../utils/campaigns.ts';
import { formatTRY } from '../utils/pricing.ts';

export type CampaignRow = typeof campaigns.$inferSelect;
export type CouponRow = typeof coupons.$inferSelect;

/** Kampanya / kupon iş kuralı ihlallerinde fırlatılan hata (kullanıcıya gösterilebilir mesaj). */
export class CampaignRuleError extends Error {}

export interface CampaignOrderItem {
  productId: number;
  unitPriceKurus: number;
  extrasTotalKurus: number;
  quantity: number;
}

export interface CampaignEvaluationContext {
  memberUserId: number | null;
  items: CampaignOrderItem[];
  subtotalKurus: number;
  /** Ödül indirimi sonrası kalan, kampanyanın indirebileceği azami tutar (kuruş) */
  maxDiscountKurus: number;
  now?: Date;
}

export interface AppliedCampaign {
  campaign: CampaignRow;
  coupon: CouponRow | null;
  discountKurus: number;
  code: string;
  autoApplied: boolean;
}

async function countActiveRedemptions(where: SQL | undefined): Promise<number> {
  const [row] = await db
    .select({ value: sql<number>`count(*)::int`.mapWith(Number) })
    .from(campaignRedemptions)
    .where(and(eq(campaignRedemptions.status, 'active'), where));
  return row?.value ?? 0;
}

async function getCampaignProductIds(campaignId: number): Promise<number[]> {
  const rows = await db
    .select({ productId: campaignProducts.productId })
    .from(campaignProducts)
    .where(eq(campaignProducts.campaignId, campaignId));
  return rows.map((row) => row.productId);
}

function isBirthdayToday(birthDate: string | null, now: Date): boolean {
  if (!birthDate) return false;
  const match = /^\d{4}-(\d{2})-(\d{2})$/.exec(birthDate.trim());
  if (!match) return false;
  const { date } = getIstanbulNowParts(now);
  return date.slice(5) === `${match[1]}-${match[2]}`;
}

function campaignCalculationInput(campaign: CampaignRow, productIds: number[]) {
  return {
    discountType: campaign.discountType as CampaignDiscountType,
    discountValue: campaign.discountValue,
    productId: campaign.productId,
    productIds,
  };
}

async function campaignNotApplicableMessage(campaign: CampaignRow): Promise<string> {
  if (campaign.discountType === 'free_product') {
    if (!campaign.productId) return 'Bu kampanya şu anda kullanılamıyor.';
    const [prod] = await db
      .select({ name: products.name })
      .from(products)
      .where(eq(products.id, campaign.productId))
      .limit(1);
    return `Bu kampanyadan yararlanmak için sepetinizde ${prod?.name ?? 'ilgili ürün'} bulunmalıdır.`;
  }
  if (campaign.discountType === 'second_item') {
    return 'Bu kampanya için sepetinizde en az 2 adet uygun ürün bulunmalıdır.';
  }
  return 'Bu kampanya sepetinizdeki ürünler için geçerli değildir.';
}

async function assertCampaignEligible(
  campaign: CampaignRow,
  productIds: number[],
  ctx: CampaignEvaluationContext,
  coupon: CouponRow | null,
): Promise<void> {
  if (!campaign.isActive) {
    throw new CampaignRuleError('Bu kampanya şu anda aktif değil.');
  }

  const now = ctx.now ?? new Date();
  if (!isCampaignWithinSchedule(campaign, now)) {
    if (campaign.validFrom && now.getTime() < new Date(campaign.validFrom).getTime()) {
      throw new CampaignRuleError('Bu kampanya henüz başlamadı.');
    }
    if (campaign.validUntil && now.getTime() > new Date(campaign.validUntil).getTime()) {
      throw new CampaignRuleError('Bu kampanyanın süresi doldu.');
    }
    throw new CampaignRuleError('Bu kampanya yalnızca belirtilen gün ve saatlerde geçerlidir.');
  }

  if (campaign.minOrderKurus > 0 && ctx.subtotalKurus < campaign.minOrderKurus) {
    throw new CampaignRuleError(
      `Bu kampanya ${formatTRY(campaign.minOrderKurus)} ve üzeri siparişlerde geçerlidir.`,
    );
  }

  if (campaign.firstOrderOnly) {
    if (!ctx.memberUserId) {
      throw new CampaignRuleError('İlk sipariş kampanyasından yararlanmak için giriş yapmalısınız.');
    }
    const [row] = await db
      .select({ value: sql<number>`count(*)::int`.mapWith(Number) })
      .from(orders)
      .where(and(eq(orders.userId, ctx.memberUserId), ne(orders.status, 'cancelled')));
    if ((row?.value ?? 0) > 0) {
      throw new CampaignRuleError('Bu kampanya yalnızca ilk siparişinizde geçerlidir.');
    }
  }

  if (campaign.birthdayOnly) {
    if (!ctx.memberUserId) {
      throw new CampaignRuleError('Doğum günü kampanyasından yararlanmak için giriş yapmalısınız.');
    }
    const [user] = await db
      .select({ birthDate: users.birthDate })
      .from(users)
      .where(eq(users.id, ctx.memberUserId))
      .limit(1);
    if (!user?.birthDate) {
      throw new CampaignRuleError(
        'Doğum günü kampanyasından yararlanmak için hesabınıza doğum tarihinizi eklemelisiniz.',
      );
    }
    if (!isBirthdayToday(user.birthDate, now)) {
      throw new CampaignRuleError('Bu kampanya yalnızca doğum gününüzde geçerlidir.');
    }
  }

  if (campaign.usageLimit != null) {
    const used = await countActiveRedemptions(eq(campaignRedemptions.campaignId, campaign.id));
    if (used >= campaign.usageLimit) {
      throw new CampaignRuleError('Bu kampanyanın kullanım limiti dolmuştur.');
    }
  }

  if (campaign.usagePerUser != null) {
    if (!ctx.memberUserId) {
      throw new CampaignRuleError('Bu kampanyadan yararlanmak için giriş yapmalısınız.');
    }
    const used = await countActiveRedemptions(
      and(eq(campaignRedemptions.campaignId, campaign.id), eq(campaignRedemptions.userId, ctx.memberUserId)),
    );
    if (used >= campaign.usagePerUser) {
      throw new CampaignRuleError('Bu kampanyadan kullanım hakkınızı doldurdunuz.');
    }
  }

  if (coupon) {
    const used = await countActiveRedemptions(eq(campaignRedemptions.couponId, coupon.id));
    if (used >= coupon.maxUses) {
      throw new CampaignRuleError('Bu kuponun kullanım limiti dolmuştur.');
    }
  }
}

function computeDiscount(campaign: CampaignRow, productIds: number[], ctx: CampaignEvaluationContext): number {
  return calculateCampaignDiscount(
    campaignCalculationInput(campaign, productIds),
    ctx.items,
    ctx.subtotalKurus,
    ctx.maxDiscountKurus,
  );
}

/** Kullanıcının girdiği kampanya veya kişiye özel kupon kodunu değerlendirir. */
export async function evaluateCampaignCode(
  rawCode: string,
  ctx: CampaignEvaluationContext,
): Promise<AppliedCampaign> {
  const code = normalizeCampaignCode(rawCode);
  if (!code) throw new CampaignRuleError('Lütfen bir indirim kodu girin.');

  const now = ctx.now ?? new Date();
  const [coupon] = await db.select().from(coupons).where(eq(coupons.code, code)).limit(1);

  let campaign: CampaignRow | undefined;
  if (coupon) {
    if (!ctx.memberUserId) {
      throw new CampaignRuleError('Bu kuponu kullanmak için müşteri hesabınızla giriş yapmalısınız.');
    }
    if (coupon.userId !== ctx.memberUserId) {
      throw new CampaignRuleError('Bu kupon başka bir müşteriye özel tanımlanmıştır.');
    }
    if (!coupon.isActive) {
      throw new CampaignRuleError('Bu kupon pasif durumdadır.');
    }
    if (coupon.expiresAt && now.getTime() > new Date(coupon.expiresAt).getTime()) {
      throw new CampaignRuleError('Bu kuponun süresi dolmuştur.');
    }
    [campaign] = await db.select().from(campaigns).where(eq(campaigns.id, coupon.campaignId)).limit(1);
    if (!campaign) throw new CampaignRuleError('Bu kupona bağlı kampanya bulunamadı.');
  } else {
    [campaign] = await db.select().from(campaigns).where(eq(campaigns.code, code)).limit(1);
    if (!campaign) throw new CampaignRuleError('Geçersiz indirim kodu.');
    if (!campaign.isPublic) {
      throw new CampaignRuleError(
        'Bu kampanya kodu herkese açık değildir. Size özel tanımlanan kupon kodunu kullanın.',
      );
    }
  }

  const productIds = await getCampaignProductIds(campaign.id);
  await assertCampaignEligible(campaign, productIds, ctx, coupon);

  const discountKurus = computeDiscount(campaign, productIds, ctx);
  if (discountKurus <= 0) {
    throw new CampaignRuleError(await campaignNotApplicableMessage(campaign));
  }

  return { campaign, coupon, discountKurus, code: coupon ? coupon.code : campaign.code, autoApplied: false };
}

/** Kod girilmediğinde otomatik uygulanan kampanyalardan en yüksek indirimi seçer. */
export async function evaluateAutoApplyCampaign(ctx: CampaignEvaluationContext): Promise<AppliedCampaign | null> {
  const candidates = await db
    .select()
    .from(campaigns)
    .where(and(eq(campaigns.isActive, true), eq(campaigns.autoApply, true), eq(campaigns.isPublic, true)))
    .orderBy(asc(campaigns.id));

  let best: AppliedCampaign | null = null;
  for (const campaign of candidates) {
    try {
      const productIds = await getCampaignProductIds(campaign.id);
      await assertCampaignEligible(campaign, productIds, ctx, null);
      const discountKurus = computeDiscount(campaign, productIds, ctx);
      if (discountKurus > 0 && (!best || discountKurus > best.discountKurus)) {
        best = { campaign, coupon: null, discountKurus, code: campaign.code, autoApplied: true };
      }
    } catch (error) {
      if (!(error instanceof CampaignRuleError)) throw error;
      // otomatik kampanyada uygun olmayan aday sessizce atlanır
    }
  }
  return best;
}

export interface PublicCampaignView {
  id: number;
  name: string;
  description: string;
  code: string;
  discountType: string;
  discountValue: number;
  productId: number | null;
  productName: string | null;
  minOrderKurus: number;
  firstOrderOnly: boolean;
  birthdayOnly: boolean;
  autoApply: boolean;
  validFrom: Date | null;
  validUntil: Date | null;
  daysOfWeek: string;
  startTime: string;
  endTime: string;
  remainingUses: number | null;
  currentlyValid: boolean;
}

/** Ana sayfada gösterilecek herkese açık, aktif ve süresi dolmamış kampanyalar. */
export async function listPublicActiveCampaigns(now: Date = new Date()): Promise<PublicCampaignView[]> {
  const rows = await db
    .select({
      id: campaigns.id,
      name: campaigns.name,
      description: campaigns.description,
      code: campaigns.code,
      discountType: campaigns.discountType,
      discountValue: campaigns.discountValue,
      productId: campaigns.productId,
      productName: products.name,
      minOrderKurus: campaigns.minOrderKurus,
      usageLimit: campaigns.usageLimit,
      firstOrderOnly: campaigns.firstOrderOnly,
      birthdayOnly: campaigns.birthdayOnly,
      autoApply: campaigns.autoApply,
      isPublic: campaigns.isPublic,
      isActive: campaigns.isActive,
      validFrom: campaigns.validFrom,
      validUntil: campaigns.validUntil,
      daysOfWeek: campaigns.daysOfWeek,
      startTime: campaigns.startTime,
      endTime: campaigns.endTime,
    })
    .from(campaigns)
    .leftJoin(products, eq(campaigns.productId, products.id))
    .where(and(eq(campaigns.isActive, true), eq(campaigns.isPublic, true)))
    .orderBy(desc(campaigns.autoApply), asc(campaigns.id));

  const usageRows = await db
    .select({
      campaignId: campaignRedemptions.campaignId,
      value: sql<number>`count(*)::int`.mapWith(Number),
    })
    .from(campaignRedemptions)
    .where(eq(campaignRedemptions.status, 'active'))
    .groupBy(campaignRedemptions.campaignId);
  const usageMap = new Map(usageRows.map((row) => [row.campaignId, row.value]));

  return rows
    .filter((row) => isCampaignDateRangeActive(row, now))
    .filter((row) => {
      if (row.usageLimit == null) return true;
      return (usageMap.get(row.id) ?? 0) < row.usageLimit;
    })
    .map((row) => {
      const used = usageMap.get(row.id) ?? 0;
      return {
        id: row.id,
        name: row.name,
        description: row.description,
        code: row.code,
        discountType: row.discountType,
        discountValue: row.discountValue,
        productId: row.productId,
        productName: row.productName,
        minOrderKurus: row.minOrderKurus,
        firstOrderOnly: row.firstOrderOnly,
        birthdayOnly: row.birthdayOnly,
        autoApply: row.autoApply,
        validFrom: row.validFrom,
        validUntil: row.validUntil,
        daysOfWeek: row.daysOfWeek,
        startTime: row.startTime,
        endTime: row.endTime,
        remainingUses: row.usageLimit != null ? Math.max(0, row.usageLimit - used) : null,
        currentlyValid: isCampaignWithinSchedule(row, now),
      };
    });
}

export interface CampaignView {
  campaign: CampaignRow;
  productIds: number[];
  productName: string | null;
  redemptionCount: number;
  couponCount: number;
}

export async function listCampaignsForAdmin(): Promise<CampaignView[]> {
  const rows = await db
    .select({
      campaign: campaigns,
      productName: products.name,
    })
    .from(campaigns)
    .leftJoin(products, eq(campaigns.productId, products.id))
    .orderBy(desc(campaigns.createdAt), desc(campaigns.id));

  const [productRows, usageRows, couponRows] = await Promise.all([
    db.select({ campaignId: campaignProducts.campaignId, productId: campaignProducts.productId }).from(campaignProducts),
    db
      .select({
        campaignId: campaignRedemptions.campaignId,
        value: sql<number>`count(*)::int`.mapWith(Number),
      })
      .from(campaignRedemptions)
      .where(eq(campaignRedemptions.status, 'active'))
      .groupBy(campaignRedemptions.campaignId),
    db
      .select({
        campaignId: coupons.campaignId,
        value: sql<number>`count(*)::int`.mapWith(Number),
      })
      .from(coupons)
      .groupBy(coupons.campaignId),
  ]);

  const productMap = new Map<number, number[]>();
  for (const row of productRows) {
    const list = productMap.get(row.campaignId) ?? [];
    list.push(row.productId);
    productMap.set(row.campaignId, list);
  }
  const usageMap = new Map(usageRows.map((row) => [row.campaignId, row.value]));
  const couponMap = new Map(couponRows.map((row) => [row.campaignId, row.value]));

  return rows.map(({ campaign, productName }) => ({
    campaign,
    productIds: productMap.get(campaign.id) ?? [],
    productName: productName ?? null,
    redemptionCount: usageMap.get(campaign.id) ?? 0,
    couponCount: couponMap.get(campaign.id) ?? 0,
  }));
}

export async function getCampaignView(campaignId: number): Promise<CampaignView | null> {
  const [row] = await db
    .select({ campaign: campaigns, productName: products.name })
    .from(campaigns)
    .leftJoin(products, eq(campaigns.productId, products.id))
    .where(eq(campaigns.id, campaignId))
    .limit(1);
  if (!row) return null;
  const productIds = await getCampaignProductIds(campaignId);
  return {
    campaign: row.campaign,
    productIds,
    productName: row.productName ?? null,
    redemptionCount: 0,
    couponCount: 0,
  };
}

export interface CouponView {
  id: number;
  campaignId: number;
  campaignName: string | null;
  campaignCode: string | null;
  userId: number;
  customerName: string | null;
  customerEmail: string | null;
  code: string;
  maxUses: number;
  usedCount: number;
  isActive: boolean;
  expiresAt: Date | null;
  createdAt: Date;
}

export async function listCoupons(filters: { campaignId?: number; userId?: number } = {}): Promise<CouponView[]> {
  const conditions = [];
  if (filters.campaignId) conditions.push(eq(coupons.campaignId, filters.campaignId));
  if (filters.userId) conditions.push(eq(coupons.userId, filters.userId));

  const rows = await db
    .select({
      id: coupons.id,
      campaignId: coupons.campaignId,
      campaignName: campaigns.name,
      campaignCode: campaigns.code,
      userId: coupons.userId,
      customerName: users.fullName,
      customerEmail: users.email,
      code: coupons.code,
      maxUses: coupons.maxUses,
      isActive: coupons.isActive,
      expiresAt: coupons.expiresAt,
      createdAt: coupons.createdAt,
    })
    .from(coupons)
    .leftJoin(campaigns, eq(coupons.campaignId, campaigns.id))
    .leftJoin(users, eq(coupons.userId, users.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(coupons.createdAt), desc(coupons.id));

  const usageRows = await db
    .select({
      couponId: campaignRedemptions.couponId,
      value: sql<number>`count(*)::int`.mapWith(Number),
    })
    .from(campaignRedemptions)
    .where(eq(campaignRedemptions.status, 'active'))
    .groupBy(campaignRedemptions.couponId);
  const usageMap = new Map(usageRows.map((row) => [row.couponId, row.value]));

  return rows.map((row) => ({ ...row, usedCount: usageMap.get(row.id) ?? 0 }));
}

export interface RedemptionView {
  id: number;
  campaignId: number | null;
  couponId: number | null;
  userId: number | null;
  orderId: number | null;
  campaignNameSnapshot: string;
  codeSnapshot: string;
  discountKurus: number;
  status: string;
  createdAt: Date;
  cancelledAt: Date | null;
  customerName: string | null;
  customerEmail: string | null;
  orderNumber: string | null;
  orderStatus: string | null;
}

export async function listCampaignRedemptions(
  filters: { campaignId?: number; couponId?: number; userId?: number; status?: string; limit?: number } = {},
): Promise<RedemptionView[]> {
  const conditions = [];
  if (filters.campaignId) conditions.push(eq(campaignRedemptions.campaignId, filters.campaignId));
  if (filters.couponId) conditions.push(eq(campaignRedemptions.couponId, filters.couponId));
  if (filters.userId) conditions.push(eq(campaignRedemptions.userId, filters.userId));
  if (filters.status === 'active' || filters.status === 'cancelled') {
    conditions.push(eq(campaignRedemptions.status, filters.status));
  }
  const limit = Math.min(Math.max(filters.limit ?? 200, 1), 500);

  return db
    .select({
      id: campaignRedemptions.id,
      campaignId: campaignRedemptions.campaignId,
      couponId: campaignRedemptions.couponId,
      userId: campaignRedemptions.userId,
      orderId: campaignRedemptions.orderId,
      campaignNameSnapshot: campaignRedemptions.campaignNameSnapshot,
      codeSnapshot: campaignRedemptions.codeSnapshot,
      discountKurus: campaignRedemptions.discountKurus,
      status: campaignRedemptions.status,
      createdAt: campaignRedemptions.createdAt,
      cancelledAt: campaignRedemptions.cancelledAt,
      customerName: users.fullName,
      customerEmail: users.email,
      orderNumber: orders.orderNumber,
      orderStatus: orders.status,
    })
    .from(campaignRedemptions)
    .leftJoin(users, eq(campaignRedemptions.userId, users.id))
    .leftJoin(orders, eq(campaignRedemptions.orderId, orders.id))
    .where(conditions.length > 0 ? and(...conditions) : undefined)
    .orderBy(desc(campaignRedemptions.createdAt), desc(campaignRedemptions.id))
    .limit(limit);
}
