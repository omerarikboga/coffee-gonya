import { Router } from 'express';
import { and, asc, desc, eq, gte, ne, sql } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  cafeTables,
  categories,
  contactMessages,
  gallery,
  loyaltyTransactions,
  orderItems,
  orders,
  productExtras,
  products,
  reservations,
  reviews,
  rewards,
  settings,
  users,
} from '../db/schema.ts';
import { generateCode } from '../lib/security.ts';
import { optionalAuth, type AuthRequest } from '../middleware/auth.ts';
import { calculateRewardDiscount } from '../utils/loyalty.ts';
import {
  calculateLineTotalKurus,
  calculateOrderTotals,
  checkReservationAvailability,
} from '../utils/pricing.ts';
import { LoyaltyRuleError } from './loyaltyService.ts';

export const publicRouter = Router();

export async function getSettingsMap(): Promise<Record<string, string>> {
  const rows = await db.select().from(settings);
  const map: Record<string, string> = {};
  for (const row of rows) map[row.key] = row.value;
  return map;
}

publicRouter.get('/settings', async (_req, res) => {
  try {
    const data = await getSettingsMap();
    res.json({ settings: data });
  } catch (error) {
    console.error('Settings fetch error:', error);
    res.status(500).json({ error: 'Ayarlar yüklenemedi.' });
  }
});

publicRouter.get('/home', async (_req, res) => {
  try {
    const [settingsMap, featuredProducts, approvedReviews, galleryItems, allCategories] = await Promise.all([
      getSettingsMap(),
      db
        .select({
          id: products.id,
          categoryId: products.categoryId,
          name: products.name,
          slug: products.slug,
          description: products.description,
          priceKurus: products.priceKurus,
          imageUrl: products.imageUrl,
          inStock: products.inStock,
          isFeatured: products.isFeatured,
          isPopular: products.isPopular,
          categoryName: categories.name,
          categorySlug: categories.slug,
        })
        .from(products)
        .innerJoin(categories, eq(products.categoryId, categories.id))
        .where(eq(products.isFeatured, true))
        .orderBy(asc(products.sortOrder), asc(products.id)),
      db
        .select()
        .from(reviews)
        .where(and(eq(reviews.isApproved, true), eq(reviews.isFeatured, true)))
        .orderBy(desc(reviews.createdAt))
        .limit(6),
      db.select().from(gallery).orderBy(asc(gallery.sortOrder), desc(gallery.createdAt)).limit(8),
      db.select().from(categories).orderBy(asc(categories.sortOrder), asc(categories.id)),
    ]);

    res.json({
      settings: settingsMap,
      featuredProducts,
      reviews: approvedReviews,
      gallery: galleryItems,
      categories: allCategories,
    });
  } catch (error) {
    console.error('Home payload error:', error);
    res.status(500).json({ error: 'Ana sayfa verileri yüklenemedi.' });
  }
});

publicRouter.get('/menu', async (req, res) => {
  try {
    const categorySlug = typeof req.query.category === 'string' ? req.query.category.trim() : '';
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const sort = typeof req.query.sort === 'string' ? req.query.sort : 'default';
    const popularOnly = req.query.popular === 'true';
    const tableNum = req.query.masa ? Number(req.query.masa) : null;

    const [allCategories, allProducts, allExtras, settingsMap] = await Promise.all([
      db.select().from(categories).orderBy(asc(categories.sortOrder), asc(categories.id)),
      db
        .select({
          id: products.id,
          categoryId: products.categoryId,
          name: products.name,
          slug: products.slug,
          description: products.description,
          priceKurus: products.priceKurus,
          imageUrl: products.imageUrl,
          inStock: products.inStock,
          isFeatured: products.isFeatured,
          isPopular: products.isPopular,
          sortOrder: products.sortOrder,
          categoryName: categories.name,
          categorySlug: categories.slug,
        })
        .from(products)
        .innerJoin(categories, eq(products.categoryId, categories.id))
        .orderBy(asc(products.sortOrder), asc(products.id)),
      db.select().from(productExtras).where(eq(productExtras.isAvailable, true)),
      getSettingsMap(),
    ]);

    const extrasByProduct = new Map<number, typeof allExtras>();
    for (const ex of allExtras) {
      const list = extrasByProduct.get(ex.productId) ?? [];
      list.push(ex);
      extrasByProduct.set(ex.productId, list);
    }

    let items = allProducts.map((p) => ({
      ...p,
      extras: extrasByProduct.get(p.id) ?? [],
    }));

    if (categorySlug && categorySlug !== 'all') {
      items = items.filter((p) => p.categorySlug === categorySlug);
    }
    if (popularOnly) {
      items = items.filter((p) => p.isPopular || p.isFeatured);
    }
    if (search) {
      items = items.filter(
        (p) =>
          p.name.toLowerCase().includes(search) ||
          p.description.toLowerCase().includes(search) ||
          p.categoryName.toLowerCase().includes(search),
      );
    }

    if (sort === 'price_asc') items.sort((a, b) => a.priceKurus - b.priceKurus);
    else if (sort === 'price_desc') items.sort((a, b) => b.priceKurus - a.priceKurus);
    else if (sort === 'name_asc') items.sort((a, b) => a.name.localeCompare(b.name, 'tr'));
    else {
      items.sort((a, b) => Number(b.isFeatured) - Number(a.isFeatured) || a.sortOrder - b.sortOrder);
      const seenImages = new Set<string>();
      const lead: typeof items = [];
      const rest: typeof items = [];
      for (const item of items) {
        if (!seenImages.has(item.imageUrl)) {
          seenImages.add(item.imageUrl);
          lead.push(item);
        } else {
          rest.push(item);
        }
      }
      items = [...lead, ...rest];
    }

    let tableInfo = null;
    if (tableNum && Number.isInteger(tableNum) && tableNum > 0) {
      const [found] = await db
        .select()
        .from(cafeTables)
        .where(and(eq(cafeTables.tableNumber, tableNum), eq(cafeTables.isActive, true)))
        .limit(1);
      if (found) tableInfo = found;
    }

    res.json({
      categories: allCategories,
      products: items,
      table: tableInfo,
      settings: {
        delivery_fee_kurus: settingsMap['delivery_fee_kurus'] ?? '3500',
        minimum_order_kurus: settingsMap['minimum_order_kurus'] ?? '18000',
        orders_enabled: settingsMap['orders_enabled'] ?? 'true',
      },
    });
  } catch (error) {
    console.error('Menu fetch error:', error);
    res.status(500).json({ error: 'Menü yüklenemedi.' });
  }
});

publicRouter.get('/products/:slug', async (req, res) => {
  try {
    const slug = req.params.slug;
    const [product] = await db
      .select({
        id: products.id,
        categoryId: products.categoryId,
        name: products.name,
        slug: products.slug,
        description: products.description,
        priceKurus: products.priceKurus,
        imageUrl: products.imageUrl,
        inStock: products.inStock,
        isFeatured: products.isFeatured,
        isPopular: products.isPopular,
        categoryName: categories.name,
        categorySlug: categories.slug,
      })
      .from(products)
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .where(eq(products.slug, slug))
      .limit(1);

    if (!product) {
      res.status(404).json({ error: 'Ürün bulunamadı.' });
      return;
    }

    const extras = await db
      .select()
      .from(productExtras)
      .where(and(eq(productExtras.productId, product.id), eq(productExtras.isAvailable, true)));

    res.json({ product: { ...product, extras } });
  } catch (error) {
    console.error('Product detail error:', error);
    res.status(500).json({ error: 'Ürün detayı yüklenemedi.' });
  }
});

publicRouter.get('/gallery', async (_req, res) => {
  try {
    const items = await db.select().from(gallery).orderBy(asc(gallery.sortOrder), desc(gallery.createdAt));
    res.json({ gallery: items });
  } catch (error) {
    console.error('Gallery fetch error:', error);
    res.status(500).json({ error: 'Galeri yüklenemedi.' });
  }
});

publicRouter.get('/reviews', async (_req, res) => {
  try {
    const items = await db
      .select()
      .from(reviews)
      .where(eq(reviews.isApproved, true))
      .orderBy(desc(reviews.isFeatured), desc(reviews.createdAt));
    res.json({ reviews: items });
  } catch (error) {
    console.error('Reviews fetch error:', error);
    res.status(500).json({ error: 'Yorumlar yüklenemedi.' });
  }
});

const createReviewSchema = z.object({
  customerName: z.string().trim().min(2).max(80),
  customerTitle: z.string().trim().max(60).optional(),
  rating: z.number().int().min(1).max(5),
  comment: z.string().trim().min(10).max(500),
});

publicRouter.post('/reviews', async (req, res) => {
  const parsed = createReviewSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Lütfen tüm yorum alanlarını eksiksiz ve geçerli doldurun.' });
    return;
  }
  try {
    await db.insert(reviews).values({
      customerName: parsed.data.customerName,
      customerTitle: parsed.data.customerTitle || 'Misafir',
      rating: parsed.data.rating,
      comment: parsed.data.comment,
      isApproved: false,
      isFeatured: false,
    });
    res.status(201).json({ message: 'Yorumunuz alındı. Yönetici onayından sonra yayınlanacaktır.' });
  } catch (error) {
    console.error('Review submit error:', error);
    res.status(500).json({ error: 'Yorum gönderilemedi.' });
  }
});

const orderSchema = z.object({
  customerName: z.string().trim().min(2).max(100),
  customerPhone: z.string().trim().min(7).max(25),
  customerEmail: z.string().trim().email().optional().or(z.literal('')),
  orderType: z.enum(['pickup', 'delivery', 'dine_in']),
  tableNumber: z.number().int().positive().max(200).nullable().optional(),
  address: z.string().trim().max(300).optional().default(''),
  note: z.string().trim().max(400).optional().default(''),
  rewardId: z.number().int().positive().nullable().optional(),
  items: z
    .array(
      z.object({
        productId: z.number().int().positive(),
        quantity: z.number().int().min(1).max(30),
        extraIds: z.array(z.number().int().positive()).max(10).default([]),
      }),
    )
    .min(1)
    .max(50),
});

publicRouter.post('/orders', optionalAuth, async (req: AuthRequest, res) => {
  const parsed = orderSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Lütfen sipariş formunu eksiksiz ve geçerli doldurun.' });
    return;
  }

  const data = parsed.data;
  if (data.orderType === 'delivery' && data.address.length < 10) {
    res.status(400).json({ error: 'Paket servis için açık teslimat adresi girmelisiniz.' });
    return;
  }

  try {
    const settingsMap = await getSettingsMap();
    if (settingsMap['orders_enabled'] === 'false') {
      res.status(503).json({ error: 'Şu anda online sipariş alımı geçici olarak kapalıdır.' });
      return;
    }

    const deliveryFeeConfig = Number(settingsMap['delivery_fee_kurus'] ?? '3500');
    const minOrderConfig = Number(settingsMap['minimum_order_kurus'] ?? '18000');

    // Look up real prices from database (never trust client prices!)
    const resolvedItems: Array<{
      productId: number;
      productNameSnapshot: string;
      unitPriceKurus: number;
      extrasSnapshot: Array<{ id: number; name: string; priceKurus: number }>;
      extrasTotalKurus: number;
      quantity: number;
      lineTotalKurus: number;
    }> = [];

    for (const item of data.items) {
      const [prod] = await db
        .select()
        .from(products)
        .where(eq(products.id, item.productId))
        .limit(1);
      if (!prod) {
        res.status(400).json({ error: 'Sepetteki bir ürün artık mevcut değil.' });
        return;
      }
      if (!prod.inStock) {
        res.status(400).json({ error: `${prod.name} şu anda stokta yok.` });
        return;
      }

      const prodExtras = await db
        .select()
        .from(productExtras)
        .where(and(eq(productExtras.productId, prod.id), eq(productExtras.isAvailable, true)));

      const chosenExtras = item.extraIds
        .map((id) => prodExtras.find((e) => e.id === id))
        .filter((e): e is (typeof prodExtras)[number] => Boolean(e))
        .map((e) => ({ id: e.id, name: e.name, priceKurus: e.priceKurus }));

      const extrasTotalKurus = chosenExtras.reduce((s, e) => s + e.priceKurus, 0);
      const lineTotalKurus = calculateLineTotalKurus(prod.priceKurus, extrasTotalKurus, item.quantity);

      resolvedItems.push({
        productId: prod.id,
        productNameSnapshot: prod.name,
        unitPriceKurus: prod.priceKurus,
        extrasSnapshot: chosenExtras,
        extrasTotalKurus,
        quantity: item.quantity,
        lineTotalKurus,
      });
    }

    const totals = calculateOrderTotals(
      resolvedItems.map((i) => ({
        unitPriceKurus: i.unitPriceKurus,
        extrasPriceKurus: i.extrasTotalKurus,
        quantity: i.quantity,
      })),
      data.orderType,
      deliveryFeeConfig,
      minOrderConfig,
    );

    if (!totals.meetsMinimumOrder) {
      res.status(400).json({
        error: `Paket servis için minimum sipariş tutarı ${(minOrderConfig / 100).toFixed(0)} TL’dir.`,
      });
      return;
    }

    const memberUserId =
      req.principal?.kind === 'user' && req.principal.userId ? req.principal.userId : null;

    // Sadakat ödülü kullanımı (yalnızca giriş yapmış müşteriler)
    let appliedReward: { id: number; name: string; pointsCost: number } | null = null;
    let discountKurus = 0;
    if (data.rewardId) {
      if (!memberUserId) {
        res.status(401).json({ error: 'Ödül kullanmak için müşteri hesabınızla giriş yapmalısınız.' });
        return;
      }
      if ((settingsMap['loyalty_enabled'] ?? 'true') === 'false') {
        res.status(400).json({ error: 'Sadakat programı şu anda kapalı olduğu için ödül kullanılamıyor.' });
        return;
      }
      const [reward] = await db.select().from(rewards).where(eq(rewards.id, data.rewardId)).limit(1);
      if (!reward || !reward.isActive) {
        res.status(400).json({ error: 'Seçilen ödül artık kullanılamıyor.' });
        return;
      }
      if (reward.type === 'free_product' && !reward.productId) {
        res.status(400).json({ error: 'Bu ödül şu anda kullanılamıyor.' });
        return;
      }
      const computedDiscount = calculateRewardDiscount(reward, resolvedItems, totals.subtotalKurus);
      if (computedDiscount <= 0) {
        res.status(400).json({
          error:
            reward.type === 'free_product'
              ? 'Bu ödülü kullanmak için sepetinizde ilgili ürün bulunmalıdır.'
              : 'Bu ödül bu siparişte kullanılamıyor.',
        });
        return;
      }
      appliedReward = { id: reward.id, name: reward.name, pointsCost: reward.pointsCost };
      discountKurus = computedDiscount;
    }

    const orderNumber = generateCode('CG');
    const paymentMethod = data.orderType === 'delivery' ? 'cash_on_delivery' : 'pay_at_cafe';

    const createdOrder = await db.transaction(async (tx) => {
      // Puan düşümü atomiktir: bakiye yeterli değilse işlem geri alınır (çift harcama engellenir)
      if (appliedReward && memberUserId) {
        const [deducted] = await tx
          .update(users)
          .set({ points: sql`${users.points} - ${appliedReward.pointsCost}` })
          .where(and(eq(users.id, memberUserId), gte(users.points, appliedReward.pointsCost)))
          .returning({ points: users.points });
        if (!deducted) {
          throw new LoyaltyRuleError('Yetersiz puan. Lütfen puan bakiyenizi kontrol edin.');
        }
      }

      const [inserted] = await tx
        .insert(orders)
        .values({
          orderNumber,
          userId: memberUserId,
          tableNumber: data.orderType === 'dine_in' ? data.tableNumber ?? null : null,
          customerName: data.customerName,
          customerPhone: data.customerPhone,
          customerEmail: data.customerEmail || '',
          orderType: data.orderType,
          address: data.orderType === 'delivery' ? data.address : '',
          note: data.note || '',
          paymentMethod,
          subtotalKurus: totals.subtotalKurus,
          deliveryFeeKurus: totals.deliveryFeeKurus,
          discountKurus,
          totalKurus: totals.totalKurus - discountKurus,
          rewardId: appliedReward?.id ?? null,
          rewardNameSnapshot: appliedReward?.name ?? '',
          pointsSpent: appliedReward?.pointsCost ?? 0,
          status: 'new',
        })
        .returning();

      await tx.insert(orderItems).values(
        resolvedItems.map((i) => ({
          orderId: inserted.id,
          productId: i.productId,
          productNameSnapshot: i.productNameSnapshot,
          unitPriceKurus: i.unitPriceKurus,
          extrasSnapshot: i.extrasSnapshot,
          extrasTotalKurus: i.extrasTotalKurus,
          quantity: i.quantity,
          lineTotalKurus: i.lineTotalKurus,
        })),
      );

      if (appliedReward && memberUserId && inserted) {
        await tx.insert(loyaltyTransactions).values({
          userId: memberUserId,
          orderId: inserted.id,
          rewardId: appliedReward.id,
          type: 'redeem',
          points: -appliedReward.pointsCost,
          description: `Sipariş ${orderNumber} için "${appliedReward.name}" ödülü kullanıldı`,
        });
      }

      return inserted;
    });

    res.status(201).json({
      order: {
        ...createdOrder,
        items: resolvedItems,
      },
    });
  } catch (error) {
    if (error instanceof LoyaltyRuleError) {
      res.status(400).json({ error: error.message });
      return;
    }
    console.error('Order creation error:', error);
    res.status(500).json({ error: 'Sipariş oluşturulamadı. Lütfen tekrar deneyin.' });
  }
});

// Public order tracking (requires orderNumber + phone digits match for privacy)
publicRouter.get('/orders/track', async (req, res) => {
  const orderNumber = typeof req.query.number === 'string' ? req.query.number.trim().toUpperCase() : '';
  const phone = typeof req.query.phone === 'string' ? req.query.phone.replace(/\D/g, '') : '';
  if (!orderNumber || phone.length < 4) {
    res.status(400).json({ error: 'Sipariş numarası ve telefon numaranızın son hanelerini girin.' });
    return;
  }

  try {
    const [order] = await db
      .select()
      .from(orders)
      .where(eq(orders.orderNumber, orderNumber))
      .limit(1);

    if (!order) {
      res.status(404).json({ error: 'Sipariş bulunamadı.' });
      return;
    }

    const storedDigits = order.customerPhone.replace(/\D/g, '');
    if (!storedDigits.endsWith(phone.slice(-4))) {
      res.status(404).json({ error: 'Sipariş numarası veya telefon bilgisi eşleşmedi.' });
      return;
    }

    const items = await db.select().from(orderItems).where(eq(orderItems.orderId, order.id));
    res.json({
      order: {
        orderNumber: order.orderNumber,
        status: order.status,
        orderType: order.orderType,
        paymentMethod: order.paymentMethod,
        tableNumber: order.tableNumber,
        subtotalKurus: order.subtotalKurus,
        deliveryFeeKurus: order.deliveryFeeKurus,
        totalKurus: order.totalKurus,
        createdAt: order.createdAt,
        items,
      },
    });
  } catch (error) {
    console.error('Order track error:', error);
    res.status(500).json({ error: 'Sipariş sorgulanamadı.' });
  }
});

publicRouter.get('/reservations/availability', async (req, res) => {
  const date = typeof req.query.date === 'string' ? req.query.date.trim() : '';
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    res.status(400).json({ error: 'Geçerli bir tarih seçin.' });
    return;
  }

  try {
    const settingsMap = await getSettingsMap();
    const capacity = Number(settingsMap['reservation_capacity'] ?? '28');
    const timeSlots = (settingsMap['reservation_hours'] ?? '09:00,10:30,12:00,13:30,15:00,16:30,18:00,19:30,21:00')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);

    const existing = await db
      .select({ time: reservations.time, guestCount: reservations.guestCount })
      .from(reservations)
      .where(
        and(
          eq(reservations.date, date),
          ne(reservations.status, 'cancelled'),
          ne(reservations.status, 'rejected'),
        ),
      );

    const slots = timeSlots.map((time) => {
      const used = existing.filter((r) => r.time === time).reduce((s, r) => s + r.guestCount, 0);
      const { remainingSeats } = checkReservationAvailability(used, 1, capacity);
      return { time, capacity, usedSeats: used, remainingSeats };
    });

    res.json({ date, capacity, slots });
  } catch (error) {
    console.error('Availability error:', error);
    res.status(500).json({ error: 'Müsaitlik bilgisi alınamadı.' });
  }
});

const reservationSchema = z.object({
  customerName: z.string().trim().min(2).max(100),
  customerPhone: z.string().trim().min(7).max(25),
  customerEmail: z.string().trim().email(),
  date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  time: z.string().regex(/^\d{2}:\d{2}$/),
  guestCount: z.number().int().min(1).max(20),
  specialRequest: z.string().trim().max(400).optional().default(''),
});

publicRouter.post('/reservations', optionalAuth, async (req: AuthRequest, res) => {
  const parsed = reservationSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Lütfen rezervasyon bilgilerini eksiksiz ve doğru girin.' });
    return;
  }

  const data = parsed.data;
  const today = new Date().toISOString().slice(0, 10);
  if (data.date < today) {
    res.status(400).json({ error: 'Geçmiş tarih için rezervasyon oluşturulamaz.' });
    return;
  }

  try {
    const settingsMap = await getSettingsMap();
    const capacity = Number(settingsMap['reservation_capacity'] ?? '28');

    const created = await db.transaction(async (tx) => {
      const existing = await tx
        .select({ guestCount: reservations.guestCount })
        .from(reservations)
        .where(
          and(
            eq(reservations.date, data.date),
            eq(reservations.time, data.time),
            ne(reservations.status, 'cancelled'),
            ne(reservations.status, 'rejected'),
          ),
        );

      const usedSeats = existing.reduce((s, r) => s + r.guestCount, 0);
      const check = checkReservationAvailability(usedSeats, data.guestCount, capacity);
      if (!check.available) {
        return { error: `Bu saat diliminde yeterli kontenjan bulunmuyor (Kalan: ${check.remainingSeats} kişi).` };
      }

      const [row] = await tx
        .insert(reservations)
        .values({
          reservationNumber: generateCode('RZ'),
          userId: req.principal?.kind === 'user' ? req.principal.userId ?? null : null,
          customerName: data.customerName,
          customerPhone: data.customerPhone,
          customerEmail: data.customerEmail,
          date: data.date,
          time: data.time,
          guestCount: data.guestCount,
          specialRequest: data.specialRequest,
          status: 'pending',
        })
        .returning();

      return { reservation: row };
    });

    if ('error' in created) {
      res.status(409).json({ error: created.error });
      return;
    }

    res.status(201).json({ reservation: created.reservation });
  } catch (error) {
    console.error('Reservation create error:', error);
    res.status(500).json({ error: 'Rezervasyon oluşturulamadı.' });
  }
});

publicRouter.get('/reservations/track', async (req, res) => {
  const number = typeof req.query.number === 'string' ? req.query.number.trim().toUpperCase() : '';
  const phone = typeof req.query.phone === 'string' ? req.query.phone.replace(/\D/g, '') : '';
  if (!number || phone.length < 4) {
    res.status(400).json({ error: 'Rezervasyon numarası ve telefon numaranızın son 4 hanesini girin.' });
    return;
  }

  try {
    const [row] = await db
      .select()
      .from(reservations)
      .where(eq(reservations.reservationNumber, number))
      .limit(1);

    if (!row || !row.customerPhone.replace(/\D/g, '').endsWith(phone.slice(-4))) {
      res.status(404).json({ error: 'Rezervasyon bulunamadı.' });
      return;
    }

    res.json({
      reservation: {
        reservationNumber: row.reservationNumber,
        date: row.date,
        time: row.time,
        guestCount: row.guestCount,
        status: row.status,
        specialRequest: row.specialRequest,
        createdAt: row.createdAt,
      },
    });
  } catch (error) {
    console.error('Reservation track error:', error);
    res.status(500).json({ error: 'Rezervasyon sorgulanamadı.' });
  }
});

publicRouter.post('/reservations/cancel', async (req, res) => {
  const schema = z.object({
    reservationNumber: z.string().trim().min(4),
    phone: z.string().trim().min(4),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Geçersiz iptal talebi.' });
    return;
  }

  try {
    const code = parsed.data.reservationNumber.toUpperCase();
    const digits = parsed.data.phone.replace(/\D/g, '');
    const [row] = await db
      .select()
      .from(reservations)
      .where(eq(reservations.reservationNumber, code))
      .limit(1);

    if (!row || !row.customerPhone.replace(/\D/g, '').endsWith(digits.slice(-4))) {
      res.status(404).json({ error: 'Rezervasyon doğrulanamadı.' });
      return;
    }
    if (row.status === 'cancelled' || row.status === 'completed') {
      res.status(400).json({ error: 'Bu rezervasyon artık iptal edilemez.' });
      return;
    }

    const [updated] = await db
      .update(reservations)
      .set({ status: 'cancelled' })
      .where(eq(reservations.id, row.id))
      .returning();

    res.json({ reservation: updated, message: 'Rezervasyonunuz iptal edildi.' });
  } catch (error) {
    console.error('Reservation cancel error:', error);
    res.status(500).json({ error: 'Rezervasyon iptal edilemedi.' });
  }
});

const contactSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  email: z.string().trim().email(),
  subject: z.string().trim().min(2).max(150),
  message: z.string().trim().min(10).max(2000),
});

publicRouter.post('/contact', async (req, res) => {
  const parsed = contactSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Lütfen tüm iletişim formu alanlarını eksiksiz doldurun.' });
    return;
  }
  try {
    await db.insert(contactMessages).values(parsed.data);
    res.status(201).json({ message: 'Mesajınız başarıyla iletildi. En kısa sürede dönüş yapacağız.' });
  } catch (error) {
    console.error('Contact form error:', error);
    res.status(500).json({ error: 'Mesaj gönderilemedi.' });
  }
});

// Helper used by seed check
export { gte };
