import { Router } from 'express';
import { count, desc, eq, or } from 'drizzle-orm';
import { z } from 'zod';
import { db } from '../db/index.ts';
import { admins, orderItems, orders, reservations, users } from '../db/schema.ts';
import {
  hashPassword,
  safeCompareStrings,
  signSessionToken,
  verifyPassword,
} from '../lib/security.ts';
import { requireAuth, type AuthRequest } from '../middleware/auth.ts';
import { getCustomerLoyalty } from './loyaltyService.ts';

export const authRouter = Router();

const registerSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  phone: z.string().trim().min(7).max(25),
  email: z.string().trim().email(),
  password: z.string().min(6).max(100),
});

authRouter.post('/register', async (req, res) => {
  const parsed = registerSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Lütfen tüm alanları geçerli şekilde doldurun (şifre en az 6 karakter).' });
    return;
  }

  const email = parsed.data.email.toLowerCase();
  try {
    const [existing] = await db.select({ id: users.id }).from(users).where(eq(users.email, email)).limit(1);
    if (existing) {
      res.status(409).json({ error: 'Bu e-posta adresi ile zaten bir hesap bulunuyor.' });
      return;
    }

    const [created] = await db
      .insert(users)
      .values({
        fullName: parsed.data.fullName,
        phone: parsed.data.phone,
        email,
        passwordHash: hashPassword(parsed.data.password),
        role: 'customer',
        status: 'active',
      })
      .returning({
        id: users.id,
        fullName: users.fullName,
        phone: users.phone,
        email: users.email,
        role: users.role,
        points: users.points,
      });

    const token = signSessionToken({
      kind: 'user',
      id: created.id,
      email: created.email,
      role: 'customer',
    });

    res.status(201).json({ token, user: created });
  } catch (error) {
    console.error('Register error:', error);
    res.status(500).json({ error: 'Kayıt işlemi tamamlanamadı.' });
  }
});

const loginSchema = z.object({
  identifier: z.string().trim().min(3).max(120),
  password: z.string().min(1).max(100),
});

authRouter.post('/login', async (req, res) => {
  const parsed = loginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'E-posta/telefon ve şifre alanlarını doldurun.' });
    return;
  }

  const idValue = parsed.data.identifier.toLowerCase();
  try {
    const [user] = await db
      .select()
      .from(users)
      .where(or(eq(users.email, idValue), eq(users.phone, parsed.data.identifier)))
      .limit(1);

    if (!user || !user.passwordHash || !verifyPassword(parsed.data.password, user.passwordHash)) {
      res.status(401).json({ error: 'Giriş bilgileri hatalı.' });
      return;
    }
    if (user.status !== 'active') {
      res.status(403).json({ error: 'Hesabınız şu anda askıya alınmıştır.' });
      return;
    }

    const token = signSessionToken({
      kind: 'user',
      id: user.id,
      email: user.email,
      role: user.role === 'admin' ? 'admin' : 'customer',
    });

    res.json({
      token,
      user: {
        id: user.id,
        fullName: user.fullName,
        phone: user.phone,
        email: user.email,
        role: user.role,
        points: user.points,
      },
    });
  } catch (error) {
    console.error('Login error:', error);
    res.status(500).json({ error: 'Giriş yapılamadı.' });
  }
});

authRouter.get('/me', requireAuth, async (req: AuthRequest, res) => {
  try {
    if (req.principal?.kind === 'admin') {
      const [admin] = await db
        .select({
          id: admins.id,
          username: admins.username,
          fullName: admins.fullName,
          role: admins.role,
          mustChangePassword: admins.mustChangePassword,
        })
        .from(admins)
        .where(eq(admins.id, req.principal.adminId!))
        .limit(1);
      if (!admin) {
        res.status(404).json({ error: 'Yönetici hesabı bulunamadı.' });
        return;
      }
      res.json({
        principal: {
          kind: 'admin',
          ...admin,
          role: admin.role === 'staff' ? 'staff' : 'admin',
        },
      });
      return;
    }

    const [user] = await db
      .select({
        id: users.id,
        fullName: users.fullName,
        phone: users.phone,
        email: users.email,
        role: users.role,
        points: users.points,
        birthDate: users.birthDate,
        createdAt: users.createdAt,
      })
      .from(users)
      .where(eq(users.id, req.principal!.userId!))
      .limit(1);

    res.json({ principal: { kind: 'user', ...user } });
  } catch (error) {
    console.error('Profile fetch error:', error);
    res.status(500).json({ error: 'Profil bilgileri alınamadı.' });
  }
});

const updateProfileSchema = z.object({
  fullName: z.string().trim().min(2).max(100),
  phone: z.string().trim().min(7).max(25),
  birthDate: z
    .string()
    .trim()
    .regex(/^$|^\d{4}-\d{2}-\d{2}$/, 'Doğum tarihi YYYY-AA-GG biçiminde olmalıdır.')
    .nullable()
    .optional(),
});

authRouter.put('/profile', requireAuth, async (req: AuthRequest, res) => {
  if (req.principal?.kind !== 'user' || !req.principal.userId) {
    res.status(400).json({ error: 'Yalnızca müşteri profilleri buradan güncellenebilir.' });
    return;
  }
  const parsed = updateProfileSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Lütfen ad soyad ve telefon bilgilerini kontrol edin.' });
    return;
  }

  const birthDateInput = parsed.data.birthDate;
  const birthDate =
    birthDateInput === undefined ? undefined : birthDateInput ? birthDateInput : null;
  if (birthDate) {
    const parsedBirth = new Date(`${birthDate}T00:00:00Z`);
    if (
      Number.isNaN(parsedBirth.getTime()) ||
      parsedBirth.toISOString().slice(0, 10) !== birthDate ||
      parsedBirth.getTime() > Date.now()
    ) {
      res.status(400).json({ error: 'Lütfen geçerli bir doğum tarihi girin.' });
      return;
    }
  }

  try {
    const [updated] = await db
      .update(users)
      .set({
        fullName: parsed.data.fullName,
        phone: parsed.data.phone,
        ...(birthDate !== undefined ? { birthDate } : {}),
      })
      .where(eq(users.id, req.principal.userId))
      .returning({
        id: users.id,
        fullName: users.fullName,
        phone: users.phone,
        email: users.email,
        role: users.role,
        points: users.points,
        birthDate: users.birthDate,
      });

    res.json({ user: updated, message: 'Profil bilgileriniz güncellendi.' });
  } catch (error) {
    console.error('Profile update error:', error);
    res.status(500).json({ error: 'Profil güncellenemedi.' });
  }
});

authRouter.put('/password', requireAuth, async (req: AuthRequest, res) => {
  const schema = z.object({
    currentPassword: z.string().min(1),
    newPassword: z.string().min(6).max(100),
  });
  const parsed = schema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Yeni şifre en az 6 karakter olmalıdır.' });
    return;
  }

  try {
    if (req.principal?.kind === 'admin' && req.principal.adminId) {
      const [admin] = await db.select().from(admins).where(eq(admins.id, req.principal.adminId)).limit(1);
      if (!admin || !verifyPassword(parsed.data.currentPassword, admin.passwordHash)) {
        res.status(400).json({ error: 'Mevcut şifreniz hatalı.' });
        return;
      }
      await db
        .update(admins)
        .set({ passwordHash: hashPassword(parsed.data.newPassword), mustChangePassword: false })
        .where(eq(admins.id, admin.id));
      res.json({ message: 'Yönetici şifreniz güncellendi.' });
      return;
    }

    if (req.principal?.userId) {
      const [user] = await db.select().from(users).where(eq(users.id, req.principal.userId)).limit(1);
      if (!user || !user.passwordHash) {
        res.status(400).json({ error: 'Bu hesap Google ile bağlandığı için şifre değiştirilemez.' });
        return;
      }
      if (!verifyPassword(parsed.data.currentPassword, user.passwordHash)) {
        res.status(400).json({ error: 'Mevcut şifreniz hatalı.' });
        return;
      }
      await db
        .update(users)
        .set({ passwordHash: hashPassword(parsed.data.newPassword) })
        .where(eq(users.id, user.id));
      res.json({ message: 'Şifreniz başarıyla güncellendi.' });
    }
  } catch (error) {
    console.error('Password change error:', error);
    res.status(500).json({ error: 'Şifre değiştirilemedi.' });
  }
});

authRouter.get('/my-orders', requireAuth, async (req: AuthRequest, res) => {
  if (!req.principal?.userId) {
    res.json({ orders: [] });
    return;
  }
  try {
    const userOrders = await db
      .select()
      .from(orders)
      .where(eq(orders.userId, req.principal.userId))
      .orderBy(desc(orders.createdAt));

    const enriched = await Promise.all(
      userOrders.map(async (ord) => {
        const items = await db.select().from(orderItems).where(eq(orderItems.orderId, ord.id));
        return { ...ord, items };
      }),
    );

    res.json({ orders: enriched });
  } catch (error) {
    console.error('My orders error:', error);
    res.status(500).json({ error: 'Sipariş geçmişiniz alınamadı.' });
  }
});

authRouter.get('/my-reservations', requireAuth, async (req: AuthRequest, res) => {
  if (!req.principal?.userId) {
    res.json({ reservations: [] });
    return;
  }
  try {
    const list = await db
      .select()
      .from(reservations)
      .where(eq(reservations.userId, req.principal.userId))
      .orderBy(desc(reservations.createdAt));

    res.json({ reservations: list });
  } catch (error) {
    console.error('My reservations error:', error);
    res.status(500).json({ error: 'Rezervasyon geçmişiniz alınamadı.' });
  }
});

authRouter.post('/my-reservations/:id/cancel', requireAuth, async (req: AuthRequest, res) => {
  const id = Number(req.params.id);
  if (!req.principal?.userId || !Number.isInteger(id)) {
    res.status(400).json({ error: 'Geçersiz istek.' });
    return;
  }
  try {
    const [row] = await db
      .select()
      .from(reservations)
      .where(eq(reservations.id, id))
      .limit(1);
    if (!row || row.userId !== req.principal.userId) {
      res.status(404).json({ error: 'Rezervasyon bulunamadı.' });
      return;
    }
    const [updated] = await db
      .update(reservations)
      .set({ status: 'cancelled' })
      .where(eq(reservations.id, row.id))
      .returning();
    res.json({ reservation: updated, message: 'Rezervasyonunuz iptal edildi.' });
  } catch (error) {
    console.error('Cancel my reservation error:', error);
    res.status(500).json({ error: 'Rezervasyon iptal edilemedi.' });
  }
});

// Sadakat ve puan bilgileri (müşteri paneli + ödeme ekranı)
authRouter.get('/loyalty', requireAuth, async (req: AuthRequest, res) => {
  if (req.principal?.kind !== 'user' || !req.principal.userId) {
    res.status(403).json({ error: 'Puan bilgileri yalnızca müşteri hesapları için geçerlidir.' });
    return;
  }
  try {
    const data = await getCustomerLoyalty(req.principal.userId);
    res.json(data);
  } catch (error) {
    console.error('Loyalty fetch error:', error);
    res.status(500).json({ error: 'Puan bilgileriniz yüklenemedi.' });
  }
});

// Admin setup/claim status (for secure first-run onboarding when ADMIN_PASSCODE env is unset)
authRouter.get('/admin/status', async (_req, res) => {
  try {
    const hasEnvPasscode = Boolean(process.env['ADMIN_PASSCODE']?.trim());
    const [{ total }] = await db
      .select({ total: count() })
      .from(admins)
      .where(eq(admins.role, 'admin'));
    res.json({
      hasEnvPasscode,
      hasAdminAccount: Number(total) > 0,
      needsSetup: !hasEnvPasscode && Number(total) === 0,
    });
  } catch (error) {
    console.error('Admin status error:', error);
    res.status(500).json({ error: 'Yönetici durumu kontrol edilemedi.' });
  }
});

const adminSetupSchema = z.object({
  username: z.string().trim().min(3).max(40).regex(/^[a-zA-Z0-9._-]+$/),
  fullName: z.string().trim().min(2).max(80),
  password: z.string().min(8).max(100),
});

authRouter.post('/admin/setup', async (req, res) => {
  if (process.env['ADMIN_PASSCODE']?.trim()) {
    res.status(403).json({ error: 'Yönetici erişimi ortam değişkeni üzerinden yapılandırılmış.' });
    return;
  }
  const parsed = adminSetupSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({
      error: 'Kullanıcı adı en az 3 karakter, şifre en az 8 karakter olmalıdır.',
    });
    return;
  }

  try {
    const created = await db.transaction(async (tx) => {
      const [{ total }] = await tx
        .select({ total: count() })
        .from(admins)
        .where(eq(admins.role, 'admin'));
      if (Number(total) > 0) return null;
      const [row] = await tx
        .insert(admins)
        .values({
          username: parsed.data.username.toLowerCase(),
          fullName: parsed.data.fullName,
          role: 'admin',
          passwordHash: hashPassword(parsed.data.password),
          mustChangePassword: false,
        })
        .returning({ id: admins.id, username: admins.username, fullName: admins.fullName });
      return row;
    });

    if (!created) {
      res.status(409).json({ error: 'Yönetici hesabı zaten oluşturulmuş.' });
      return;
    }

    const token = signSessionToken({
      kind: 'admin',
      id: created.id,
      username: created.username,
      role: 'admin',
    });
    res.status(201).json({
      token,
      admin: { ...created, role: 'admin' },
    });
  } catch (error) {
    console.error('Admin setup error:', error);
    res.status(500).json({ error: 'Yönetici hesabı oluşturulamadı.' });
  }
});

const adminLoginSchema = z.object({
  username: z.string().trim().min(1).max(60),
  password: z.string().min(1).max(100),
});

authRouter.post('/admin/login', async (req, res) => {
  const parsed = adminLoginSchema.safeParse(req.body);
  if (!parsed.success) {
    res.status(400).json({ error: 'Kullanıcı adı ve şifre gereklidir.' });
    return;
  }

  const username = parsed.data.username.toLowerCase();
  const envPasscode = process.env['ADMIN_PASSCODE']?.trim();

  try {
    let [row] = await db.select().from(admins).where(eq(admins.username, username)).limit(1);

    if (row) {
      // Kayıtlı yönetici veya çalışan hesabı: şifre hash'i doğrulanır
      if (!verifyPassword(parsed.data.password, row.passwordHash)) {
        res.status(401).json({ error: 'Kullanıcı adı veya şifre hatalı.' });
        return;
      }
    } else if (envPasscode && safeCompareStrings(parsed.data.password, envPasscode)) {
      // ADMIN_PASSCODE ile ilk yönetici hesabını otomatik oluştur
      [row] = await db
        .insert(admins)
        .values({
          username,
          fullName: 'Coffee Gonya Yönetici',
          role: 'admin',
          passwordHash: hashPassword(envPasscode),
          lastLoginAt: new Date(),
        })
        .returning();
    } else {
      res.status(401).json({ error: 'Kullanıcı adı veya şifre hatalı.' });
      return;
    }

    await db.update(admins).set({ lastLoginAt: new Date() }).where(eq(admins.id, row.id));

    const role = row.role === 'staff' ? 'staff' : 'admin';
    const token = signSessionToken({
      kind: 'admin',
      id: row.id,
      username: row.username,
      role,
    });

    res.json({
      token,
      admin: {
        id: row.id,
        username: row.username,
        fullName: row.fullName,
        mustChangePassword: row.mustChangePassword,
        role,
      },
    });
  } catch (error) {
    console.error('Admin login error:', error);
    res.status(500).json({ error: 'Yönetici girişi başarısız.' });
  }
});
