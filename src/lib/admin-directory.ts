import { eq } from 'drizzle-orm';
import { db } from '../db/index.ts';
import { siteSettings } from '../db/schema.ts';
import {
  GLOBAL_ADMIN_EMAILS,
  isValidKingdomId,
  KINGDOM_ADMIN_EMAIL_MAP,
  MAIN_HERO_ADMIN_EMAIL,
  type AdminPermissionProfile,
  type KingdomId,
} from '../kingdoms.ts';
import type { ManagedAdminRecord } from '../types.ts';

export const MANAGED_ADMINS_SETTINGS_KEY = 'managedAdmins';

const CACHE_TTL_MS = 30_000;
let managedAdminsCache: { entries: ManagedAdminRecord[]; expiresAt: number } | null = null;

export function normalizeAdminEmail(email: string | null | undefined): string {
  return typeof email === 'string' ? email.trim().toLowerCase() : '';
}

export function isValidAdminEmailFormat(email: string): boolean {
  return (
    email.length >= 5 &&
    email.length <= 160 &&
    /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)
  );
}

export function isOwnerMainAdminEmail(email: string | null | undefined): boolean {
  return normalizeAdminEmail(email) === MAIN_HERO_ADMIN_EMAIL;
}

export function isProtectedLegacyAdminEmail(email: string): boolean {
  const normalized = normalizeAdminEmail(email);
  if (!normalized) return false;
  if ((GLOBAL_ADMIN_EMAILS as readonly string[]).includes(normalized)) return true;
  return Boolean(KINGDOM_ADMIN_EMAIL_MAP[normalized]);
}

export function listProtectedLegacyAdmins(): ManagedAdminRecord[] {
  const globals: ManagedAdminRecord[] = GLOBAL_ADMIN_EMAILS.map((email) => ({
    email,
    role: 'global',
    assignedKingdom: null,
    note: '',
    active: true,
    isProtectedLegacy: true,
    canEditLandingAndKingdomImages: email === MAIN_HERO_ADMIN_EMAIL,
    canManageAdminEmails: email === MAIN_HERO_ADMIN_EMAIL,
  }));

  const kingdoms: ManagedAdminRecord[] = Object.entries(KINGDOM_ADMIN_EMAIL_MAP).map(
    ([email, kingdomId]) => ({
      email,
      role: 'kingdom',
      assignedKingdom: kingdomId,
      note: '',
      active: true,
      isProtectedLegacy: true,
      canEditLandingAndKingdomImages: false,
      canManageAdminEmails: false,
    }),
  );

  return [...globals, ...kingdoms];
}

export function invalidateManagedAdminsCache(): void {
  managedAdminsCache = null;
}

function sanitizeStoredEntries(raw: unknown): ManagedAdminRecord[] {
  if (!Array.isArray(raw)) return [];
  const seen = new Set<string>();
  const result: ManagedAdminRecord[] = [];

  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const obj = item as Record<string, unknown>;
    const email = normalizeAdminEmail(typeof obj.email === 'string' ? obj.email : '');
    if (!isValidAdminEmailFormat(email)) continue;
    if (isProtectedLegacyAdminEmail(email) || seen.has(email)) continue;

    const role = obj.role === 'global' ? 'global' : obj.role === 'kingdom' ? 'kingdom' : null;
    if (!role) continue;

    let assignedKingdom: KingdomId | null = null;
    if (role === 'kingdom') {
      if (!isValidKingdomId(obj.assignedKingdom)) continue;
      assignedKingdom = obj.assignedKingdom;
    }

    seen.add(email);
    result.push({
      email,
      role,
      assignedKingdom,
      note: typeof obj.note === 'string' ? obj.note.trim().slice(0, 120) : '',
      active: obj.active !== false,
      isProtectedLegacy: false,
      canEditLandingAndKingdomImages: false,
      canManageAdminEmails: false,
      updatedAt: typeof obj.updatedAt === 'string' ? obj.updatedAt : undefined,
    });
  }

  return result;
}

export async function getManagedAdminsFromDb(forceFresh = false): Promise<ManagedAdminRecord[]> {
  if (!forceFresh && managedAdminsCache && managedAdminsCache.expiresAt > Date.now()) {
    return managedAdminsCache.entries;
  }

  const rows = await db
    .select()
    .from(siteSettings)
    .where(eq(siteSettings.key, MANAGED_ADMINS_SETTINGS_KEY))
    .limit(1);

  let entries: ManagedAdminRecord[] = [];
  if (rows[0]?.valueJson) {
    try {
      entries = sanitizeStoredEntries(JSON.parse(rows[0].valueJson));
    } catch {
      entries = [];
    }
  }

  managedAdminsCache = {
    entries,
    expiresAt: Date.now() + CACHE_TTL_MS,
  };
  return entries;
}

export async function saveManagedAdminsToDb(
  entries: ManagedAdminRecord[],
  updatedByUid: string,
): Promise<ManagedAdminRecord[]> {
  const sanitized = sanitizeStoredEntries(entries);
  const now = new Date();

  await db
    .insert(siteSettings)
    .values({
      key: MANAGED_ADMINS_SETTINGS_KEY,
      valueJson: JSON.stringify(sanitized),
      updatedBy: updatedByUid,
      updatedAt: now,
    })
    .onConflictDoUpdate({
      target: siteSettings.key,
      set: {
        valueJson: JSON.stringify(sanitized),
        updatedBy: updatedByUid,
        updatedAt: now,
      },
    });

  managedAdminsCache = {
    entries: sanitized,
    expiresAt: Date.now() + CACHE_TTL_MS,
  };
  return sanitized;
}

export async function resolveAdminPermissionsAsync(
  email: string | null | undefined,
): Promise<AdminPermissionProfile | null> {
  const normalized = normalizeAdminEmail(email);
  if (!normalized) return null;

  // Legacy core accounts are always resolved first and cannot be overridden or deleted
  if ((GLOBAL_ADMIN_EMAILS as readonly string[]).includes(normalized)) {
    const isOwner = normalized === MAIN_HERO_ADMIN_EMAIL;
    return {
      role: 'global',
      assignedKingdom: null,
      canEditLandingAndKingdomImages: isOwner,
      canManageAdminEmails: isOwner,
    };
  }

  const legacyKingdom = KINGDOM_ADMIN_EMAIL_MAP[normalized];
  if (legacyKingdom) {
    return {
      role: 'kingdom',
      assignedKingdom: legacyKingdom,
      canEditLandingAndKingdomImages: false,
      canManageAdminEmails: false,
    };
  }

  // Dynamically managed accounts added exclusively by bankadmin4real@gmail.com
  const dynamicList = await getManagedAdminsFromDb();
  const match = dynamicList.find((entry) => entry.email === normalized && entry.active);
  if (!match) return null;

  if (match.role === 'global') {
    return {
      role: 'global',
      assignedKingdom: null,
      canEditLandingAndKingdomImages: false,
      canManageAdminEmails: false,
    };
  }

  if (match.assignedKingdom && isValidKingdomId(match.assignedKingdom)) {
    return {
      role: 'kingdom',
      assignedKingdom: match.assignedKingdom,
      canEditLandingAndKingdomImages: false,
      canManageAdminEmails: false,
    };
  }

  return null;
}
