import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Router } from 'express';
import { and, asc, desc, eq, sql } from 'drizzle-orm';
import QRCode from 'qrcode';
import { z } from 'zod';
import { db } from '../db/index.ts';
import {
  admins,
  cafeTables,
  campaignRedemptions,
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
  settings,
  users,
} from '../db/schema.ts';
import { requireAdmin, requireStaff } from '../middleware/auth.ts';
import { hashPassword } from '../lib/security.ts';
import { calculateEarnedPoints } from '../utils/loyalty.ts';
import { isValidSafeUrl, slugifyTr } from '../utils/pricing.ts';
import { getLoyaltySettings } from './loyaltyService.ts';
import { registerLoyaltyAdminRoutes } from './loyaltyRoutes.ts';
import { registerCampaignAdminRoutes } from './campaignRoutes.ts';

// Sipariş ve rezervasyon görüntüleme: yöneticiler ve kafe çalışanları
export const operationsRouter = Router();
operationsRouter.use(requireStaff);

// Diğer tüm yönetim işlemleri: yalnızca yöneticiler
export const adminRouter = Router();
adminRouter.use(requireAdmin);

// Sadakat ve puan yönetimi (yalnızca yöneticiler)
registerLoyaltyAdminRoutes(adminRouter);
// Kampanya ve kupon yönetimi (yalnızca yöneticiler)
registerCampaignAdminRoutes(adminRouter);

const UPLOAD_DIR = path.resolve(process.cwd(), 'src', 'assets', 'uploads');

// Safe base64 image upload (PNG/JPG/WEBP, max 2MB)
const uploadSchema = z.object({
  dataUrl: z.string().min(32),
});

adminRouter.post('/upload', async (req, res) => {
  const parsed = uploadSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Geçerli bir görsel seçin.' });
    return;
  }

  const match = parsed.data.dataUrl.match(/^data:(image\/(png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/);
  if (!match) {
    res.status(400).json({ error: 'Yalnızca PNG, JPG veya WEBP görselleri yüklenebilir.' });
    return;
  }

  const mime = match[1];
  const ext = mime === 'image/png' ? '.png' : mime === 'image/webp' ? '.webp' : '.jpg';
  const buffer = Buffer.from(match[3], 'base64');

  if (buffer.length > 2 * 1024 * 1024) {
    res.status(400).json({ error: 'Görsel boyutu en fazla 2 MB olabilir.' });
    return;
  }

  // Validate magic bytes
  const isPng = buffer[0] === 0x89 && buffer[1] === 0x50 && buffer[2] === 0x4e && buffer[3] === 0x47;
  const isJpeg = buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  const isWebp =
    buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
    buffer.subarray(8, 12).toString('ascii') === 'WEBP';

  if ((ext === '.png' && !isPng) || (ext === '.jpg' && !isJpeg) || (ext === '.webp' && !isWebp)) {
    res.status(400).json({ error: 'Görsel dosya içeriği geçersiz.' });
    return;
  }

  try {
    fs.mkdirSync(UPLOAD_DIR, { recursive: true });
    const filename = `${crypto.randomUUID()}${ext}`;
    const targetPath = path.resolve(UPLOAD_DIR, filename);
    if (!targetPath.startsWith(UPLOAD_DIR + path.sep)) {
      res.status(400).json({ error: 'Geçersiz dosya yolu.' });
      return;
    }
    fs.writeFileSync(targetPath, buffer);
    res.status(201).json({ url: `/src/assets/uploads/${filename}` });
  } catch (error) {
    console.error('Upload error:', error);
    res.status(500).json({ error: 'Görsel kaydedilemedi.' });
  }
});

// Dashboard stats & charts
adminRouter.get('/dashboard', async (_req, res) => {
  try {
    const [allOrders, allReservations, allUsers, allProducts, unreadMessages, allReviews] =
      await Promise.all([
        db.select().from(orders).orderBy(desc(orders.createdAt)),
        db.select().from(reservations).orderBy(desc(reservations.createdAt)),
        db.select({ id: users.id, status: users.status }).from(users),
        db.select({ id: products.id, inStock: products.inStock }).from(products),
        db.select({ id: contactMessages.id }).from(contactMessages).where(eq(contactMessages.isRead, false)),
        db.select({ id: reviews.id }).from(reviews).where(eq(reviews.isApproved, false)),
      ]);

    const todayStr = new Date().toISOString().slice(0, 10);
    const monthStr = todayStr.slice(0, 7);

    const activeOrders = allOrders.filter((o) => o.status !== 'cancelled');
    const todayOrders = allOrders.filter((o) => new Date(o.createdAt).toISOString().slice(0, 10) === todayStr);
    const pendingOrders = allOrders.filter((o) => ['new', 'confirmed', 'preparing'].includes(o.status));
    const pendingReservations = allReservations.filter((r) => r.status === 'pending');

    const dailyRevenueKurus = activeOrders
      .filter((o) => new Date(o.createdAt).toISOString().slice(0, 10) === todayStr)
      .reduce((s, o) => s + o.totalKurus, 0);

    const monthlyRevenueKurus = activeOrders
      .filter((o) => new Date(o.createdAt).toISOString().slice(0, 7) === monthStr)
      .reduce((s, o) => s + o.totalKurus, 0);

    // 7-day revenue series
    const chartData: Array<{ day: string; revenueTL: number; orderCount: number }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date(Date.now() - i * 86400000);
      const iso = d.toISOString().slice(0, 10);
      const label = d.toLocaleDateString('tr-TR', { day: '2-digit', month: 'short' });
      const matching = activeOrders.filter((o) => new Date(o.createdAt).toISOString().slice(0, 10) === iso);
      chartData.push({
        day: label,
        revenueTL: Math.round(matching.reduce((s, o) => s + o.totalKurus, 0) / 100),
        orderCount: matching.length,
      });
    }

    res.json({
      stats: {
        totalOrders: allOrders.length,
        todayOrders: todayOrders.length,
        pendingOrders: pendingOrders.length,
        totalReservations: allReservations.length,
        pendingReservations: pendingReservations.length,
        totalCustomers: allUsers.length,
        totalProducts: allProducts.length,
        dailyRevenueKurus,
        monthlyRevenueKurus,
        unreadMessages: unreadMessages.length,
        pendingReviews: allReviews.length,
      },
      chartData,
      recentOrders: allOrders.slice(0, 6),
      recentReservations: allReservations.slice(0, 5),
    });
  } catch (error) {
    console.error('Admin dashboard error:', error);
    res.status(500).json({ error: 'Panel istatistikleri alınamadı.' });
  }
});

// Categories CRUD
const categorySchema = z.object({
  name: z.string().trim().min(2).max(80),
  description: z.string().trim().max(300).optional().default(''),
  sortOrder: z.number().int().min(0).max(999).optional().default(0),
});

adminRouter.get('/categories', async (_req, res) => {
  try {
    const rows = await db.select().from(categories).orderBy(asc(categories.sortOrder), asc(categories.id));
    res.json({ categories: rows });
  } catch (error) {
    console.error('Categories error:', error);
    res.status(500).json({ error: 'Kategoriler yüklenemedi.' });
  }
});

adminRouter.post('/categories', async (req, res) => {
  const parsed = categorySchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Kategori adı en az 2 karakter olmalıdır.' });
    return;
  }
  const slug = slugifyTr(parsed.data.name) || `kategori-${Date.now()}`;
  try {
    const [row] = await db
      .insert(categories)
      .values({ ...parsed.data, slug })
      .returning();
    res.status(201).json({ category: row });
  } catch (error) {
    console.error('Category create error:', error);
    res.status(409).json({ error: 'Bu isimde bir kategori zaten mevcut olabilir.' });
  }
});

adminRouter.put('/categories/:id', async (req, res) => {
  const id = Number(req.params.id);
  const parsed = categorySchema.safeParse(req.body);
  if (!Number.isInteger(id) || !parsed.success) {
    res.status(400).json({ error: 'Geçersiz kategori verisi.' });
    return;
  }
  const slug = slugifyTr(parsed.data.name) || `kategori-${id}`;
  try {
    const [row] = await db
      .update(categories)
      .set({ ...parsed.data, slug })
      .where(eq(categories.id, id))
      .returning();
    res.json({ category: row });
  } catch (error) {
    console.error('Category update error:', error);
    res.status(500).json({ error: 'Kategori güncellenemedi.' });
  }
});

adminRouter.delete('/categories/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: 'Geçersiz kategori ID.' });
    return;
  }
  try {
    await db.delete(categories).where(eq(categories.id, id));
    res.json({ message: 'Kategori silindi.' });
  } catch (error) {
    console.error('Category delete error:', error);
    res.status(409).json({ error: 'Bu kategoriye bağlı ürünler olduğu için silinemez.' });
  }
});

// Products CRUD
const productSchema = z.object({
  categoryId: z.number().int().positive(),
  name: z.string().trim().min(2).max(100),
  description: z.string().trim().max(600).optional().default(''),
  priceKurus: z.number().int().min(100).max(5000000),
  imageUrl: z.string().trim().optional().default(''),
  inStock: z.boolean().optional().default(true),
  isFeatured: z.boolean().optional().default(false),
  isPopular: z.boolean().optional().default(false),
  sortOrder: z.number().int().min(0).max(999).optional().default(0),
});

adminRouter.get('/products', async (_req, res) => {
  try {
    const rows = await db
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
      })
      .from(products)
      .innerJoin(categories, eq(products.categoryId, categories.id))
      .orderBy(asc(products.sortOrder), desc(products.id));
    res.json({ products: rows });
  } catch (error) {
    console.error('Admin products error:', error);
    res.status(500).json({ error: 'Ürünler yüklenemedi.' });
  }
});

adminRouter.post('/products', async (req, res) => {
  const parsed = productSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Lütfen ürün bilgilerini doğru doldurun.' });
    return;
  }
  if (parsed.data.imageUrl && !isValidSafeUrl(parsed.data.imageUrl)) {
    res.status(400).json({ error: 'Geçersiz görsel bağlantısı.' });
    return;
  }
  const baseSlug = slugifyTr(parsed.data.name) || 'urun';
  const slug = `${baseSlug}-${Date.now().toString().slice(-4)}`;
  try {
    const [row] = await db
      .insert(products)
      .values({ ...parsed.data, slug })
      .returning();
    res.status(201).json({ product: row });
  } catch (error) {
    console.error('Product create error:', error);
    res.status(500).json({ error: 'Ürün eklenemedi.' });
  }
});

adminRouter.put('/products/:id', async (req, res) => {
  const id = Number(req.params.id);
  const parsed = productSchema.safeParse(req.body);
  if (!Number.isInteger(id) || !parsed.success) {
    res.status(400).json({ error: 'Geçersiz ürün bilgisi.' });
    return;
  }
  if (parsed.data.imageUrl && !isValidSafeUrl(parsed.data.imageUrl)) {
    res.status(400).json({ error: 'Geçersiz görsel bağlantısı.' });
    return;
  }
  try {
    const [row] = await db
      .update(products)
      .set(parsed.data)
      .where(eq(products.id, id))
      .returning();
    res.json({ product: row });
  } catch (error) {
    console.error('Product update error:', error);
    res.status(500).json({ error: 'Ürün güncellenemedi.' });
  }
});

adminRouter.delete('/products/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: 'Geçersiz ürün ID.' });
    return;
  }
  try {
    await db.delete(products).where(eq(products.id, id));
    res.json({ message: 'Ürün silindi.' });
  } catch (error) {
    console.error('Product delete error:', error);
    res.status(500).json({ error: 'Ürün silinemedi.' });
  }
});

// Orders management
operationsRouter.get('/orders', async (req, res) => {
  try {
    const search = typeof req.query.search === 'string' ? req.query.search.trim().toLowerCase() : '';
    const dateFilter = typeof req.query.date === 'string' ? req.query.date.trim() : '';
    const statusFilter = typeof req.query.status === 'string' ? req.query.status.trim() : '';

    const allOrders = await db.select().from(orders).orderBy(desc(orders.createdAt));
    const filtered = allOrders.filter((o) => {
      if (statusFilter && statusFilter !== 'all' && o.status !== statusFilter) return false;
      if (dateFilter && new Date(o.createdAt).toISOString().slice(0, 10) !== dateFilter) return false;
      if (
        search &&
        !o.orderNumber.toLowerCase().includes(search) &&
        !o.customerName.toLowerCase().includes(search) &&
        !o.customerPhone.toLowerCase().includes(search)
      ) {
        return false;
      }
      return true;
    });

    const enriched = await Promise.all(
      filtered.map(async (ord) => {
        const items = await db.select().from(orderItems).where(eq(orderItems.orderId, ord.id));
        return { ...ord, items };
      }),
    );

    res.json({ orders: enriched });
  } catch (error) {
    console.error('Admin orders error:', error);
    res.status(500).json({ error: 'Siparişler yüklenemedi.' });
  }
});

adminRouter.patch('/orders/:id/status', async (req, res) => {
  const id = Number(req.params.id);
  const schema = z.object({
    status: z.enum(['new', 'confirmed', 'preparing', 'ready', 'on_the_way', 'delivered', 'cancelled']),
  });
  const parsed = schema.safeParse(req.body);
  if (!Number.isInteger(id) || !parsed.success) {
    res.status(400).json({ error: 'Geçersiz sipariş durumu.' });
    return;
  }
  const nextStatus = parsed.data.status;
  try {
    const result = await db.transaction(async (tx) => {
      const [existing] = await tx.select().from(orders).where(eq(orders.id, id)).limit(1);
      if (!existing) {
        return { notFound: true as const };
      }

      const [row] = await tx
        .update(orders)
        .set({ status: nextStatus, updatedAt: new Date() })
        .where(eq(orders.id, id))
        .returning();

      const loyalty = { earnedPoints: 0, refundedPoints: 0, revokedPoints: 0 };
      const userId = existing.userId;

      // Sipariş iptal edilirse kampanya/kupon kullanımı da iptal edilir (limitler serbest kalır)
      if (nextStatus === 'cancelled' && existing.status !== 'cancelled') {
        await tx
          .update(campaignRedemptions)
          .set({ status: 'cancelled', cancelledAt: new Date() })
          .where(and(eq(campaignRedemptions.orderId, existing.id), eq(campaignRedemptions.status, 'active')));
      }

      if (userId && existing.status !== nextStatus) {
        // Sipariş teslim edildiğinde puan kazandır (aynı sipariş için yalnızca bir kez)
        if (nextStatus === 'delivered') {
          const loyaltySettings = await getLoyaltySettings();
          if (loyaltySettings.enabled) {
            const payableBaseKurus = Math.max(
              0,
              existing.subtotalKurus - existing.discountKurus - existing.campaignDiscountKurus,
            );
            const earned = calculateEarnedPoints(payableBaseKurus, loyaltySettings.earnRate);
            if (earned > 0) {
              const inserted = await tx
                .insert(loyaltyTransactions)
                .values({
                  userId,
                  orderId: existing.id,
                  type: 'earn',
                  points: earned,
                  description: `Sipariş ${existing.orderNumber} teslim edildi`,
                })
                .onConflictDoNothing()
                .returning({ id: loyaltyTransactions.id });
              if (inserted.length > 0) {
                await tx
                  .update(users)
                  .set({ points: sql`${users.points} + ${earned}` })
                  .where(eq(users.id, userId));
                loyalty.earnedPoints = earned;
              }
            }
          }
        }

        // Sipariş iptal edilirse kullanılan ödül puanını iade et, kazanılan puanları geri al
        if (nextStatus === 'cancelled') {
          if (existing.pointsSpent > 0) {
            const inserted = await tx
              .insert(loyaltyTransactions)
              .values({
                userId,
                orderId: existing.id,
                rewardId: existing.rewardId,
                type: 'refund',
                points: existing.pointsSpent,
                description: `Sipariş ${existing.orderNumber} iptal edildi: ödül puanı iadesi`,
              })
              .onConflictDoNothing()
              .returning({ id: loyaltyTransactions.id });
            if (inserted.length > 0) {
              await tx
                .update(users)
                .set({ points: sql`${users.points} + ${existing.pointsSpent}` })
                .where(eq(users.id, userId));
              loyalty.refundedPoints = existing.pointsSpent;
            }
          }

          const [earnedTx] = await tx
            .select()
            .from(loyaltyTransactions)
            .where(
              and(eq(loyaltyTransactions.orderId, existing.id), eq(loyaltyTransactions.type, 'earn')),
            )
            .limit(1);
          if (earnedTx && earnedTx.points > 0) {
            const [targetUser] = await tx
              .select({ points: users.points })
              .from(users)
              .where(eq(users.id, userId))
              .limit(1);
            const revokeAmount = Math.min(targetUser?.points ?? 0, earnedTx.points);
            if (revokeAmount > 0) {
              const inserted = await tx
                .insert(loyaltyTransactions)
                .values({
                  userId,
                  orderId: existing.id,
                  type: 'revoke',
                  points: -revokeAmount,
                  description: `Sipariş ${existing.orderNumber} iptal edildi: kazanılan puanlar geri alındı`,
                })
                .onConflictDoNothing()
                .returning({ id: loyaltyTransactions.id });
              if (inserted.length > 0) {
                await tx
                  .update(users)
                  .set({ points: sql`${users.points} - ${revokeAmount}` })
                  .where(eq(users.id, userId));
                loyalty.revokedPoints = revokeAmount;
              }
            }
          }
        }
      }

      return { order: row, loyalty };
    });

    if ('notFound' in result) {
      res.status(404).json({ error: 'Sipariş bulunamadı.' });
      return;
    }
    res.json(result);
  } catch (error) {
    console.error('Order status update error:', error);
    res.status(500).json({ error: 'Sipariş durumu güncellenemedi.' });
  }
});

// Reservations management
operationsRouter.get('/reservations', async (req, res) => {
  try {
    const dateFilter = typeof req.query.date === 'string' ? req.query.date.trim() : '';
    const rows = dateFilter
      ? await db
          .select()
          .from(reservations)
          .where(eq(reservations.date, dateFilter))
          .orderBy(desc(reservations.createdAt))
      : await db.select().from(reservations).orderBy(desc(reservations.createdAt));

    res.json({ reservations: rows });
  } catch (error) {
    console.error('Admin reservations error:', error);
    res.status(500).json({ error: 'Rezervasyonlar yüklenemedi.' });
  }
});

adminRouter.patch('/reservations/:id/status', async (req, res) => {
  const id = Number(req.params.id);
  const schema = z.object({
    status: z.enum(['pending', 'confirmed', 'rejected', 'cancelled', 'completed']),
  });
  const parsed = schema.safeParse(req.body);
  if (!Number.isInteger(id) || !parsed.success) {
    res.status(400).json({ error: 'Geçersiz rezervasyon durumu.' });
    return;
  }
  try {
    const [row] = await db
      .update(reservations)
      .set({ status: parsed.data.status })
      .where(eq(reservations.id, id))
      .returning();
    res.json({ reservation: row });
  } catch (error) {
    console.error('Reservation status update error:', error);
    res.status(500).json({ error: 'Rezervasyon durumu güncellenemedi.' });
  }
});

// Customers management
adminRouter.get('/customers', async (_req, res) => {
  try {
    const allUsers = await db
      .select({
        id: users.id,
        fullName: users.fullName,
        phone: users.phone,
        email: users.email,
        role: users.role,
        status: users.status,
        createdAt: users.createdAt,
      })
      .from(users)
      .orderBy(desc(users.createdAt));

    const allOrders = await db
      .select({ userId: orders.userId, totalKurus: orders.totalKurus, status: orders.status })
      .from(orders);

    const enriched = allUsers.map((u) => {
      const userOrders = allOrders.filter((o) => o.userId === u.id && o.status !== 'cancelled');
      return {
        ...u,
        orderCount: userOrders.length,
        totalSpentKurus: userOrders.reduce((s, o) => s + o.totalKurus, 0),
      };
    });

    res.json({ customers: enriched });
  } catch (error) {
    console.error('Admin customers error:', error);
    res.status(500).json({ error: 'Müşteriler yüklenemedi.' });
  }
});

adminRouter.patch('/customers/:id/status', async (req, res) => {
  const id = Number(req.params.id);
  const schema = z.object({ status: z.enum(['active', 'blocked']) });
  const parsed = schema.safeParse(req.body);
  if (!Number.isInteger(id) || !parsed.success) {
    res.status(400).json({ error: 'Geçersiz müşteri durumu.' });
    return;
  }
  try {
    const [row] = await db
      .update(users)
      .set({ status: parsed.data.status })
      .where(eq(users.id, id))
      .returning({
        id: users.id,
        fullName: users.fullName,
        email: users.email,
        status: users.status,
      });
    res.json({ customer: row });
  } catch (error) {
    console.error('Customer status update error:', error);
    res.status(500).json({ error: 'Müşteri durumu güncellenemedi.' });
  }
});

// Reviews management
adminRouter.get('/reviews', async (_req, res) => {
  try {
    const rows = await db.select().from(reviews).orderBy(desc(reviews.createdAt));
    res.json({ reviews: rows });
  } catch (error) {
    console.error('Admin reviews error:', error);
    res.status(500).json({ error: 'Yorumlar yüklenemedi.' });
  }
});

adminRouter.patch('/reviews/:id', async (req, res) => {
  const id = Number(req.params.id);
  const schema = z.object({
    isApproved: z.boolean().optional(),
    isFeatured: z.boolean().optional(),
  });
  const parsed = schema.safeParse(req.body);
  if (!Number.isInteger(id) || !parsed.success) {
    res.status(400).json({ error: 'Geçersiz yorum güncellemesi.' });
    return;
  }
  try {
    const [row] = await db.update(reviews).set(parsed.data).where(eq(reviews.id, id)).returning();
    res.json({ review: row });
  } catch (error) {
    console.error('Review update error:', error);
    res.status(500).json({ error: 'Yorum güncellenemedi.' });
  }
});

adminRouter.delete('/reviews/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: 'Geçersiz yorum ID.' });
    return;
  }
  try {
    await db.delete(reviews).where(eq(reviews.id, id));
    res.json({ message: 'Yorum silindi.' });
  } catch (error) {
    console.error('Review delete error:', error);
    res.status(500).json({ error: 'Yorum silinemedi.' });
  }
});

// Gallery management
adminRouter.get('/gallery', async (_req, res) => {
  try {
    const rows = await db.select().from(gallery).orderBy(asc(gallery.sortOrder), desc(gallery.createdAt));
    res.json({ gallery: rows });
  } catch (error) {
    console.error('Admin gallery error:', error);
    res.status(500).json({ error: 'Galeri yüklenemedi.' });
  }
});

adminRouter.post('/gallery', async (req, res) => {
  const schema = z.object({
    title: z.string().trim().min(2).max(120),
    category: z.string().trim().min(2).max(60),
    imageUrl: z.string().trim().min(1),
    altText: z.string().trim().max(200).optional().default(''),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success || !isValidSafeUrl(parsed.data.imageUrl)) {
    res.status(400).json({ error: 'Geçerli bir başlık ve görsel adresi girin.' });
    return;
  }
  try {
    const [row] = await db.insert(gallery).values(parsed.data).returning();
    res.status(201).json({ item: row });
  } catch (error) {
    console.error('Gallery create error:', error);
    res.status(500).json({ error: 'Galeri görseli eklenemedi.' });
  }
});

adminRouter.delete('/gallery/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: 'Geçersiz galeri ID.' });
    return;
  }
  try {
    await db.delete(gallery).where(eq(gallery.id, id));
    res.json({ message: 'Galeri görseli silindi.' });
  } catch (error) {
    console.error('Gallery delete error:', error);
    res.status(500).json({ error: 'Galeri görseli silinemedi.' });
  }
});

// Contact messages management
adminRouter.get('/messages', async (_req, res) => {
  try {
    const rows = await db.select().from(contactMessages).orderBy(desc(contactMessages.createdAt));
    res.json({ messages: rows });
  } catch (error) {
    console.error('Admin messages error:', error);
    res.status(500).json({ error: 'Mesajlar yüklenemedi.' });
  }
});

adminRouter.patch('/messages/:id/read', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: 'Geçersiz mesaj ID.' });
    return;
  }
  try {
    const [row] = await db
      .update(contactMessages)
      .set({ isRead: true })
      .where(eq(contactMessages.id, id))
      .returning();
    res.json({ message: row });
  } catch (error) {
    console.error('Message read error:', error);
    res.status(500).json({ error: 'Mesaj güncellenemedi.' });
  }
});

adminRouter.delete('/messages/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: 'Geçersiz mesaj ID.' });
    return;
  }
  try {
    await db.delete(contactMessages).where(eq(contactMessages.id, id));
    res.json({ message: 'Mesaj silindi.' });
  } catch (error) {
    console.error('Message delete error:', error);
    res.status(500).json({ error: 'Mesaj silinemedi.' });
  }
});

// Cafe Tables & QR Codes
adminRouter.get('/tables', async (req, res) => {
  try {
    const origin =
      process.env['APP_URL']?.replace(/\/$/, '') ||
      `${req.headers['x-forwarded-proto'] || req.protocol}://${req.headers['x-forwarded-host'] || req.get('host')}`;
    const rows = await db.select().from(cafeTables).orderBy(asc(cafeTables.tableNumber));
    const enriched = await Promise.all(
      rows.map(async (t) => {
        const menuUrl = `${origin}/menu?masa=${t.tableNumber}`;
        const qrDataUrl = await QRCode.toDataURL(menuUrl, {
          width: 240,
          margin: 1,
          color: { dark: '#3B2418', light: '#F7F3EC' },
        });
        return { ...t, menuUrl, qrDataUrl };
      }),
    );
    res.json({ tables: enriched });
  } catch (error) {
    console.error('Admin tables error:', error);
    res.status(500).json({ error: 'Masalar yüklenemedi.' });
  }
});

adminRouter.post('/tables', async (req, res) => {
  const schema = z.object({
    tableNumber: z.number().int().min(1).max(200),
    label: z.string().trim().min(2).max(80),
    capacity: z.number().int().min(1).max(20),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Masa bilgilerini kontrol edin.' });
    return;
  }
  try {
    const [row] = await db.insert(cafeTables).values(parsed.data).returning();
    res.status(201).json({ table: row });
  } catch (error) {
    console.error('Table create error:', error);
    res.status(409).json({ error: 'Bu masa numarası zaten kayıtlı.' });
  }
});

adminRouter.delete('/tables/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: 'Geçersiz masa ID.' });
    return;
  }
  try {
    await db.delete(cafeTables).where(eq(cafeTables.id, id));
    res.json({ message: 'Masa silindi.' });
  } catch (error) {
    console.error('Table delete error:', error);
    res.status(500).json({ error: 'Masa silinemedi.' });
  }
});

// Settings batch update
const ALLOWED_SETTINGS_KEYS = new Set([
  'cafe_name',
  'hero_title',
  'hero_subtitle',
  'hero_image',
  'about_title',
  'about_text',
  'about_image',
  'phone',
  'email',
  'address',
  'instagram_url',
  'maps_embed_url',
  'working_hours_weekday',
  'working_hours_weekend',
  'delivery_fee_kurus',
  'minimum_order_kurus',
  'reservation_capacity',
  'reservation_hours',
  'orders_enabled',
]);

adminRouter.put('/settings', async (req, res) => {
  const body = req.body?.settings;
  if (!body || typeof body !== 'object') {
    res.status(400).json({ error: 'Geçersiz ayar verisi.' });
    return;
  }
  try {
    for (const [key, rawValue] of Object.entries(body)) {
      if (!ALLOWED_SETTINGS_KEYS.has(key)) continue;
      const value = String(rawValue ?? '').slice(0, 2000);
      if (
        (key.endsWith('_image') || key.endsWith('_url')) &&
        value &&
        !isValidSafeUrl(value)
      ) {
        res.status(400).json({ error: `Geçersiz bağlantı: ${key}` });
        return;
      }
      await db
        .insert(settings)
        .values({ key, value, updatedAt: new Date() })
        .onConflictDoUpdate({
          target: settings.key,
          set: { value, updatedAt: new Date() },
        });
    }
    res.json({ message: 'Ayarlar başarıyla kaydedildi.' });
  } catch (error) {
    console.error('Settings update error:', error);
    res.status(500).json({ error: 'Ayarlar kaydedilemedi.' });
  }
});

// Staff (cafe employees) management - admin only
const staffCreateSchema = z.object({
  username: z
    .string()
    .trim()
    .min(3)
    .max(40)
    .regex(/^[a-zA-Z0-9._-]+$/),
  fullName: z.string().trim().min(2).max(80),
  password: z.string().min(6).max(100),
});

adminRouter.get('/staff', async (_req, res) => {
  try {
    const rows = await db
      .select({
        id: admins.id,
        username: admins.username,
        fullName: admins.fullName,
        role: admins.role,
        lastLoginAt: admins.lastLoginAt,
        createdAt: admins.createdAt,
      })
      .from(admins)
      .where(eq(admins.role, 'staff'))
      .orderBy(desc(admins.createdAt));
    res.json({ staff: rows });
  } catch (error) {
    console.error('Staff list error:', error);
    res.status(500).json({ error: 'Personel listesi yüklenemedi.' });
  }
});

adminRouter.post('/staff', async (req, res) => {
  const parsed = staffCreateSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Kullanıcı adı en az 3 karakter (harf, rakam, . _ -), şifre en az 6 karakter olmalıdır.',
    });
    return;
  }
  const username = parsed.data.username.toLowerCase();
  try {
    const [existing] = await db
      .select({ id: admins.id })
      .from(admins)
      .where(eq(admins.username, username))
      .limit(1);
    if (existing) {
      res.status(409).json({ error: 'Bu kullanıcı adı zaten kullanılıyor.' });
      return;
    }
    const [row] = await db
      .insert(admins)
      .values({
        username,
        fullName: parsed.data.fullName,
        role: 'staff',
        passwordHash: hashPassword(parsed.data.password),
        mustChangePassword: false,
      })
      .returning({
        id: admins.id,
        username: admins.username,
        fullName: admins.fullName,
        role: admins.role,
        lastLoginAt: admins.lastLoginAt,
        createdAt: admins.createdAt,
      });
    res.status(201).json({ staff: row, message: 'Personel hesabı oluşturuldu.' });
  } catch (error) {
    console.error('Staff create error:', error);
    res.status(500).json({ error: 'Personel hesabı oluşturulamadı.' });
  }
});

adminRouter.patch('/staff/:id/password', async (req, res) => {
  const id = Number(req.params.id);
  const schema = z.object({ newPassword: z.string().min(6).max(100) });
  const parsed = schema.safeParse(req.body);
  if (!Number.isInteger(id) || !parsed.success) {
    res.status(400).json({ error: 'Yeni şifre en az 6 karakter olmalıdır.' });
    return;
  }
  try {
    const [row] = await db
      .update(admins)
      .set({ passwordHash: hashPassword(parsed.data.newPassword) })
      .where(and(eq(admins.id, id), eq(admins.role, 'staff')))
      .returning({ id: admins.id });
    if (!row) {
      res.status(404).json({ error: 'Personel hesabı bulunamadı.' });
      return;
    }
    res.json({ message: 'Personel şifresi güncellendi.' });
  } catch (error) {
    console.error('Staff password reset error:', error);
    res.status(500).json({ error: 'Şifre güncellenemedi.' });
  }
});

adminRouter.delete('/staff/:id', async (req, res) => {
  const id = Number(req.params.id);
  if (!Number.isInteger(id)) {
    res.status(400).json({ error: 'Geçersiz personel ID.' });
    return;
  }
  try {
    const [row] = await db
      .delete(admins)
      .where(and(eq(admins.id, id), eq(admins.role, 'staff')))
      .returning({ id: admins.id });
    if (!row) {
      res.status(404).json({ error: 'Personel hesabı bulunamadı.' });
      return;
    }
    res.json({ message: 'Personel hesabı silindi.' });
  } catch (error) {
    console.error('Staff delete error:', error);
    res.status(500).json({ error: 'Personel hesabı silinemedi.' });
  }
});
