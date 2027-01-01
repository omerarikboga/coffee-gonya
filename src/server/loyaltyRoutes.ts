import type { Router } from 'express';
import { and, desc, eq, gte, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  admins,
  loyaltyTransactions,
  orders,
  products,
  rewards,
  settings,
  users,
} from '../db/schema.ts';
import type { AuthRequest } from '../middleware/auth.ts';
import { LOYALTY_TX_TYPES } from '../utils/loyalty.ts';
import { getLoyaltySettings, listRewardsWithProduct } from './loyaltyService.ts';

async function upsertSetting(key: string, value: string) {
  await db
    .insert(settings)
    .values({ key, value, updatedAt: new Date() })
    .onConflictDoUpdate({
      target: settings.key,
      set: { value, updatedAt: new Date() },
    });
}

const loyaltySettingsSchema = z.object({
  enabled: z.boolean(),
  earnRate: z.number().int().min(0).max(100),
});

const rewardSchema = z.object({
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(400).optional().default(''),
  pointsCost: z.number().int().min(1).max(1000000),
  type: z.enum(['discount', 'free_product']),
  discountKurus: z.number().int().min(0).max(100000000).optional().default(0),
  productId: z.number().int().positive().nullable().optional(),
  isActive: z.boolean().optional().default(true),
  sortOrder: z.number().int().min(0).max(999).optional().default(0),
});

type RewardInput = z.infer<typeof rewardSchema>;

type NormalizedReward = {
  name: string;
  description: string;
  pointsCost: number;
  type: 'discount' | 'free_product';
  discountKurus: number;
  productId: number | null;
  isActive: boolean;
  sortOrder: number;
};

async function normalizeRewardInput(
  input: RewardInput,
): Promise<{ error: string } | { value: NormalizedReward }> {
  if (input.type === 'discount') {
    if (input.discountKurus < 100) {
      return { error: 'İndirim tutarı en az 1 TL olmalıdır.' };
    }
    return {
      value: {
        name: input.name,
        description: input.description ?? '',
        pointsCost: input.pointsCost,
        type: 'discount',
        discountKurus: input.discountKurus,
        productId: null,
        isActive: input.isActive ?? true,
        sortOrder: input.sortOrder ?? 0,
      },
    };
  }

  if (!input.productId) {
    return { error: 'Ücretsiz ürün ödülü için bir ürün seçmelisiniz.' };
  }
  const [prod] = await db
    .select({ id: products.id })
    .from(products)
    .where(eq(products.id, input.productId))
    .limit(1);
  if (!prod) {
    return { error: 'Seçilen ürün bulunamadı.' };
  }
  return {
    value: {
      name: input.name,
      description: input.description ?? '',
      pointsCost: input.pointsCost,
      type: 'free_product',
      discountKurus: 0,
      productId: prod.id,
      isActive: input.isActive ?? true,
      sortOrder: input.sortOrder ?? 0,
    },
  };
}

/**
 * Sadakat ve puan yönetimi uçları. Yalnızca adminRouter (requireAdmin) üzerine kaydedilir;
 * personel hesapları bu uçlara erişemez.
 */
export function registerLoyaltyAdminRoutes(adminRouter: Router) {
  // Puan kazanım ayarları
  adminRouter.get('/loyalty/settings', async (_req, res) => {
    try {
      const data = await getLoyaltySettings();
      res.json(data);
    } catch (error) {
      console.error('Loyalty settings fetch error:', error);
      res.status(500).json({ error: 'Sadakat ayarları yüklenemedi.' });
    }
  });

  adminRouter.put('/loyalty/settings', async (req, res) => {
    const parsed = loyaltySettingsSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Puan kazanım oranı 0 ile 100 arasında tam sayı olmalıdır.' });
      return;
    }
    try {
      await upsertSetting('loyalty_enabled', parsed.data.enabled ? 'true' : 'false');
      await upsertSetting('loyalty_earn_rate', String(parsed.data.earnRate));
      res.json({
        enabled: parsed.data.enabled,
        earnRate: parsed.data.earnRate,
        message: 'Sadakat ve puan ayarları kaydedildi.',
      });
    } catch (error) {
      console.error('Loyalty settings update error:', error);
      res.status(500).json({ error: 'Sadakat ayarları kaydedilemedi.' });
    }
  });

  // Ödül tanımlama (CRUD)
  adminRouter.get('/loyalty/rewards', async (_req, res) => {
    try {
      const rows = await listRewardsWithProduct();
      res.json({ rewards: rows });
    } catch (error) {
      console.error('Loyalty rewards fetch error:', error);
      res.status(500).json({ error: 'Ödüller yüklenemedi.' });
    }
  });

  adminRouter.post('/loyalty/rewards', async (req, res) => {
    const parsed = rewardSchema.safeParse(req.body);
    if (!parsed.success) {
      res.status(400).json({ error: 'Lütfen ödül bilgilerini geçerli şekilde doldurun.' });
      return;
    }
    const normalized = await normalizeRewardInput(parsed.data);
    if ('error' in normalized) {
      res.status(400).json({ error: normalized.error });
      return;
    }
    try {
      const [row] = await db.insert(rewards).values(normalized.value).returning();
      res.status(201).json({ reward: row, message: 'Ödül oluşturuldu.' });
    } catch (error) {
      console.error('Reward create error:', error);
      res.status(500).json({ error: 'Ödül eklenemedi.' });
    }
  });

  adminRouter.put('/loyalty/rewards/:id', async (req, res) => {
    const id = Number(req.params.id);
    const parsed = rewardSchema.safeParse(req.body);
    if (!Number.isInteger(id) || !parsed.success) {
      res.status(400).json({ error: 'Geçersiz ödül bilgisi.' });
      return;
    }
    const normalized = await normalizeRewardInput(parsed.data);
    if ('error' in normalized) {
      res.status(400).json({ error: normalized.error });
      return;
    }
    try {
      const [row] = await db
        .update(rewards)
        .set({ ...normalized.value, updatedAt: new Date() })
        .where(eq(rewards.id, id))
        .returning();
      if (!row) {
        res.status(404).json({ error: 'Ödül bulunamadı.' });
        return;
      }
      res.json({ reward: row, message: 'Ödül güncellendi.' });
    } catch (error) {
      console.error('Reward update error:', error);
      res.status(500).json({ error: 'Ödül güncellenemedi.' });
    }
  });

  adminRouter.delete('/loyalty/rewards/:id', async (req, res) => {
    const id = Number(req.params.id);
    if (!Number.isInteger(id)) {
      res.status(400).json({ error: 'Geçersiz ödül ID.' });
      return;
    }
    try {
      const [row] = await db.delete(rewards).where(eq(rewards.id, id)).returning({ id: rewards.id });
      if (!row) {
        res.status(404).json({ error: 'Ödül bulunamadı.' });
        return;
      }
      res.json({ message: 'Ödül silindi.' });
    } catch (error) {
      console.error('Reward delete error:', error);
      res.status(500).json({ error: 'Ödül silinemedi.' });
    }
  });

  // Müşteri puanları
  adminRouter.get('/loyalty/customers', async (_req, res) => {
    try {
      const [customerRows, aggregateRows] = await Promise.all([
        db
          .select({
            id: users.id,
            fullName: users.fullName,
            email: users.email,
            phone: users.phone,
            status: users.status,
            points: users.points,
            createdAt: users.createdAt,
          })
          .from(users)
          .orderBy(desc(users.points), desc(users.createdAt)),
        db
          .select({
            userId: loyaltyTransactions.userId,
            totalEarned:
              sql<number>`coalesce(sum(case when ${loyaltyTransactions.points} > 0 then ${loyaltyTransactions.points} else 0 end), 0)::int`.mapWith(
                Number,
              ),
            totalSpent:
              sql<number>`coalesce(sum(case when ${loyaltyTransactions.points} < 0 then -${loyaltyTransactions.points} else 0 end), 0)::int`.mapWith(
                Number,
              ),
            txCount: sql<number>`count(*)::int`.mapWith(Number),
            lastTransactionAt: sql<string | null>`max(${loyaltyTransactions.createdAt})`,
          })
          .from(loyaltyTransactions)
          .groupBy(loyaltyTransactions.userId),
      ]);

      const aggByUser = new Map(aggregateRows.map((row) => [row.userId, row]));
      const customers = customerRows.map((u) => {
        const agg = aggByUser.get(u.id);
        return {
          ...u,
          totalEarned: agg?.totalEarned ?? 0,
          totalSpent: agg?.totalSpent ?? 0,
          txCount: agg?.txCount ?? 0,
          lastTransactionAt: agg?.lastTransactionAt ?? null,
        };
      });

      res.json({ customers });
    } catch (error) {
      console.error('Loyalty customers fetch error:', error);
      res.status(500).json({ error: 'Müşteri puanları yüklenemedi.' });
    }
  });

  // Manuel puan ekleme / düşme
  adminRouter.post('/loyalty/customers/:id/adjust', async (req: AuthRequest, res) => {
    const id = Number(req.params.id);
    const schema = z.object({
      direction: z.enum(['add', 'deduct']),
      amount: z.number().int().min(1).max(1000000),
      description: z.string().trim().min(2).max(200),
    });
    const parsed = schema.safeParse(req.body);
    if (!Number.isInteger(id) || !parsed.success) {
      res.status(400).json({ error: 'Puan miktarı en az 1, açıklama en az 2 karakter olmalıdır.' });
      return;
    }

    const { direction, amount, description } = parsed.data;
    const adminId = req.principal?.adminId ?? null;

    try {
      const result = await db.transaction(async (tx) => {
        const [target] = await tx
          .select({ id: users.id, fullName: users.fullName, points: users.points })
          .from(users)
          .where(eq(users.id, id))
          .limit(1);
        if (!target) {
          return { status: 404 as const, error: 'Müşteri bulunamadı.' };
        }

        let updated: { id: number; fullName: string; points: number } | undefined;
        if (direction === 'add') {
          [updated] = await tx
            .update(users)
            .set({ points: sql`${users.points} + ${amount}` })
            .where(eq(users.id, id))
            .returning({ id: users.id, fullName: users.fullName, points: users.points });
        } else {
          [updated] = await tx
            .update(users)
            .set({ points: sql`${users.points} - ${amount}` })
            .where(and(eq(users.id, id), gte(users.points, amount)))
            .returning({ id: users.id, fullName: users.fullName, points: users.points });
          if (!updated) {
            return {
              status: 400 as const,
              error: `Yetersiz puan. ${target.fullName} adlı müşterinin mevcut bakiyesi ${target.points} puan.`,
            };
          }
        }

        const [transaction] = await tx
          .insert(loyaltyTransactions)
          .values({
            userId: id,
            type: direction === 'add' ? 'manual_add' : 'manual_deduct',
            points: direction === 'add' ? amount : -amount,
            description,
            createdByAdminId: adminId,
          })
          .returning();

        return { status: 200 as const, user: updated, transaction };
      });

      if (result.status !== 200) {
        res.status(result.status).json({ error: result.error });
        return;
      }
      res.json({
        user: result.user,
        transaction: result.transaction,
        message:
          direction === 'add'
            ? `${amount} puan eklendi.`
            : `${amount} puan düşüldü.`,
      });
    } catch (error) {
      console.error('Loyalty adjust error:', error);
      res.status(500).json({ error: 'Puan işlemi yapılamadı.' });
    }
  });

  // Puan kullanım / hareket geçmişi
  adminRouter.get('/loyalty/transactions', async (req, res) => {
    try {
      const typeFilter = typeof req.query.type === 'string' ? req.query.type.trim() : '';
      const userIdFilter = Number(req.query.userId);
      const limitParam = Number(req.query.limit);
      const limit =
        Number.isInteger(limitParam) && limitParam > 0 ? Math.min(limitParam, 500) : 150;

      const conditions = [];
      if (typeFilter && (LOYALTY_TX_TYPES as readonly string[]).includes(typeFilter)) {
        conditions.push(eq(loyaltyTransactions.type, typeFilter));
      }
      if (Number.isInteger(userIdFilter) && userIdFilter > 0) {
        conditions.push(eq(loyaltyTransactions.userId, userIdFilter));
      }

      const rows = await db
        .select({
          id: loyaltyTransactions.id,
          userId: loyaltyTransactions.userId,
          orderId: loyaltyTransactions.orderId,
          rewardId: loyaltyTransactions.rewardId,
          type: loyaltyTransactions.type,
          points: loyaltyTransactions.points,
          description: loyaltyTransactions.description,
          createdAt: loyaltyTransactions.createdAt,
          customerName: users.fullName,
          customerEmail: users.email,
          orderNumber: orders.orderNumber,
          rewardName: rewards.name,
          adminName: admins.fullName,
        })
        .from(loyaltyTransactions)
        .leftJoin(users, eq(loyaltyTransactions.userId, users.id))
        .leftJoin(orders, eq(loyaltyTransactions.orderId, orders.id))
        .leftJoin(rewards, eq(loyaltyTransactions.rewardId, rewards.id))
        .leftJoin(admins, eq(loyaltyTransactions.createdByAdminId, admins.id))
        .where(conditions.length > 0 ? and(...conditions) : undefined)
        .orderBy(desc(loyaltyTransactions.createdAt), desc(loyaltyTransactions.id))
        .limit(limit);

      res.json({ transactions: rows });
    } catch (error) {
      console.error('Loyalty transactions fetch error:', error);
      res.status(500).json({ error: 'Puan geçmişi yüklenemedi.' });
    }
  });
}
