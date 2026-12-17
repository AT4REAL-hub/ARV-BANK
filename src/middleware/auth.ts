import type { Request, Response, NextFunction } from 'express';
import type { DecodedIdToken } from 'firebase-admin/auth';
import { adminAuth } from '../lib/firebase-admin.ts';
import { db } from '../db/index.ts';
import { users } from '../db/schema.ts';
import { type AdminPermissionProfile } from '../kingdoms.ts';
import { resolveAdminPermissionsAsync } from '../lib/admin-directory.ts';

export interface AuthRequest extends Request {
  user?: DecodedIdToken;
  adminPerms?: AdminPermissionProfile;
}

export async function syncAdminUserRecord(
  uid: string,
  email: string,
  role: string,
): Promise<void> {
  try {
    await db
      .insert(users)
      .values({ uid, email, role, updatedAt: new Date() })
      .onConflictDoUpdate({
        target: users.uid,
        set: { email, role, updatedAt: new Date() },
      });
  } catch (error) {
    console.error('Database user upsert failed:', error);
    throw new Error('تعذر مزامنة بيانات الحساب مع قاعدة البيانات.', { cause: error });
  }
}

export const requireAuth = async (
  req: AuthRequest,
  res: Response,
  next: NextFunction,
): Promise<void> => {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'يجب تسجيل الدخول بحساب مسؤول البنك أولاً.' });
    return;
  }

  const token = authHeader.slice('Bearer '.length).trim();
  if (!token) {
    res.status(401).json({ error: 'رمز التحقق غير صالح أو فارغ.' });
    return;
  }

  try {
    const decoded = await adminAuth.verifyIdToken(token);
    if (!decoded.email_verified || !decoded.email) {
      res.status(403).json({
        error: 'هذا الحساب غير مصرّح له بإدارة بنوك أريفانيا. يجب أن يكون البريد الإلكتروني موثقاً.',
      });
      return;
    }

    const perms = await resolveAdminPermissionsAsync(decoded.email);
    if (!perms) {
      res.status(403).json({
        error: 'هذا الحساب غير مصرّح له بإدارة بنوك أريفانيا. الدخول مقتصر على المشرفين المعتمدين فقط.',
      });
      return;
    }

    req.user = decoded;
    req.adminPerms = perms;
    next();
  } catch (error) {
    console.error('Error verifying Firebase ID token:', error);
    res.status(401).json({ error: 'انتهت صلاحية جلسة الدخول أو رمز التحقق غير صالح.' });
  }
};
