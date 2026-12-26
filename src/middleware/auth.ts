import type { Request, Response, NextFunction } from 'express';
import { eq } from 'drizzle-orm';
import { adminAuth } from '../lib/firebase-admin.ts';
import { verifySessionToken } from '../lib/security.ts';
import { db } from '../db/index.ts';
import { admins, users } from '../db/schema.ts';

export const OWNER_ADMIN_EMAIL = '1omerarikboga@gmail.com';

export interface AuthenticatedPrincipal {
  kind: 'user' | 'admin';
  userId?: number;
  adminId?: number;
  firebaseUid?: string;
  email?: string;
  username?: string;
  fullName: string;
  role: 'customer' | 'admin' | 'staff';
}

export interface AuthRequest extends Request {
  principal?: AuthenticatedPrincipal;
}

async function resolveBearerToken(token: string): Promise<AuthenticatedPrincipal | null> {
  // 1. Check custom HMAC session token (email/password customer or admin)
  const session = verifySessionToken(token);
  if (session) {
    if (session.kind === 'admin') {
      const [adminRow] = await db
        .select({
          id: admins.id,
          username: admins.username,
          fullName: admins.fullName,
          role: admins.role,
        })
        .from(admins)
        .where(eq(admins.id, session.id))
        .limit(1);
      if (!adminRow) return null;
      return {
        kind: 'admin',
        adminId: adminRow.id,
        username: adminRow.username,
        fullName: adminRow.fullName,
        role: adminRow.role === 'staff' ? 'staff' : 'admin',
      };
    }

    const [userRow] = await db
      .select({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
        status: users.status,
      })
      .from(users)
      .where(eq(users.id, session.id))
      .limit(1);
    if (!userRow || userRow.status !== 'active') return null;
    return {
      kind: 'user',
      userId: userRow.id,
      email: userRow.email,
      fullName: userRow.fullName,
      role: userRow.role === 'admin' ? 'admin' : 'customer',
    };
  }

  // 2. Fallback to Firebase Auth ID token verification (Google Sign-In)
  try {
    const decoded = await adminAuth.verifyIdToken(token);
    const email = (decoded.email ?? '').toLowerCase();
    const isOwner = email === OWNER_ADMIN_EMAIL.toLowerCase();
    const fullName = decoded.name || email.split('@')[0] || 'Misafir';

    const [existing] = await db
      .select({
        id: users.id,
        email: users.email,
        fullName: users.fullName,
        role: users.role,
        status: users.status,
      })
      .from(users)
      .where(eq(users.uid, decoded.uid))
      .limit(1);

    let userRow = existing;
    if (!userRow && email) {
      const [byEmail] = await db
        .select({
          id: users.id,
          email: users.email,
          fullName: users.fullName,
          role: users.role,
          status: users.status,
        })
        .from(users)
        .where(eq(users.email, email))
        .limit(1);
      if (byEmail) {
        const [updated] = await db
          .update(users)
          .set({
            uid: decoded.uid,
            role: isOwner ? 'admin' : byEmail.role,
          })
          .where(eq(users.id, byEmail.id))
          .returning({
            id: users.id,
            email: users.email,
            fullName: users.fullName,
            role: users.role,
            status: users.status,
          });
        userRow = updated;
      } else {
        const [created] = await db
          .insert(users)
          .values({
            uid: decoded.uid,
            email,
            fullName,
            role: isOwner ? 'admin' : 'customer',
          })
          .onConflictDoUpdate({
            target: users.uid,
            set: { email, role: isOwner ? 'admin' : 'customer' },
          })
          .returning({
            id: users.id,
            email: users.email,
            fullName: users.fullName,
            role: users.role,
            status: users.status,
          });
        userRow = created;
      }
    }

    if (!userRow || userRow.status !== 'active') return null;

    return {
      kind: 'user',
      userId: userRow.id,
      firebaseUid: decoded.uid,
      email: userRow.email,
      fullName: userRow.fullName,
      role: userRow.role === 'admin' || isOwner ? 'admin' : 'customer',
    };
  } catch {
    return null;
  }
}

function extractBearer(req: Request): string | null {
  const header = req.headers.authorization;
  if (!header || !header.startsWith('Bearer ')) return null;
  const token = header.slice('Bearer '.length).trim();
  return token || null;
}

export const optionalAuth = async (
  req: AuthRequest,
  _res: Response,
  next: NextFunction,
): Promise<void> => {
  const token = extractBearer(req);
  if (token) {
    try {
      const principal = await resolveBearerToken(token);
      if (principal) req.principal = principal;
    } catch (error) {
      console.error('Optional auth error:', error);
    }
  }
  next();
};

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const token = extractBearer(req);
  if (!token) {
    res.status(401).json({ error: 'Bu işlem için giriş yapmanız gerekiyor.' });
    return;
  }
  try {
    const principal = await resolveBearerToken(token);
    if (!principal) {
      res.status(401).json({ error: 'Oturum geçersiz veya süresi dolmuş.' });
      return;
    }
    req.principal = principal;
    next();
  } catch (error) {
    console.error('Auth verification failed:', error);
    res.status(401).json({ error: 'Kimlik doğrulama başarısız.' });
  }
};

export const requireAdmin = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  await requireAuth(req, res, () => {
    if (req.principal?.role !== 'admin') {
      res.status(403).json({ error: 'Bu alana yalnızca yöneticiler erişebilir.' });
      return;
    }
    next();
  });
};

export const requireStaff = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  await requireAuth(req, res, () => {
    if (req.principal?.role !== 'admin' && req.principal?.role !== 'staff') {
      res.status(403).json({ error: 'Bu alana yalnızca yöneticiler veya kafe çalışanları erişebilir.' });
      return;
    }
    next();
  });
};
