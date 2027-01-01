import crypto from 'node:crypto';
import type { Router } from 'express';
import { and, eq, inArray, ne } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import { campaignProducts, campaigns, coupons, products, users } from '../db/schema.ts';
import {
  CAMPAIGN_CODE_REGEX,
  isValidTimeString,
  normalizeCampaignCode,
  serializeDaysOfWeek,
} from '../utils/campaigns.ts';
import {
  getCampaignView,
  listCampaignRedemptions,
  listCampaignsForAdmin,
  listCoupons,
} from './campaignService.ts';

const campaignSchema = z.object({
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(500).optional().default(''),
  code: z.string().trim().min(3).max(30),
  discountType: z.enum(['percentage', 'fixed', 'free_product', 'second_item']),
  discountValue: z.number().int().min(0).max(100000000).optional().default(0),
  productId: z.number().int().positive().nullable().optional(),
  productIds: z.array(z.number().int().positive()).max(200).optional().default([]),
  minOrderKurus: z.number().int().min(0).max(100000000).optional().default(0),
  usageLimit: z.number().int().min(1).max(1000000).nullable().optional(),
  usagePerUser: z.number().int().min(1).max(1000000).nullable().optional(),
  firstOrderOnly: z.boolean().optional().default(false),
  birthdayOnly: z.boolean().optional().default(false),
  autoApply: z.boolean().optional().default(false),
  isPublic: z.boolean().optional().default(true),
  isActive: z.boolean().optional().default(true),
  validFrom: z.string().trim().nullable().optional(),
  validUntil: z.string().trim().nullable().optional(),
  daysOfWeek: z.array(z.number().int().min(0).max(6)).optional().default([]),
  startTime: z.string().trim().optional().default(''),
  endTime: z.string().trim().optional().default(''),
});

type CampaignInput = z.infer<typeof campaignSchema>;

interface NormalizedCampaign {
  name: string;
  description: string;
  code: string;
  discountType: 'percentage' | 'fixed' | 'free_product' | 'second_item';
  discountValue: number;
  productId: number | null;
  minOrderKurus: number;
  usageLimit: number | null;
  usagePerUser: number | null;
  firstOrderOnly: boolean;
  birthdayOnly: boolean;
  autoApply: boolean;
  isPublic: boolean;
  isActive: boolean;
  validFrom: Date | null;
  validUntil: Date | null;
  daysOfWeek: string;
  startTime: string;
  endTime: string;
}

function parseOptionalDate(value: string | null | undefined, label: string): Date | null | 'error' {
  if (value === null || value === undefined) return null;
  const text = value.trim();
  if (!text) return null;
  const date = new Date(text);
  if (Number.isNaN(date.getTime())) return 'error';
  void label;
  return date;
}

function isUniqueViolation(error: unknown): boolean {
  const candidates = [error, (error as { cause?: unknown } | null)?.cause];
  return candidates.some(
    (candidate) =>
      typeof candidate === 'object' &&
      candidate !== null &&
      (candidate as { code?: string }).code === '23505',
  );
}

async function normalizeCampaignInput(
  input: CampaignInput,
  existingCampaignId: number | null,
): Promise<{ error: string; status?: number } | { value: NormalizedCampaign; productIds: number[] }> {
  const code = normalizeCampaignCode(input.code);
  if (!CAMPAIGN_CODE_REGEX.test(code)) {
    return { error: 'Kampanya kodu 3-30 karakter olmalı; yalnızca harf, rakam, tire ve alt çizgi içerebilir.' };
  }

  const [sameCode] = await db
    .select({ id: campaigns.id })
    .from(campaigns)
    .where(existingCampaignId ? and(eq(campaigns.code, code), ne(campaigns.id, existingCampaignId)) : eq(campaigns.code, code))
    .limit(1);
  if (sameCode) {
    return { error: 'Bu kampanya kodu zaten kullanılıyor.', status: 409 };
  }
  const [couponCode] = await db.select({ id: coupons.id }).from(coupons).where(eq(coupons.code, code)).limit(1);
  if (couponCode) {
    return { error: 'Bu kod bir kupon tarafından kullanılıyor.', status: 409 };
  }

  let discountValue = input.discountValue ?? 0;
  let productId: number | null = null;
  let productIds: number[] = [];

  switch (input.discountType) {
    case 'percentage':
    case 'second_item': {
      if (discountValue < 1 || discountValue > 100) {
        return { error: 'Yüzde indirim 1 ile 100 arasında olmalıdır.' };
      }
      break;
    }
    case 'fixed': {
      if (discountValue < 100) {
        return { error: 'Sabit indirim tutarı en az 1 TL olmalıdır.' };
      }
      break;
    }
    case 'free_product': {
      if (!input.productId) {
        return { error: 'Ücretsiz ürün kampanyası için bir ürün seçmelisiniz.' };
      }
      const [prod] = await db
        .select({ id: products.id })
        .from(products)
        .where(eq(products.id, input.productId))
        .limit(1);
      if (!prod) return { error: 'Seçilen ürün bulunamadı.' };
      productId = prod.id;
      discountValue = 0;
      break;
    }
  }

  if (input.discountType !== 'free_product') {
    const requested = Array.from(new Set(input.productIds ?? []));
    if (requested.length > 0) {
      const found = await db
        .select({ id: products.id })
        .from(products)
        .where(inArray(products.id, requested));
      if (found.length !== requested.length) {
        return { error: 'Seçilen ürünlerden biri bulunamadı.' };
      }
      productIds = found.map((row) => row.id);
    }
  }

  const validFrom = parseOptionalDate(input.validFrom, 'Başlangıç');
  const validUntil = parseOptionalDate(input.validUntil, 'Bitiş');
  if (validFrom === 'error' || validUntil === 'error') {
    return { error: 'Başlangıç ve bitiş tarihleri geçerli olmalıdır.' };
  }
  if (validFrom && validUntil && validFrom.getTime() >= validUntil.getTime()) {
    return { error: 'Bitiş tarihi başlangıç tarihinden sonra olmalıdır.' };
  }

  const startTime = input.startTime ?? '';
  const endTime = input.endTime ?? '';
  if (!startTime && !endTime) {
    // gün boyu
  } else if (isValidTimeString(startTime) && isValidTimeString(endTime)) {
    if (startTime === endTime) {
      return { error: 'Başlangıç ve bitiş saati aynı olamaz.' };
    }
  } else {
    return { error: 'Başlangıç ve bitiş saatlerini birlikte ve SS:DD biçiminde girin.' };
  }

  const isPublic = input.isPublic ?? true;
  const autoApply = input.autoApply ?? false;
  if (autoApply && !isPublic) {
    return { error: 'Otomatik uygulanan kampanyalar herkese açık olmalıdır.' };
  }

  return {
    value: {
      name: input.name,
      description: input.description ?? '',
      code,
      discountType: input.discountType,
      discountValue,
      productId,
      minOrderKurus: input.minOrderKurus ?? 0,
      usageLimit: input.usageLimit ?? null,
      usagePerUser: input.usagePerUser ?? null,
      firstOrderOnly: input.firstOrderOnly ?? false,
      birthdayOnly: input.birthdayOnly ?? false,
      autoApply,
      isPublic,
      isActive: input.isActive ?? true,
      validFrom,
      validUntil,
      daysOfWeek: serializeDaysOfWeek(input.daysOfWeek ?? []),
      startTime,
      endTime,
    },
    productIds,
  };
}

function generateCouponCode(campaignCode: string): string {
  const alphabet = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let suffix = '';
  const bytes = crypto.randomBytes(6);
  for (let i = 0; i < 6; i++) suffix += alphabet[bytes[i] % alphabet.length];
  const base = campaignCode.replace(/[^A-Z0-9]/g, '').slice(0, 30 - 7);
  return `${base}-${suffix}`;
}

const couponCreateSchema = z.object({
  campaignId: z.number().int().positive(),
  userId: z.number().int().positive(),
  code: z.string().trim().max(30).optional().default(''),
  maxUses: z.number().int().min(1).max(1000).optional().default(1),
  expiresAt: z.string().trim().nullable().optional(),
});

const couponUpdateSchema = z.object({
  isActive: z.boolean().optional(),
  maxUses: z.number().int().min(1).max(1000).optional(),
  expiresAt: z.string().trim().nullable().optional(),
});

/**
 * Kampanya ve kupon yönetimi uçları. Yalnızca adminRouter (requireAdmin) üzerine kaydedilir.
 */
export function registerCampaignAdminRoutes(adminRouter: Router) {
  adminRouter.get('/campaigns', async (_req, res) => {
    try {
      const rows = await listCampaignsForAdmin();
      res.json({
        campaigns: rows.map((row) => ({ ...row.campaign, productIds: row.productIds, productName: row.productName, redemptionCount: row.redemptionCount, couponCount: row.couponCount })),
      });
    } catch (error) {
      console.error('Campaigns fetch error:', error);
      res.status(500).json({ error: 'Kampanyalar yüklenemedi.' });
    }
  });

  adminRouter.post('/campaigns', async (req, res) => {
    const parsed = campaignSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Lütfen kampanya bilgilerini geçerli şekilde doldurun.' });
      return;
    }
    const normalized = await normalizeCampaignInput(parsed.data, null);
    if ('error' in normalized) {
      res.status(normalized.status ?? 400).json({ error: normalized.error });
      return;
    }
    try {
      const created = await db.transaction(async (tx) => {
        const [row] = await tx.insert(campaigns).values(normalized.value).returning();
        if (normalized.productIds.length > 0) {
          await tx.insert(campaignProducts).values(
            normalized.productIds.map((productId) => ({ campaignId: row.id, productId })),
          );
        }
        return row;
      });
      res.status(201).json({ campaign: { ...created, productIds: normalized.productIds }, message: 'Kampanya oluşturuldu.' });
    } catch (error) {
      console.error('Campaign create error:', error);
      if (isUniqueViolation(error)) {
        res.status(409).json({ error: 'Bu kampanya kodu zaten kullanılıyor.' });
        return;
      }
      res.status(500).json({ error: 'Kampanya eklenemedi.' });
    }
  });

  adminRouter.put('/campaigns/:id', async (req, res) => {
    const id = Number(req.params.id);
    const parsed = campaignSchema.safeParse(req.body);
    if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
      res.status(400).json({ error: 'Geçersiz kampanya bilgisi.' });
      return;
    }
    try {
      const existing = await getCampaignView(id);
      if (!existing) {
        res.status(404).json({ error: 'Kampanya bulunamadı.' });
        return;
      }
      const normalized = await normalizeCampaignInput(parsed.data, id);
      if ('error' in normalized) {
        res.status(normalized.status ?? 400).json({ error: normalized.error });
        return;
      }
      const updated = await db.transaction(async (tx) => {
        const [row] = await tx
          .update(campaigns)
          .set({ ...normalized.value, updatedAt: new Date() })
          .where(eq(campaigns.id, id))
          .returning();
        await tx.delete(campaignProducts).where(eq(campaignProducts.campaignId, id));
        if (normalized.productIds.length > 0) {
          await tx.insert(campaignProducts).values(
            normalized.productIds.map((productId) => ({ campaignId: id, productId })),
          );
        }
        return row;
      });
      res.json({ campaign: { ...updated, productIds: normalized.productIds }, message: 'Kampanya güncellendi.' });
    } catch (error) {
      console.error('Campaign update error:', error);
      if (isUniqueViolation(error)) {
        res.status(409).json({ error: 'Bu kampanya kodu zaten kullanılıyor.' });
        return;
      }
      res.status(500).json({ error: 'Kampanya güncellenemedi.' });
    }
  });

  adminRouter.patch('/campaigns/:id/status', async (req, res) => {
    const id = Number(req.params.id);
    const parsed = z.object({ isActive: z.boolean() }).safeParse(req.body);
    if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
      res.status(400).json({ error: 'Geçersiz kampanya durumu.' });
      return;
    }
    try {
      const [row] = await db
        .update(campaigns)
        .set({ isActive: parsed.data.isActive, updatedAt: new Date() })
        .where(eq(campaigns.id, id))
        .returning({ id: campaigns.id, isActive: campaigns.isActive });
      if (!row) {
        res.status(404).json({ error: 'Kampanya bulunamadı.' });
        return;
      }
      res.json({
        campaign: row,
        message: row.isActive ? 'Kampanya aktifleştirildi.' : 'Kampanya pasifleştirildi.',
      });
    } catch (error) {
      console.error('Campaign status error:', error);
      res.status(500).json({ error: 'Kampanya durumu güncellenemedi.' });
    }
  });

  adminRouter.delete('/campaigns/:id', async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Geçersiz kampanya ID.' });
      return;
    }
    try {
      const [row] = await db.delete(campaigns).where(eq(campaigns.id, id)).returning({ id: campaigns.id });
      if (!row) {
        res.status(404).json({ error: 'Kampanya bulunamadı.' });
        return;
      }
      res.json({ message: 'Kampanya ve bağlı kuponları silindi.' });
    } catch (error) {
      console.error('Campaign delete error:', error);
      res.status(500).json({ error: 'Kampanya silinemedi.' });
    }
  });

  // Kullanım geçmişi (kampanya / kupon kullanımları)
  adminRouter.get('/campaigns/redemptions', async (req, res) => {
    try {
      const campaignId = Number(req.query.campaignId);
      const couponId = Number(req.query.couponId);
      const userId = Number(req.query.userId);
      const limit = Number(req.query.limit);
      const status = typeof req.query.status === 'string' ? req.query.status.trim() : '';
      const rows = await listCampaignRedemptions({
        campaignId: Number.isInteger(campaignId) && campaignId > 0 ? campaignId : undefined,
        couponId: Number.isInteger(couponId) && couponId > 0 ? couponId : undefined,
        userId: Number.isInteger(userId) && userId > 0 ? userId : undefined,
        status: status || undefined,
        limit: Number.isInteger(limit) && limit > 0 ? limit : undefined,
      });
      res.json({ redemptions: rows });
    } catch (error) {
      console.error('Campaign redemptions fetch error:', error);
      res.status(500).json({ error: 'Kampanya kullanım geçmişi yüklenemedi.' });
    }
  });

  // Kişiye özel kuponlar
  adminRouter.get('/coupons', async (req, res) => {
    try {
      const campaignId = Number(req.query.campaignId);
      const userId = Number(req.query.userId);
      const rows = await listCoupons({
        campaignId: Number.isInteger(campaignId) && campaignId > 0 ? campaignId : undefined,
        userId: Number.isInteger(userId) && userId > 0 ? userId : undefined,
      });
      res.json({ coupons: rows });
    } catch (error) {
      console.error('Coupons fetch error:', error);
      res.status(500).json({ error: 'Kuponlar yüklenemedi.' });
    }
  });

  adminRouter.post('/coupons', async (req, res) => {
    const parsed = couponCreateSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Lütfen kupon bilgilerini geçerli şekilde doldurun.' });
      return;
    }
    const data = parsed.data;
    try {
      const [campaign] = await db.select().from(campaigns).where(eq(campaigns.id, data.campaignId)).limit(1);
      if (!campaign) {
        res.status(404).json({ error: 'Kampanya bulunamadı.' });
        return;
      }
      const [user] = await db
        .select({ id: users.id, fullName: users.fullName })
        .from(users)
        .where(eq(users.id, data.userId))
        .limit(1);
      if (!user) {
        res.status(404).json({ error: 'Müşteri bulunamadı.' });
        return;
      }

      const expiresAt = parseOptionalDate(data.expiresAt, 'Bitiş');
      if (expiresAt === 'error') {
        res.status(400).json({ error: 'Kupon son kullanım tarihi geçerli olmalıdır.' });
        return;
      }

      let code = data.code ? normalizeCampaignCode(data.code) : '';
      if (code) {
        if (!CAMPAIGN_CODE_REGEX.test(code)) {
          res.status(400).json({ error: 'Kupon kodu 3-30 karakter olmalı; yalnızca harf, rakam, tire ve alt çizgi içerebilir.' });
          return;
        }
        const [inCampaigns] = await db.select({ id: campaigns.id }).from(campaigns).where(eq(campaigns.code, code)).limit(1);
        const [inCoupons] = await db.select({ id: coupons.id }).from(coupons).where(eq(coupons.code, code)).limit(1);
        if (inCampaigns || inCoupons) {
          res.status(409).json({ error: 'Bu kupon kodu zaten kullanılıyor.' });
          return;
        }
      } else {
        for (let attempt = 0; attempt < 10; attempt++) {
          const candidate = generateCouponCode(campaign.code);
          const [inCampaigns] = await db.select({ id: campaigns.id }).from(campaigns).where(eq(campaigns.code, candidate)).limit(1);
          const [inCoupons] = await db.select({ id: coupons.id }).from(coupons).where(eq(coupons.code, candidate)).limit(1);
          if (!inCampaigns && !inCoupons) {
            code = candidate;
            break;
          }
        }
        if (!code) {
          res.status(500).json({ error: 'Kupon kodu oluşturulamadı. Lütfen tekrar deneyin.' });
          return;
        }
      }

      const [created] = await db
        .insert(coupons)
        .values({
          campaignId: campaign.id,
          userId: user.id,
          code,
          maxUses: data.maxUses,
          expiresAt,
          isActive: true,
        })
        .returning();
      res.status(201).json({ coupon: { ...created, usedCount: 0, customerName: user.fullName, campaignName: campaign.name }, message: 'Kupon oluşturuldu.' });
    } catch (error) {
      console.error('Coupon create error:', error);
      if (isUniqueViolation(error)) {
        res.status(409).json({ error: 'Bu kupon kodu zaten kullanılıyor.' });
        return;
      }
      res.status(500).json({ error: 'Kupon eklenemedi.' });
    }
  });

  adminRouter.patch('/coupons/:id', async (req, res) => {
    const id = Number(req.params.id);
    const parsed = couponUpdateSchema.safeParse(req.body);
    if (!Number.isInteger(id) || id <= 0 || !parsed.success) {
      res.status(400).json({ error: 'Geçersiz kupon bilgisi.' });
      return;
    }
    try {
      const updates: { isActive?: boolean; maxUses?: number; expiresAt?: Date | null } = {};
      if (parsed.data.isActive !== undefined) updates.isActive = parsed.data.isActive;
      if (parsed.data.maxUses !== undefined) updates.maxUses = parsed.data.maxUses;
      if (parsed.data.expiresAt !== undefined) {
        const expiresAt = parseOptionalDate(parsed.data.expiresAt, 'Bitiş');
        if (expiresAt === 'error') {
          res.status(400).json({ error: 'Kupon son kullanım tarihi geçerli olmalıdır.' });
          return;
        }
        updates.expiresAt = expiresAt;
      }
      if (Object.keys(updates).length === 0) {
        res.status(400).json({ error: 'Güncellenecek bir alan girin.' });
        return;
      }
      const [row] = await db.update(coupons).set(updates).where(eq(coupons.id, id)).returning();
      if (!row) {
        res.status(404).json({ error: 'Kupon bulunamadı.' });
        return;
      }
      res.json({ coupon: row, message: 'Kupon güncellendi.' });
    } catch (error) {
      console.error('Coupon update error:', error);
      res.status(500).json({ error: 'Kupon güncellenemedi.' });
    }
  });

  adminRouter.delete('/coupons/:id', async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id) || id <= 0) {
      res.status(400).json({ error: 'Geçersiz kupon ID.' });
      return;
    }
    try {
      const [row] = await db.delete(coupons).where(eq(coupons.id, id)).returning({ id: coupons.id });
      if (!row) {
        res.status(404).json({ error: 'Kupon bulunamadı.' });
        return;
      }
      res.json({ message: 'Kupon silindi.' });
    } catch (error) {
      console.error('Coupon delete error:', error);
      res.status(500).json({ error: 'Kupon silinemedi.' });
    }
  });
}
