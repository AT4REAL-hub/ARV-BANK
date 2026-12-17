import 'dotenv/config';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import express, { type Request, type Response } from 'express';
import { and, asc, eq, isNull, ne, or, sql } from 'drizzle-orm';
import { db } from './src/db/index.ts';
import {
  adminConfigs,
  guildMembers,
  guilds,
  guildSubAdminCodes,
  kingdomSettings,
  mediaAssets,
  royalMembers,
  siteSettings,
} from './src/db/schema.ts';
import { adminAuth } from './src/lib/firebase-admin.ts';
import {
  requireAuth,
  syncAdminUserRecord,
  type AuthRequest,
} from './src/middleware/auth.ts';
import {
  getDefaultKingdomDefinition,
  isValidKingdomId,
  KINGDOM_IDS,
  MAIN_HERO_ADMIN_EMAIL,
  normalizeKingdomId,
  type AdminPermissionProfile,
  type KingdomDefinition,
  type KingdomId,
} from './src/kingdoms.ts';
import {
  getManagedAdminsFromDb,
  isOwnerMainAdminEmail,
  isProtectedLegacyAdminEmail,
  isValidAdminEmailFormat,
  listProtectedLegacyAdmins,
  normalizeAdminEmail,
  resolveAdminPermissionsAsync,
  saveManagedAdminsToDb,
} from './src/lib/admin-directory.ts';
import {
  getGuildRank,
  getKingdomRank,
  getKingdomRankStoredTitle,
  GUILD_RANKS,
  KINGDOM_PERMANENT_RANKS,
} from './src/ranks.ts';
import { extractLawsPlainText, sanitizeLawsHtml } from './src/lib/laws-sanitizer.ts';

const DEFAULT_LANDING_AVATAR_URL = '/assets/aistudio/IMG-20261211-WA0173_a4579656.jpg';
const DEFAULT_BANK_SUPERVISORS = {
  elite: 'المسؤول⚖️:شادو',
  yumir: '',
  south: '',
};
const DEFAULT_FREEZE_STATE = {
  frozen: false,
  updatedByEmail: '',
};

const MAX_NAME_LEN = 80;
const MAX_DESC_LEN = 500;
const MAX_NOTES_LEN = 500;
const MAX_BALANCE = 9_000_000_000_000;
const MAX_LAWS_HTML_CHARS = 2_000_000;
const KINGDOM_LAWS_SETTINGS_KEY = 'kingdomLaws';
const MAX_IMAGE_BYTES = 550 * 1024;
const ALLOWED_IMAGE_MIMES = new Set(['image/webp', 'image/jpeg', 'image/png', 'image/gif']);
const ALLOWED_SITE_SLOTS = new Set(['landing', 'kingdom_elite', 'kingdom_yumir', 'kingdom_south']);
const UUID_REGEX = /^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const ID_REGEX = /^[a-zA-Z0-9_-]{1,128}$/;
const HEX64_REGEX = /^[a-f0-9]{64}$/;

const app = express();
app.set('trust proxy', 1);
app.use(express.json({ limit: '12mb' }));

// Always prevent browser/proxy caching of dynamic API JSON so reads come directly from Cloud SQL
app.use('/api', (req, res, next) => {
  if (!req.path.startsWith('/media/')) {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
  }
  next();
});

// Per-IP rate limiter for 4-digit sub-admin passcode login attempts
const subAdminAttempts = new Map<string, { count: number; resetAt: number }>();
const SUB_ADMIN_WINDOW_MS = 15 * 60 * 1000;
const MAX_SUB_ADMIN_ATTEMPTS = 18;

function checkSubAdminRateLimit(ip: string): boolean {
  const now = Date.now();
  const entry = subAdminAttempts.get(ip);
  if (!entry || entry.resetAt <= now) {
    subAdminAttempts.set(ip, { count: 1, resetAt: now + SUB_ADMIN_WINDOW_MS });
    return true;
  }
  if (entry.count >= MAX_SUB_ADMIN_ATTEMPTS) return false;
  entry.count += 1;
  return true;
}

function clearSubAdminRateLimit(ip: string): void {
  subAdminAttempts.delete(ip);
}

// ---------- Utility Helpers ----------
function clampString(value: unknown, maxLen: number): string {
  return typeof value === 'string' ? value.trim().slice(0, maxLen) : '';
}

function sha256Hex(value: string): string {
  return crypto.createHash('sha256').update(value, 'utf8').digest('hex');
}

function hashVaultPassword(password: string): string {
  const salt = crypto.randomBytes(16).toString('hex');
  const derived = crypto.scryptSync(password, salt, 64).toString('hex');
  return `scrypt:${salt}:${derived}`;
}

function verifyVaultPassword(password: string, storedHash: string): boolean {
  if (!storedHash) return false;
  if (storedHash.startsWith('scrypt:')) {
    const parts = storedHash.split(':');
    if (parts.length !== 3) return false;
    const [, salt, expectedHex] = parts;
    const actual = crypto.scryptSync(password, salt, 64);
    const expected = Buffer.from(expectedHex, 'hex');
    if (actual.length !== expected.length) return false;
    return crypto.timingSafeEqual(actual, expected);
  }
  return false;
}

function getAdminConfigId(perms: AdminPermissionProfile): string {
  if (perms.role === 'global') return 'security';
  return `security_${perms.assignedKingdom || 'elite'}`;
}

function defaultManagerTitle(perms: AdminPermissionProfile): string {
  if (perms.role === 'global') return 'المسؤول العام لبنوك أريفانيا';
  const kName = getDefaultKingdomDefinition(perms.assignedKingdom || 'elite').nameAr;
  return `مسؤول بنك مملكة ${kName}`;
}

function canManageKingdom(perms: AdminPermissionProfile, kingdomId: KingdomId): boolean {
  return perms.role === 'global' || perms.assignedKingdom === kingdomId;
}

function canManageRoyalRank(
  perms: AdminPermissionProfile,
  rankOrder: number,
  kingdomId: KingdomId | null,
): boolean {
  if (rankOrder <= 3) return perms.role === 'global';
  return kingdomId !== null && canManageKingdom(perms, kingdomId);
}

function sortGuilds<T extends { name: string }>(list: T[]): T[] {
  return [...list].sort((a, b) =>
    a.name.localeCompare(b.name, 'ar', { sensitivity: 'base', numeric: true }),
  );
}

function sortMembers<T extends { rankOrder: number; name: string }>(list: T[]): T[] {
  return [...list].sort(
    (a, b) =>
      a.rankOrder - b.rankOrder ||
      a.name.localeCompare(b.name, 'ar', { sensitivity: 'base', numeric: true }),
  );
}

function sortRoyals<T extends { rankOrder: number; displayName: string }>(list: T[]): T[] {
  return [...list].sort(
    (a, b) =>
      a.rankOrder - b.rankOrder ||
      a.displayName.localeCompare(b.displayName, 'ar', { sensitivity: 'base', numeric: true }),
  );
}

function normalizeRoyalTitle(rankOrder: number, rankTitle: string, kingdomId: KingdomId | null): string {
  if (rankOrder === 1) return 'امبراطور اريفانيا';
  return rankTitle || getKingdomRankStoredTitle(rankOrder, kingdomId);
}

function extractOwnedMediaId(url: string | null | undefined): string | null {
  if (typeof url !== 'string') return null;
  if (!url.startsWith('/api/media/')) return null;
  const id = url.slice('/api/media/'.length).trim();
  return UUID_REGEX.test(id) ? id : null;
}

function parseDataImageUrl(value: string): { mimeType: string; dataBase64: string } {
  const match = /^data:(image\/[a-z0-9.+-]+);base64,([A-Za-z0-9+/=\s]+)$/i.exec(value.trim());
  if (!match) {
    throw new HttpError(400, 'صيغة الصورة غير مدعومة. يرجى اختيار صورة بصيغة WebP أو PNG أو JPG.');
  }
  const rawMime = match[1].toLowerCase() === 'image/jpg' ? 'image/jpeg' : match[1].toLowerCase();
  if (!ALLOWED_IMAGE_MIMES.has(rawMime)) {
    throw new HttpError(400, 'نوع الصورة غير مسموح به. الأنواع المدعومة: WebP, JPEG, PNG, GIF.');
  }
  const cleanedB64 = match[2].replace(/\s+/g, '');
  const buffer = Buffer.from(cleanedB64, 'base64');
  if (buffer.byteLength === 0) {
    throw new HttpError(400, 'بيانات الصورة فارغة أو تالفة.');
  }
  if (buffer.byteLength > MAX_IMAGE_BYTES) {
    throw new HttpError(400, 'حجم الصورة كبير جداً. يرجى اختيار صورة أصغر (الحد الأقصى 550 كيلوبايت).');
  }
  return { mimeType: rawMime, dataBase64: buffer.toString('base64') };
}

async function saveImageInput(input: unknown): Promise<string | null> {
  if (typeof input !== 'string') return null;
  const trimmed = input.trim();
  if (!trimmed) return null;

  if (trimmed.startsWith('data:')) {
    const { mimeType, dataBase64 } = parseDataImageUrl(trimmed);
    const id = crypto.randomUUID();
    await db.insert(mediaAssets).values({ id, mimeType, dataBase64 });
    return `/api/media/${id}`;
  }

  if (
    trimmed.startsWith('/api/media/') ||
    trimmed.startsWith('/assets/') ||
    trimmed.startsWith('/src/assets/')
  ) {
    return trimmed.slice(0, 500);
  }

  throw new HttpError(400, 'يرجى رفع الصورة مباشرة من جهازك.');
}

async function deleteOwnedMedia(url: string | null | undefined): Promise<void> {
  const id = extractOwnedMediaId(url);
  if (!id) return;
  try {
    await db.delete(mediaAssets).where(eq(mediaAssets.id, id));
  } catch (err) {
    console.error('Failed to delete unused media asset:', err);
  }
}

class HttpError extends Error {
  status: number;
  constructor(status: number, message: string) {
    super(message);
    this.status = status;
  }
}

function sendRouteError(res: Response, error: unknown, fallbackAr: string): void {
  if (error instanceof HttpError) {
    res.status(error.status).json({ error: error.message });
    return;
  }
  console.error('API route error:', error);
  res.status(500).json({ error: fallbackAr });
}

// ---------- Data Access Helpers (Two-Layer Sanitization) ----------
async function getFreezeStateDb(): Promise<{ frozen: boolean; updatedByEmail: string }> {
  try {
    const rows = await db
      .select()
      .from(siteSettings)
      .where(eq(siteSettings.key, 'freezeMode'))
      .limit(1);
    if (!rows[0]) return { ...DEFAULT_FREEZE_STATE };
    const parsed = JSON.parse(rows[0].valueJson) as { frozen?: unknown; updatedByEmail?: unknown };
    return {
      frozen: Boolean(parsed.frozen),
      updatedByEmail: typeof parsed.updatedByEmail === 'string' ? parsed.updatedByEmail : '',
    };
  } catch (error) {
    console.error('Failed to read freezeMode:', error);
    throw new Error('تعذر قراءة حالة البنك من قاعدة البيانات.', { cause: error });
  }
}

async function assertNotFrozen(): Promise<void> {
  const state = await getFreezeStateDb();
  if (state.frozen) {
    throw new HttpError(403, 'البنك ليس قابلاً للتعديل حاليًا.');
  }
}

async function getKingdomSettingsMapDb(): Promise<Record<KingdomId, KingdomDefinition>> {
  try {
    const rows = await db.select().from(kingdomSettings);
    const byId = new Map(rows.map((r) => [r.kingdomId, r]));
    const result = {} as Record<KingdomId, KingdomDefinition>;
    for (const kId of KINGDOM_IDS) {
      const def = getDefaultKingdomDefinition(kId);
      const override = byId.get(kId);
      result[kId] = override
        ? {
            id: kId,
            nameAr: override.nameAr.trim() || def.nameAr,
            nameEn: override.nameEn.trim() || def.nameEn,
            displayName: override.nameEn.trim() || def.displayName,
            taglineAr: override.taglineAr,
            taglineEn: override.taglineEn,
            defaultBannerUrl: def.defaultBannerUrl,
          }
        : { ...def };
    }
    return result;
  } catch (error) {
    console.error('Failed to read kingdom settings:', error);
    throw new Error('تعذر قراءة إعدادات الممالك من قاعدة البيانات.', { cause: error });
  }
}

async function getBrandingImagesDb() {
  const defaults = {
    landingImageUrl: DEFAULT_LANDING_AVATAR_URL,
    kingdomImages: {
      elite: getDefaultKingdomDefinition('elite').defaultBannerUrl,
      yumir: getDefaultKingdomDefinition('yumir').defaultBannerUrl,
      south: getDefaultKingdomDefinition('south').defaultBannerUrl,
    },
  };
  try {
    const rows = await db
      .select()
      .from(siteSettings)
      .where(
        or(
          eq(siteSettings.key, 'landing'),
          eq(siteSettings.key, 'kingdom_elite'),
          eq(siteSettings.key, 'kingdom_yumir'),
          eq(siteSettings.key, 'kingdom_south'),
        ),
      );
    const readVal = (key: string, fallback: string) => {
      const row = rows.find((r) => r.key === key);
      if (!row) return fallback;
      try {
        const parsed = JSON.parse(row.valueJson) as { imageUrl?: unknown };
        return typeof parsed.imageUrl === 'string' && parsed.imageUrl.trim()
          ? parsed.imageUrl.trim()
          : fallback;
      } catch {
        return fallback;
      }
    };
    return {
      landingImageUrl: readVal('landing', defaults.landingImageUrl),
      kingdomImages: {
        elite: readVal('kingdom_elite', defaults.kingdomImages.elite),
        yumir: readVal('kingdom_yumir', defaults.kingdomImages.yumir),
        south: readVal('kingdom_south', defaults.kingdomImages.south),
      },
    };
  } catch (error) {
    console.error('Failed to read branding images:', error);
    throw new Error('تعذر قراءة صور الواجهة من قاعدة البيانات.', { cause: error });
  }
}

async function getBankSupervisorsDb() {
  try {
    const rows = await db
      .select()
      .from(siteSettings)
      .where(eq(siteSettings.key, 'bankSupervisors'))
      .limit(1);
    if (!rows[0]) return { ...DEFAULT_BANK_SUPERVISORS };
    const parsed = JSON.parse(rows[0].valueJson) as Record<string, unknown>;
    return {
      elite:
        typeof parsed.elite === 'string'
          ? parsed.elite.trim().slice(0, MAX_NAME_LEN)
          : DEFAULT_BANK_SUPERVISORS.elite,
      yumir: typeof parsed.yumir === 'string' ? parsed.yumir.trim().slice(0, MAX_NAME_LEN) : '',
      south: typeof parsed.south === 'string' ? parsed.south.trim().slice(0, MAX_NAME_LEN) : '',
    };
  } catch (error) {
    console.error('Failed to read bank supervisors:', error);
    throw new Error('تعذر قراءة بيانات المشرفين من قاعدة البيانات.', { cause: error });
  }
}

async function getKingdomLawsDb(): Promise<{ content: string; updatedAt: string | null }> {
  try {
    const rows = await db
      .select()
      .from(siteSettings)
      .where(eq(siteSettings.key, KINGDOM_LAWS_SETTINGS_KEY))
      .limit(1);
    if (!rows[0]) {
      return { content: '', updatedAt: null };
    }
    const parsed = JSON.parse(rows[0].valueJson) as { content?: unknown; updatedAt?: unknown };
    const rawContent = typeof parsed.content === 'string' ? parsed.content : '';
    const sanitized = rawContent ? sanitizeLawsHtml(rawContent) : '';
    return {
      content: sanitized,
      updatedAt:
        typeof parsed.updatedAt === 'string' && parsed.updatedAt.trim()
          ? parsed.updatedAt.trim()
          : rows[0].updatedAt
            ? rows[0].updatedAt.toISOString()
            : null,
    };
  } catch (error) {
    console.error('Failed to read kingdom laws:', error);
    throw new Error('تعذر قراءة قوانين المملكة من قاعدة البيانات.', { cause: error });
  }
}

async function getOrDefaultAdminConfigDb(perms: AdminPermissionProfile) {
  const configId = getAdminConfigId(perms);
  const rows = await db
    .select()
    .from(adminConfigs)
    .where(eq(adminConfigs.configId, configId))
    .limit(1);
  if (!rows[0]) {
    return {
      configId,
      vaultLockEnabled: false,
      vaultPasswordHash: '',
      managerTitle: defaultManagerTitle(perms),
    };
  }
  return {
    configId: rows[0].configId,
    vaultLockEnabled: rows[0].vaultLockEnabled,
    vaultPasswordHash: rows[0].vaultPasswordHash,
    managerTitle: rows[0].managerTitle || defaultManagerTitle(perms),
  };
}

async function generateUniqueFourDigitCode(excludeGuildId?: string): Promise<{
  code: string;
  passcodeHash: string;
}> {
  const existingRows = await db
    .select({ guildId: guildSubAdminCodes.guildId, code: guildSubAdminCodes.code })
    .from(guildSubAdminCodes);
  const used = new Set(
    existingRows.filter((r) => r.guildId !== excludeGuildId).map((r) => r.code),
  );
  for (let attempt = 0; attempt < 200; attempt += 1) {
    const candidate = String(crypto.randomInt(1000, 10000));
    if (!used.has(candidate)) {
      return { code: candidate, passcodeHash: sha256Hex(candidate) };
    }
  }
  throw new HttpError(500, 'تعذر توليد كود مشرف فرعي فريد، يرجى إدخال كود مخصص.');
}

async function listRoyalMembersDb(kingdomId?: KingdomId) {
  const rows = kingdomId
    ? await db
        .select()
        .from(royalMembers)
        .where(or(isNull(royalMembers.kingdomId), sql`${royalMembers.rankOrder} <= 3`, eq(royalMembers.kingdomId, kingdomId)))
        .orderBy(asc(royalMembers.rankOrder))
        .limit(200)
    : await db.select().from(royalMembers).orderBy(asc(royalMembers.rankOrder)).limit(500);

  return sortRoyals(
    rows.map((r) => {
      const normK: KingdomId | null = r.rankOrder <= 3 ? null : normalizeKingdomId(r.kingdomId);
      return {
        id: r.id,
        kingdomId: normK,
        rankOrder: r.rankOrder,
        rankTitle: normalizeRoyalTitle(r.rankOrder, r.rankTitle, normK),
        displayName: r.displayName,
        notes: r.notes,
        isInfinite: true as const,
        isRegistered: true,
        imageUrl: r.imageUrl ?? null,
      };
    }),
  );
}

async function resolveGuildWriteActor(
  req: Request,
  guildId: string,
): Promise<{ actorUid: string; kingdomId: KingdomId; isSubAdmin: boolean }> {
  await assertNotFrozen();

  const guildRows = await db.select().from(guilds).where(eq(guilds.id, guildId)).limit(1);
  if (!guildRows[0]) {
    throw new HttpError(404, 'النقابة المطلوبة غير موجودة.');
  }
  const guildKingdom = normalizeKingdomId(guildRows[0].kingdomId);

  const authHeader = req.headers.authorization;
  if (authHeader && authHeader.startsWith('Bearer ')) {
    const token = authHeader.slice('Bearer '.length).trim();
    let decoded;
    try {
      decoded = await adminAuth.verifyIdToken(token);
    } catch {
      throw new HttpError(401, 'انتهت صلاحية جلسة الدخول أو رمز التحقق غير صالح.');
    }
    if (!decoded.email_verified || !decoded.email) {
      throw new HttpError(403, 'هذا الحساب غير مصرّح له بالإدارة.');
    }
    const perms = await resolveAdminPermissionsAsync(decoded.email);
    if (!perms || !canManageKingdom(perms, guildKingdom)) {
      throw new HttpError(403, 'ليست لديك صلاحية إدارة نقابات هذه المملكة.');
    }
    return { actorUid: decoded.uid, kingdomId: guildKingdom, isSubAdmin: false };
  }

  const subHashHeader = req.headers['x-subadmin-passcode-hash'];
  const passcodeHash = typeof subHashHeader === 'string' ? subHashHeader.trim().toLowerCase() : '';
  if (HEX64_REGEX.test(passcodeHash)) {
    const codeRows = await db
      .select()
      .from(guildSubAdminCodes)
      .where(
        and(
          eq(guildSubAdminCodes.guildId, guildId),
          eq(guildSubAdminCodes.passcodeHash, passcodeHash),
          eq(guildSubAdminCodes.active, true),
        ),
      )
      .limit(1);
    if (!codeRows[0]) {
      throw new HttpError(403, 'كود المشرف الفرعي غير صالح أو تم تعطيله.');
    }
    return { actorUid: `subadmin_${guildId}`, kingdomId: guildKingdom, isSubAdmin: true };
  }

  throw new HttpError(401, 'يجب تسجيل الدخول بحساب مسؤول البنك أو كود المشرف الفرعي أولاً.');
}

// ---------- Media Binary Endpoint ----------
app.get('/api/media/:id', async (req: Request, res: Response) => {
  const id = String(req.params.id || '').trim();
  if (!UUID_REGEX.test(id)) {
    res.status(404).end();
    return;
  }
  try {
    const rows = await db
      .select({ mimeType: mediaAssets.mimeType, dataBase64: mediaAssets.dataBase64 })
      .from(mediaAssets)
      .where(eq(mediaAssets.id, id))
      .limit(1);
    if (!rows[0]) {
      res.status(404).end();
      return;
    }
    res.setHeader('Content-Type', rows[0].mimeType);
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.send(Buffer.from(rows[0].dataBase64, 'base64'));
  } catch (error) {
    console.error('Failed to serve media asset:', error);
    res.status(500).end();
  }
});

// ---------- Health Check & Public Read Endpoints ----------
app.get('/api/health', async (_req: Request, res: Response) => {
  try {
    await db.execute(sql`SELECT 1`);
    res.json({ ok: true, database: 'connected' });
  } catch (error) {
    console.error('Health check failed:', error);
    res.status(503).json({ ok: false, database: 'unavailable' });
  }
});

app.get('/api/ranks', (_req: Request, res: Response) => {
  res.json({ kingdomRanks: KINGDOM_PERMANENT_RANKS, guildRanks: GUILD_RANKS });
});

app.get('/api/site/freeze', async (_req: Request, res: Response) => {
  try {
    res.json(await getFreezeStateDb());
  } catch (error) {
    sendRouteError(res, error, 'تعذر قراءة حالة البنك.');
  }
});

app.get('/api/site/branding', async (_req: Request, res: Response) => {
  try {
    res.json(await getBrandingImagesDb());
  } catch (error) {
    sendRouteError(res, error, 'تعذر قراءة صور الموقع.');
  }
});

app.get('/api/site/supervisors', async (_req: Request, res: Response) => {
  try {
    res.json(await getBankSupervisorsDb());
  } catch (error) {
    sendRouteError(res, error, 'تعذر قراءة أسماء المشرفين.');
  }
});

app.get('/api/site/kingdoms', async (_req: Request, res: Response) => {
  try {
    res.json(await getKingdomSettingsMapDb());
  } catch (error) {
    sendRouteError(res, error, 'تعذر قراءة إعدادات الممالك.');
  }
});

app.get('/api/site/laws', async (_req: Request, res: Response) => {
  try {
    res.json(await getKingdomLawsDb());
  } catch (error) {
    sendRouteError(res, error, 'تعذر قراءة قوانين المملكة.');
  }
});

app.get('/api/guilds', async (req: Request, res: Response) => {
  try {
    const rawKingdom = typeof req.query.kingdomId === 'string' ? req.query.kingdomId.trim() : '';
    const targetKingdom: KingdomId = isValidKingdomId(rawKingdom) ? rawKingdom : 'elite';
    const rows = await db
      .select()
      .from(guilds)
      .where(eq(guilds.kingdomId, targetKingdom))
      .limit(200);

    res.json({
      guilds: sortGuilds(
        rows.map((g) => ({
          id: g.id,
          kingdomId: normalizeKingdomId(g.kingdomId),
          name: g.name,
          description: g.description,
          imageUrl: g.imageUrl ?? null,
          memberCount: g.memberCount,
        })),
      ),
    });
  } catch (error) {
    sendRouteError(res, error, 'تعذر تحميل قائمة النقابات من قاعدة البيانات.');
  }
});

app.get('/api/guilds/:id', async (req: Request, res: Response) => {
  try {
    const guildId = String(req.params.id || '').trim();
    if (!ID_REGEX.test(guildId)) {
      throw new HttpError(400, 'معرّف النقابة غير صالح.');
    }

    const [guildRows, memberRows] = await Promise.all([
      db.select().from(guilds).where(eq(guilds.id, guildId)).limit(1),
      db
        .select()
        .from(guildMembers)
        .where(eq(guildMembers.guildId, guildId))
        .orderBy(asc(guildMembers.rankOrder))
        .limit(500),
    ]);

    if (!guildRows[0]) {
      throw new HttpError(404, 'النقابة المطلوبة غير موجودة.');
    }

    const g = guildRows[0];
    const kId = normalizeKingdomId(g.kingdomId);
    const royals = await listRoyalMembersDb(kId);

    res.json({
      guild: {
        id: g.id,
        kingdomId: kId,
        name: g.name,
        description: g.description,
        imageUrl: g.imageUrl ?? null,
        memberCount: memberRows.length,
      },
      royalMembers: royals,
      guildMembers: sortMembers(
        memberRows.map((m) => ({
          id: m.id,
          guildId: m.guildId,
          name: m.name,
          rankKey: m.rankKey,
          rankTitle: m.rankTitle,
          rankOrder: m.rankOrder,
          balance: m.isInfinite ? null : Number(m.balance),
          isInfinite: m.isInfinite,
          notes: m.notes,
          imageUrl: m.imageUrl ?? null,
        })),
      ),
    });
  } catch (error) {
    sendRouteError(res, error, 'تعذر تحميل بيانات النقابة.');
  }
});

app.get('/api/royal-members', async (req: Request, res: Response) => {
  try {
    const rawKingdom = typeof req.query.kingdomId === 'string' ? req.query.kingdomId.trim() : '';
    const kingdomId = isValidKingdomId(rawKingdom) ? rawKingdom : undefined;
    const list = await listRoyalMembersDb(kingdomId);
    res.json({ royalMembers: list });
  } catch (error) {
    sendRouteError(res, error, 'تعذر تحميل قائمة الرتب الملكية.');
  }
});

// ---------- Auth Endpoints ----------
app.post('/api/auth/resolve', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = req.user!;
    const perms = req.adminPerms!;
    const email = (user.email || '').trim().toLowerCase();

    await syncAdminUserRecord(user.uid, email, perms.role);

    const freeze = await getFreezeStateDb();
    if (freeze.frozen && perms.role !== 'global') {
      throw new HttpError(
        403,
        'البنك ليس قابلاً للتعديل حاليًا. الدخول أثناء التجميد مقتصر على المشرفين العامّين لإلغاء التجميد فقط.',
      );
    }

    const cfg = await getOrDefaultAdminConfigDb(perms);
    const hasVaultLock = cfg.vaultLockEnabled && Boolean(cfg.vaultPasswordHash);

    res.json({
      admin: {
        uid: user.uid,
        email,
        username: cfg.managerTitle,
        role: perms.role,
        assignedKingdom: perms.assignedKingdom,
        canEditLandingAndKingdomImages: perms.canEditLandingAndKingdomImages,
        canManageAdminEmails: perms.canManageAdminEmails,
        canManageKingdomLaws: isOwnerMainAdminEmail(email),
        vaultLockEnabled: hasVaultLock,
      },
      requiresVaultUnlock: hasVaultLock,
    });
  } catch (error) {
    sendRouteError(res, error, 'تعذر التحقق من حساب المشرف.');
  }
});

app.post('/api/auth/verify-vault', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const password = typeof req.body?.password === 'string' ? req.body.password : '';
    const cfg = await getOrDefaultAdminConfigDb(req.adminPerms!);
    if (!cfg.vaultLockEnabled || !cfg.vaultPasswordHash) {
      res.json({ valid: true });
      return;
    }
    res.json({ valid: verifyVaultPassword(password, cfg.vaultPasswordHash) });
  } catch (error) {
    sendRouteError(res, error, 'تعذر التحقق من كلمة السر الإضافية.');
  }
});

app.post('/api/auth/sub-admin', async (req: Request, res: Response) => {
  try {
    const ip = req.ip || 'unknown';
    if (!checkSubAdminRateLimit(ip)) {
      throw new HttpError(429, 'تم تجاوز عدد المحاولات المسموح بها. يرجى الانتظار والمحاولة لاحقًا.');
    }

    const code = typeof req.body?.code === 'string' ? req.body.code.trim() : '';
    if (!/^\d{4}$/.test(code)) {
      throw new HttpError(400, 'يجب أن يتكون كود المشرف الفرعي من 4 أرقام فقط.');
    }

    await assertNotFrozen();

    const passcodeHash = sha256Hex(code);
    const rows = await db
      .select({
        guildId: guildSubAdminCodes.guildId,
        kingdomId: guildSubAdminCodes.kingdomId,
        guildName: guilds.name,
        active: guildSubAdminCodes.active,
      })
      .from(guildSubAdminCodes)
      .innerJoin(guilds, eq(guildSubAdminCodes.guildId, guilds.id))
      .where(eq(guildSubAdminCodes.passcodeHash, passcodeHash))
      .limit(1);

    if (!rows[0] || !rows[0].active) {
      throw new HttpError(401, 'كود المشرف الفرعي غير صحيح أو غير مفعّل.');
    }

    clearSubAdminRateLimit(ip);
    const match = rows[0];
    res.json({
      session: {
        guildId: match.guildId,
        kingdomId: normalizeKingdomId(match.kingdomId),
        guildName: match.guildName,
        passcodeHash,
        label: `مشرف فرعي — ${match.guildName}`,
      },
    });
  } catch (error) {
    sendRouteError(res, error, 'تعذر تسجيل الدخول بالكود.');
  }
});

// ---------- Admin Security Config ----------
app.put('/api/admin/security/title', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await assertNotFrozen();
    const user = req.user!;
    const perms = req.adminPerms!;
    const cleaned = clampString(req.body?.managerTitle, MAX_NAME_LEN);
    if (cleaned.length < 2) {
      throw new HttpError(400, 'يجب أن يتكون اسم مسؤول البنك من حرفين على الأقل.');
    }
    const existing = await getOrDefaultAdminConfigDb(perms);
    await db
      .insert(adminConfigs)
      .values({
        configId: existing.configId,
        vaultLockEnabled: existing.vaultLockEnabled,
        vaultPasswordHash: existing.vaultPasswordHash,
        managerTitle: cleaned,
        updatedBy: user.uid,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: adminConfigs.configId,
        set: { managerTitle: cleaned, updatedBy: user.uid, updatedAt: new Date() },
      });

    res.json({
      uid: user.uid,
      email: (user.email || '').toLowerCase(),
      username: cleaned,
      role: perms.role,
      assignedKingdom: perms.assignedKingdom,
      canEditLandingAndKingdomImages: perms.canEditLandingAndKingdomImages,
      canManageAdminEmails: perms.canManageAdminEmails,
      canManageKingdomLaws: isOwnerMainAdminEmail(user.email),
      vaultLockEnabled: existing.vaultLockEnabled && Boolean(existing.vaultPasswordHash),
    });
  } catch (error) {
    sendRouteError(res, error, 'تعذر تحديث اسم مسؤول البنك.');
  }
});

app.put('/api/admin/security/vault-password', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await assertNotFrozen();
    const user = req.user!;
    const perms = req.adminPerms!;
    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const newPassword = typeof req.body?.newPassword === 'string' ? req.body.newPassword : '';
    const confirmPassword = typeof req.body?.confirmPassword === 'string' ? req.body.confirmPassword : '';

    if (newPassword.length < 6 || newPassword.length > 128) {
      throw new HttpError(400, 'يجب أن تتكون كلمة السر الإضافية من 6 أحرف على الأقل.');
    }
    if (newPassword !== confirmPassword) {
      throw new HttpError(400, 'كلمة السر الجديدة وتأكيدها غير متطابقين.');
    }

    const existing = await getOrDefaultAdminConfigDb(perms);
    if (existing.vaultLockEnabled && existing.vaultPasswordHash) {
      if (!currentPassword || !verifyVaultPassword(currentPassword, existing.vaultPasswordHash)) {
        throw new HttpError(401, 'كلمة السر الحالية غير صحيحة.');
      }
    }

    const nextHash = hashVaultPassword(newPassword);
    await db
      .insert(adminConfigs)
      .values({
        configId: existing.configId,
        vaultLockEnabled: true,
        vaultPasswordHash: nextHash,
        managerTitle: existing.managerTitle,
        updatedBy: user.uid,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: adminConfigs.configId,
        set: {
          vaultLockEnabled: true,
          vaultPasswordHash: nextHash,
          updatedBy: user.uid,
          updatedAt: new Date(),
        },
      });

    res.json({
      uid: user.uid,
      email: (user.email || '').toLowerCase(),
      username: existing.managerTitle,
      role: perms.role,
      assignedKingdom: perms.assignedKingdom,
      canEditLandingAndKingdomImages: perms.canEditLandingAndKingdomImages,
      canManageAdminEmails: perms.canManageAdminEmails,
      canManageKingdomLaws: isOwnerMainAdminEmail(user.email),
      vaultLockEnabled: true,
    });
  } catch (error) {
    sendRouteError(res, error, 'تعذر تحديث كلمة السر الإضافية.');
  }
});

app.post('/api/admin/security/vault-password/disable', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await assertNotFrozen();
    const user = req.user!;
    const perms = req.adminPerms!;
    const currentPassword = typeof req.body?.currentPassword === 'string' ? req.body.currentPassword : '';
    const existing = await getOrDefaultAdminConfigDb(perms);

    if (existing.vaultLockEnabled && existing.vaultPasswordHash) {
      if (!currentPassword || !verifyVaultPassword(currentPassword, existing.vaultPasswordHash)) {
        throw new HttpError(401, 'كلمة السر الحالية غير صحيحة.');
      }
    }

    await db
      .insert(adminConfigs)
      .values({
        configId: existing.configId,
        vaultLockEnabled: false,
        vaultPasswordHash: '',
        managerTitle: existing.managerTitle,
        updatedBy: user.uid,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: adminConfigs.configId,
        set: {
          vaultLockEnabled: false,
          vaultPasswordHash: '',
          updatedBy: user.uid,
          updatedAt: new Date(),
        },
      });

    res.json({
      uid: user.uid,
      email: (user.email || '').toLowerCase(),
      username: existing.managerTitle,
      role: perms.role,
      assignedKingdom: perms.assignedKingdom,
      canEditLandingAndKingdomImages: perms.canEditLandingAndKingdomImages,
      canManageAdminEmails: perms.canManageAdminEmails,
      canManageKingdomLaws: isOwnerMainAdminEmail(user.email),
      vaultLockEnabled: false,
    });
  } catch (error) {
    sendRouteError(res, error, 'تعذر إلغاء القفل الإضافي.');
  }
});

// ---------- Admin Site Settings ----------
app.put('/api/admin/freeze', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    const user = req.user!;
    if (req.adminPerms!.role !== 'global') {
      throw new HttpError(403, 'تفعيل أو إلغاء وضع التجميد مقتصر على المشرفين العامّين فقط.');
    }
    const frozen = Boolean(req.body?.frozen);
    const updatedByEmail = clampString((user.email || '').toLowerCase(), 160);
    const payload = { frozen, updatedByEmail };
    await db
      .insert(siteSettings)
      .values({
        key: 'freezeMode',
        valueJson: JSON.stringify(payload),
        updatedBy: user.uid,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: siteSettings.key,
        set: {
          valueJson: JSON.stringify(payload),
          updatedBy: user.uid,
          updatedAt: new Date(),
        },
      });
    res.json(payload);
  } catch (error) {
    sendRouteError(res, error, 'تعذر تحديث وضع التجميد.');
  }
});

app.put('/api/admin/branding/:slot', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await assertNotFrozen();
    const user = req.user!;
    if ((user.email || '').trim().toLowerCase() !== MAIN_HERO_ADMIN_EMAIL) {
      throw new HttpError(403, 'تغيير صور البنك الرئيسية والممالك حصري لحساب الإدارة الرئيسي فقط.');
    }
    const slot = String(req.params.slot || '').trim();
    if (!ALLOWED_SITE_SLOTS.has(slot)) {
      throw new HttpError(400, 'موضع الصورة غير صالح.');
    }

    const prevRows = await db
      .select()
      .from(siteSettings)
      .where(eq(siteSettings.key, slot))
      .limit(1);
    let prevUrl: string | null = null;
    if (prevRows[0]) {
      try {
        prevUrl = (JSON.parse(prevRows[0].valueJson) as { imageUrl?: string }).imageUrl ?? null;
      } catch {
        prevUrl = null;
      }
    }

    const savedUrl =
      req.body?.imageDataUrl === null ? '' : (await saveImageInput(req.body?.imageDataUrl)) || '';

    await db
      .insert(siteSettings)
      .values({
        key: slot,
        valueJson: JSON.stringify({ imageUrl: savedUrl }),
        updatedBy: user.uid,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: siteSettings.key,
        set: {
          valueJson: JSON.stringify({ imageUrl: savedUrl }),
          updatedBy: user.uid,
          updatedAt: new Date(),
        },
      });

    if (prevUrl && prevUrl !== savedUrl) {
      await deleteOwnedMedia(prevUrl);
    }

    const fallback =
      slot === 'landing'
        ? DEFAULT_LANDING_AVATAR_URL
        : slot === 'kingdom_elite'
          ? getDefaultKingdomDefinition('elite').defaultBannerUrl
          : slot === 'kingdom_yumir'
            ? getDefaultKingdomDefinition('yumir').defaultBannerUrl
            : getDefaultKingdomDefinition('south').defaultBannerUrl;

    res.json({ imageUrl: savedUrl || fallback });
  } catch (error) {
    sendRouteError(res, error, 'تعذر تحديث الصورة.');
  }
});

app.put('/api/admin/supervisors', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await assertNotFrozen();
    const user = req.user!;
    if ((user.email || '').trim().toLowerCase() !== MAIN_HERO_ADMIN_EMAIL) {
      throw new HttpError(403, 'تغيير مشرفي البنوك الثلاثة حصري لحساب الإدارة الرئيسي فقط.');
    }
    const payload = {
      elite: clampString(req.body?.elite, MAX_NAME_LEN),
      yumir: clampString(req.body?.yumir, MAX_NAME_LEN),
      south: clampString(req.body?.south, MAX_NAME_LEN),
    };
    await db
      .insert(siteSettings)
      .values({
        key: 'bankSupervisors',
        valueJson: JSON.stringify(payload),
        updatedBy: user.uid,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: siteSettings.key,
        set: {
          valueJson: JSON.stringify(payload),
          updatedBy: user.uid,
          updatedAt: new Date(),
        },
      });
    res.json(payload);
  } catch (error) {
    sendRouteError(res, error, 'تعذر تحديث أسماء المشرفين.');
  }
});

// Exclusive Kingdom Laws Management (bankadmin4real@gmail.com ONLY)
app.put('/api/admin/laws', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await assertNotFrozen();
    const user = req.user!;
    if (!user.email_verified || !isOwnerMainAdminEmail(user.email)) {
      throw new HttpError(403, 'إدارة قوانين المملكة صلاحية حصرية لحساب المالك الرئيسي فقط.');
    }

    const rawContent = req.body?.content;
    if (typeof rawContent !== 'string') {
      throw new HttpError(400, 'محتوى القوانين غير صالح.');
    }
    if (rawContent.length > MAX_LAWS_HTML_CHARS) {
      throw new HttpError(400, 'تجاوز نص القوانين الحد التقني المسموح به للطلب.');
    }

    const sanitizedContent = sanitizeLawsHtml(rawContent);
    const plainText = extractLawsPlainText(sanitizedContent);
    if (plainText.trim().length === 0) {
      throw new HttpError(
        400,
        'يرجى كتابة نص القوانين قبل الحفظ، أو استخدام زر «حذف القوانين» لإزالتها بالكامل.',
      );
    }

    const now = new Date();
    const nowIso = now.toISOString();
    const payload = { content: sanitizedContent, updatedAt: nowIso };

    await db
      .insert(siteSettings)
      .values({
        key: KINGDOM_LAWS_SETTINGS_KEY,
        valueJson: JSON.stringify(payload),
        updatedBy: user.uid,
        updatedAt: now,
      })
      .onConflictDoUpdate({
        target: siteSettings.key,
        set: {
          valueJson: JSON.stringify(payload),
          updatedBy: user.uid,
          updatedAt: now,
        },
      });

    res.json(payload);
  } catch (error) {
    sendRouteError(res, error, 'تعذر حفظ قوانين المملكة.');
  }
});

app.delete('/api/admin/laws', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await assertNotFrozen();
    const user = req.user!;
    if (!user.email_verified || !isOwnerMainAdminEmail(user.email)) {
      throw new HttpError(403, 'حذف قوانين المملكة صلاحية حصرية لحساب المالك الرئيسي فقط.');
    }

    await db.delete(siteSettings).where(eq(siteSettings.key, KINGDOM_LAWS_SETTINGS_KEY));
    res.json({ content: '', updatedAt: null });
  } catch (error) {
    sendRouteError(res, error, 'تعذر حذف قوانين المملكة.');
  }
});

app.put('/api/admin/kingdoms/:kingdomId', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await assertNotFrozen();
    if (req.adminPerms!.role !== 'global') {
      throw new HttpError(403, 'تعديل اسم ووصف الممالك حصري للمشرفين العامّين فقط.');
    }
    const kingdomId = String(req.params.kingdomId || '').trim();
    if (!isValidKingdomId(kingdomId)) {
      throw new HttpError(400, 'معرّف المملكة غير صالح.');
    }
    const nameAr = clampString(req.body?.nameAr, MAX_NAME_LEN);
    const nameEn = clampString(req.body?.nameEn, MAX_NAME_LEN);
    const taglineAr = clampString(req.body?.taglineAr, 300);
    const taglineEn = clampString(req.body?.taglineEn, 300);
    if (nameAr.length < 2 || nameEn.length < 2) {
      throw new HttpError(400, 'يجب أن يتكون اسم المملكة بالعربية والإنجليزية من حرفين على الأقل.');
    }

    await db
      .insert(kingdomSettings)
      .values({
        kingdomId,
        nameAr,
        nameEn,
        taglineAr,
        taglineEn,
        updatedBy: req.user!.uid,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: kingdomSettings.kingdomId,
        set: {
          nameAr,
          nameEn,
          taglineAr,
          taglineEn,
          updatedBy: req.user!.uid,
          updatedAt: new Date(),
        },
      });

    res.json(await getKingdomSettingsMapDb());
  } catch (error) {
    sendRouteError(res, error, 'تعذر تحديث إعدادات المملكة.');
  }
});

app.delete('/api/admin/kingdoms/:kingdomId', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await assertNotFrozen();
    if (req.adminPerms!.role !== 'global') {
      throw new HttpError(403, 'استعادة إعدادات المملكة الافتراضية حصري للمشرفين العامّين فقط.');
    }
    const kingdomId = String(req.params.kingdomId || '').trim();
    if (!isValidKingdomId(kingdomId)) {
      throw new HttpError(400, 'معرّف المملكة غير صالح.');
    }
    await db.delete(kingdomSettings).where(eq(kingdomSettings.kingdomId, kingdomId));
    res.json(await getKingdomSettingsMapDb());
  } catch (error) {
    sendRouteError(res, error, 'تعذر استعادة إعدادات المملكة الافتراضية.');
  }
});

// ---------- Exclusive Owner Admin Emails Governance (bankadmin4real@gmail.com ONLY) ----------
function assertMainOwnerAdmin(req: AuthRequest): void {
  const email = req.user?.email;
  if (!req.user?.email_verified || !isOwnerMainAdminEmail(email)) {
    throw new HttpError(403, 'إدارة إيميلات المسؤولين صلاحية حصرية لحساب المالك الرئيسي فقط.');
  }
}

app.get('/api/admin/managed-admins', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    assertMainOwnerAdmin(req);
    const managedAdmins = await getManagedAdminsFromDb(true);
    res.json({
      legacyAdmins: listProtectedLegacyAdmins(),
      managedAdmins,
    });
  } catch (error) {
    sendRouteError(res, error, 'تعذر تحميل قائمة إيميلات المسؤولين.');
  }
});

app.post('/api/admin/managed-admins', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    assertMainOwnerAdmin(req);
    await assertNotFrozen();

    const email = normalizeAdminEmail(req.body?.email);
    if (!isValidAdminEmailFormat(email)) {
      throw new HttpError(400, 'يرجى إدخال بريد إلكتروني صحيح.');
    }
    if (isProtectedLegacyAdminEmail(email)) {
      throw new HttpError(409, 'هذا البريد الإلكتروني من الحسابات الأساسية المحمية وهو مضاف ومفعّل بالفعل.');
    }

    const role: 'global' | 'kingdom' | null =
      req.body?.role === 'global' ? 'global' : req.body?.role === 'kingdom' ? 'kingdom' : null;
    if (!role) {
      throw new HttpError(400, 'يرجى تحديد المنصب الصحيح (مسؤول بنك الإمبراطورية الكبير أو مسؤول مملكة).');
    }

    let assignedKingdom: KingdomId | null = null;
    if (role === 'kingdom') {
      const rawKingdom = String(req.body?.assignedKingdom || '').trim();
      if (!isValidKingdomId(rawKingdom)) {
        throw new HttpError(400, 'يرجى اختيار المملكة المخصّصة لهذا المسؤول.');
      }
      assignedKingdom = rawKingdom;
    }

    const note = clampString(req.body?.note, 120);
    const current = await getManagedAdminsFromDb(true);
    if (current.some((entry) => entry.email === email)) {
      throw new HttpError(409, 'هذا البريد الإلكتروني مضاف بالفعل في قائمة المسؤولين.');
    }

    const nowIso = new Date().toISOString();
    const nextList = [
      ...current,
      {
        email,
        role,
        assignedKingdom,
        note,
        active: true,
        isProtectedLegacy: false,
        canEditLandingAndKingdomImages: false,
        canManageAdminEmails: false,
        updatedAt: nowIso,
      },
    ];

    const saved = await saveManagedAdminsToDb(nextList, req.user!.uid);
    res.status(201).json({
      legacyAdmins: listProtectedLegacyAdmins(),
      managedAdmins: saved,
    });
  } catch (error) {
    sendRouteError(res, error, 'تعذر إضافة البريد الإلكتروني للمسؤول.');
  }
});

app.put('/api/admin/managed-admins', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    assertMainOwnerAdmin(req);
    await assertNotFrozen();

    const targetEmail = normalizeAdminEmail(req.body?.targetEmail);
    if (!isValidAdminEmailFormat(targetEmail)) {
      throw new HttpError(400, 'البريد الإلكتروني المستهدف غير صالح.');
    }
    if (isProtectedLegacyAdminEmail(targetEmail)) {
      throw new HttpError(403, 'لا يمكن تعديل أو حذف الحسابات الأساسية المحمية.');
    }

    const nextEmail =
      req.body?.email !== undefined ? normalizeAdminEmail(req.body.email) : targetEmail;
    if (!isValidAdminEmailFormat(nextEmail)) {
      throw new HttpError(400, 'يرجى إدخال بريد إلكتروني صحيح.');
    }
    if (isProtectedLegacyAdminEmail(nextEmail)) {
      throw new HttpError(409, 'هذا البريد الإلكتروني محفوظ مسبقاً ضمن الحسابات الأساسية المحمية.');
    }

    const role: 'global' | 'kingdom' | null =
      req.body?.role === 'global' ? 'global' : req.body?.role === 'kingdom' ? 'kingdom' : null;
    if (!role) {
      throw new HttpError(400, 'يرجى تحديد المنصب الصحيح.');
    }

    let assignedKingdom: KingdomId | null = null;
    if (role === 'kingdom') {
      const rawKingdom = String(req.body?.assignedKingdom || '').trim();
      if (!isValidKingdomId(rawKingdom)) {
        throw new HttpError(400, 'يرجى اختيار المملكة المخصّصة لهذا المسؤول.');
      }
      assignedKingdom = rawKingdom;
    }

    const current = await getManagedAdminsFromDb(true);
    const index = current.findIndex((entry) => entry.email === targetEmail);
    if (index === -1) {
      throw new HttpError(404, 'البريد الإلكتروني المطلوب غير موجود في القائمة المدارة.');
    }

    if (
      nextEmail !== targetEmail &&
      current.some((entry, idx) => idx !== index && entry.email === nextEmail)
    ) {
      throw new HttpError(409, 'البريد الإلكتروني الجديد مستخدم بالفعل لمسؤول آخر.');
    }

    const existing = current[index];
    const nextList = [...current];
    nextList[index] = {
      email: nextEmail,
      role,
      assignedKingdom,
      note: req.body?.note !== undefined ? clampString(req.body.note, 120) : existing.note,
      active: req.body?.active !== undefined ? Boolean(req.body.active) : existing.active,
      isProtectedLegacy: false,
      canEditLandingAndKingdomImages: false,
      canManageAdminEmails: false,
      updatedAt: new Date().toISOString(),
    };

    const saved = await saveManagedAdminsToDb(nextList, req.user!.uid);
    res.json({
      legacyAdmins: listProtectedLegacyAdmins(),
      managedAdmins: saved,
    });
  } catch (error) {
    sendRouteError(res, error, 'تعذر تحديث بيانات البريد الإلكتروني.');
  }
});

app.delete('/api/admin/managed-admins', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    assertMainOwnerAdmin(req);
    await assertNotFrozen();

    const rawEmail = typeof req.query.email === 'string' ? req.query.email : '';
    const email = normalizeAdminEmail(rawEmail);
    if (!isValidAdminEmailFormat(email)) {
      throw new HttpError(400, 'البريد الإلكتروني غير صالح.');
    }
    if (isProtectedLegacyAdminEmail(email)) {
      throw new HttpError(403, 'لا يمكن حذف أي من الحسابات الأساسية المحمية.');
    }

    const current = await getManagedAdminsFromDb(true);
    const filtered = current.filter((entry) => entry.email !== email);
    if (filtered.length === current.length) {
      throw new HttpError(404, 'البريد الإلكتروني المطلوب غير موجود.');
    }

    const saved = await saveManagedAdminsToDb(filtered, req.user!.uid);
    res.json({
      legacyAdmins: listProtectedLegacyAdmins(),
      managedAdmins: saved,
    });
  } catch (error) {
    sendRouteError(res, error, 'تعذر حذف البريد الإلكتروني.');
  }
});

// ---------- Admin Sub-Admin Codes ----------
app.post('/api/admin/sub-admin-codes/ensure', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await assertNotFrozen();
    const rawKingdom = String(req.body?.kingdomId || '').trim();
    if (!isValidKingdomId(rawKingdom)) {
      throw new HttpError(400, 'معرّف المملكة غير صالح.');
    }
    if (!canManageKingdom(req.adminPerms!, rawKingdom)) {
      throw new HttpError(403, 'ليست لديك صلاحية إدارة أكواد هذه المملكة.');
    }

    const kingdomGuilds = sortGuilds(
      await db.select().from(guilds).where(eq(guilds.kingdomId, rawKingdom)),
    );
    const existingCodes = await db
      .select()
      .from(guildSubAdminCodes)
      .where(eq(guildSubAdminCodes.kingdomId, rawKingdom));
    const codeByGuild = new Map(existingCodes.map((c) => [c.guildId, c]));

    const result = [];
    for (const g of kingdomGuilds) {
      const existing = codeByGuild.get(g.id);
      if (existing) {
        if (existing.guildName !== g.name) {
          await db
            .update(guildSubAdminCodes)
            .set({ guildName: g.name, updatedAt: new Date() })
            .where(eq(guildSubAdminCodes.guildId, g.id));
        }
        result.push({
          guildId: existing.guildId,
          kingdomId: rawKingdom,
          guildName: g.name,
          code: existing.code,
          passcodeHash: existing.passcodeHash,
          active: existing.active,
        });
      } else {
        const { code, passcodeHash } = await generateUniqueFourDigitCode(g.id);
        await db.insert(guildSubAdminCodes).values({
          guildId: g.id,
          kingdomId: rawKingdom,
          guildName: g.name,
          code,
          passcodeHash,
          active: true,
          updatedBy: req.user!.uid,
          updatedAt: new Date(),
        });
        result.push({
          guildId: g.id,
          kingdomId: rawKingdom,
          guildName: g.name,
          code,
          passcodeHash,
          active: true,
        });
      }
    }

    res.json({ codes: result });
  } catch (error) {
    sendRouteError(res, error, 'تعذر تحميل أكواد المشرفين الفرعيين.');
  }
});

app.put('/api/admin/sub-admin-codes/:guildId', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await assertNotFrozen();
    const guildId = String(req.params.guildId || '').trim();
    if (!ID_REGEX.test(guildId)) {
      throw new HttpError(400, 'معرّف النقابة غير صالح.');
    }
    const guildRows = await db.select().from(guilds).where(eq(guilds.id, guildId)).limit(1);
    if (!guildRows[0]) {
      throw new HttpError(404, 'النقابة المطلوبة غير موجودة.');
    }
    const kingdomId = normalizeKingdomId(guildRows[0].kingdomId);
    if (!canManageKingdom(req.adminPerms!, kingdomId)) {
      throw new HttpError(403, 'ليست لديك صلاحية إدارة كود هذه النقابة.');
    }

    const customCodeRaw = typeof req.body?.customCode === 'string' ? req.body.customCode.trim() : '';
    const active = req.body?.active !== undefined ? Boolean(req.body.active) : true;

    let code: string;
    let passcodeHash: string;
    if (customCodeRaw) {
      if (!/^\d{4}$/.test(customCodeRaw)) {
        throw new HttpError(400, 'يجب أن يتكون الكود من 4 أرقام فقط.');
      }
      passcodeHash = sha256Hex(customCodeRaw);
      const conflict = await db
        .select({ guildId: guildSubAdminCodes.guildId })
        .from(guildSubAdminCodes)
        .where(
          and(
            eq(guildSubAdminCodes.passcodeHash, passcodeHash),
            ne(guildSubAdminCodes.guildId, guildId),
          ),
        )
        .limit(1);
      if (conflict[0]) {
        throw new HttpError(409, 'هذا الكود مستخدم بالفعل لنقابة أخرى. اختر كوداً مختلفاً.');
      }
      code = customCodeRaw;
    } else {
      ({ code, passcodeHash } = await generateUniqueFourDigitCode(guildId));
    }

    await db
      .insert(guildSubAdminCodes)
      .values({
        guildId,
        kingdomId,
        guildName: guildRows[0].name,
        code,
        passcodeHash,
        active,
        updatedBy: req.user!.uid,
        updatedAt: new Date(),
      })
      .onConflictDoUpdate({
        target: guildSubAdminCodes.guildId,
        set: {
          kingdomId,
          guildName: guildRows[0].name,
          code,
          passcodeHash,
          active,
          updatedBy: req.user!.uid,
          updatedAt: new Date(),
        },
      });

    res.json({
      codeItem: {
        guildId,
        kingdomId,
        guildName: guildRows[0].name,
        code,
        passcodeHash,
        active,
      },
    });
  } catch (error) {
    sendRouteError(res, error, 'تعذر حفظ كود المشرف الفرعي.');
  }
});

app.patch('/api/admin/sub-admin-codes/:guildId/active', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await assertNotFrozen();
    const guildId = String(req.params.guildId || '').trim();
    if (!ID_REGEX.test(guildId)) {
      throw new HttpError(400, 'معرّف النقابة غير صالح.');
    }
    const existing = await db
      .select()
      .from(guildSubAdminCodes)
      .where(eq(guildSubAdminCodes.guildId, guildId))
      .limit(1);
    if (!existing[0]) {
      throw new HttpError(404, 'لم يتم العثور على كود لهذه النقابة.');
    }
    if (!canManageKingdom(req.adminPerms!, normalizeKingdomId(existing[0].kingdomId))) {
      throw new HttpError(403, 'ليست لديك صلاحية تعديل هذا الكود.');
    }
    await db
      .update(guildSubAdminCodes)
      .set({ active: Boolean(req.body?.active), updatedBy: req.user!.uid, updatedAt: new Date() })
      .where(eq(guildSubAdminCodes.guildId, guildId));
    res.json({ ok: true });
  } catch (error) {
    sendRouteError(res, error, 'تعذر تغيير حالة الكود.');
  }
});

// ---------- Admin Guild CRUD ----------
app.post('/api/admin/guilds', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await assertNotFrozen();
    const kingdomId = normalizeKingdomId(req.body?.kingdomId);
    if (!canManageKingdom(req.adminPerms!, kingdomId)) {
      throw new HttpError(403, 'ليست لديك صلاحية إنشاء نقابة في هذه المملكة.');
    }
    const name = clampString(req.body?.name, MAX_NAME_LEN);
    const description = clampString(req.body?.description, MAX_DESC_LEN);
    if (name.length < 2) {
      throw new HttpError(400, 'اسم النقابة مطلوب (حرفين على الأقل).');
    }

    const existing = await db
      .select({ id: guilds.id, name: guilds.name })
      .from(guilds)
      .where(eq(guilds.kingdomId, kingdomId));
    if (existing.some((g) => g.name.trim().toLowerCase() === name.toLowerCase())) {
      throw new HttpError(409, 'توجد نقابة أخرى بهذا الاسم في نفس المملكة.');
    }

    const customCodeRaw =
      typeof req.body?.subAdminCode === 'string' ? req.body.subAdminCode.trim() : '';
    let code: string;
    let passcodeHash: string;
    if (customCodeRaw) {
      if (!/^\d{4}$/.test(customCodeRaw)) {
        throw new HttpError(400, 'يجب أن يتكون كود المشرف الفرعي من 4 أرقام فقط.');
      }
      passcodeHash = sha256Hex(customCodeRaw);
      const conflict = await db
        .select({ guildId: guildSubAdminCodes.guildId })
        .from(guildSubAdminCodes)
        .where(eq(guildSubAdminCodes.passcodeHash, passcodeHash))
        .limit(1);
      if (conflict[0]) {
        throw new HttpError(409, 'هذا الكود مستخدم بالفعل لنقابة أخرى.');
      }
      code = customCodeRaw;
    } else {
      ({ code, passcodeHash } = await generateUniqueFourDigitCode());
    }

    const imageUrl = await saveImageInput(req.body?.imageDataUrl);
    const id = crypto.randomBytes(12).toString('base64url');
    const now = new Date();

    await db.transaction(async (tx) => {
      await tx.insert(guilds).values({
        id,
        kingdomId,
        name,
        description,
        imageUrl,
        memberCount: 0,
        createdBy: req.user!.uid,
        createdAt: now,
        updatedAt: now,
      });
      await tx.insert(guildSubAdminCodes).values({
        guildId: id,
        kingdomId,
        guildName: name,
        code,
        passcodeHash,
        active: true,
        updatedBy: req.user!.uid,
        updatedAt: now,
      });
    });

    res.status(201).json({
      guild: { id, kingdomId, name, description, imageUrl, memberCount: 0 },
      codeItem: { guildId: id, kingdomId, guildName: name, code, passcodeHash, active: true },
    });
  } catch (error) {
    sendRouteError(res, error, 'تعذر إنشاء النقابة.');
  }
});

app.put('/api/admin/guilds/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await assertNotFrozen();
    const guildId = String(req.params.id || '').trim();
    if (!ID_REGEX.test(guildId)) {
      throw new HttpError(400, 'معرّف النقابة غير صالح.');
    }
    const rows = await db.select().from(guilds).where(eq(guilds.id, guildId)).limit(1);
    if (!rows[0]) {
      throw new HttpError(404, 'النقابة المطلوبة غير موجودة.');
    }
    const current = rows[0];
    const kingdomId = normalizeKingdomId(current.kingdomId);
    if (!canManageKingdom(req.adminPerms!, kingdomId)) {
      throw new HttpError(403, 'ليست لديك صلاحية تعديل هذه النقابة.');
    }

    const name = clampString(req.body?.name ?? current.name, MAX_NAME_LEN);
    const description = clampString(req.body?.description ?? current.description, MAX_DESC_LEN);
    if (name.length < 2) {
      throw new HttpError(400, 'اسم النقابة مطلوب (حرفين على الأقل).');
    }

    const siblings = await db
      .select({ id: guilds.id, name: guilds.name })
      .from(guilds)
      .where(and(eq(guilds.kingdomId, kingdomId), ne(guilds.id, guildId)));
    if (siblings.some((g) => g.name.trim().toLowerCase() === name.toLowerCase())) {
      throw new HttpError(409, 'توجد نقابة أخرى بهذا الاسم في نفس المملكة.');
    }

    let nextImageUrl = current.imageUrl;
    if (typeof req.body?.imageDataUrl === 'string' && req.body.imageDataUrl.trim()) {
      nextImageUrl = await saveImageInput(req.body.imageDataUrl);
    } else if (req.body?.removeImage === true) {
      nextImageUrl = null;
    }

    await db.transaction(async (tx) => {
      await tx
        .update(guilds)
        .set({ name, description, imageUrl: nextImageUrl, updatedAt: new Date() })
        .where(eq(guilds.id, guildId));
      await tx
        .update(guildSubAdminCodes)
        .set({ guildName: name, updatedAt: new Date() })
        .where(eq(guildSubAdminCodes.guildId, guildId));
    });

    if (current.imageUrl && current.imageUrl !== nextImageUrl) {
      await deleteOwnedMedia(current.imageUrl);
    }

    res.json({
      guild: {
        id: guildId,
        kingdomId,
        name,
        description,
        imageUrl: nextImageUrl ?? null,
        memberCount: current.memberCount,
      },
    });
  } catch (error) {
    sendRouteError(res, error, 'تعذر تحديث بيانات النقابة.');
  }
});

app.delete('/api/admin/guilds/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await assertNotFrozen();
    const guildId = String(req.params.id || '').trim();
    if (!ID_REGEX.test(guildId)) {
      throw new HttpError(400, 'معرّف النقابة غير صالح.');
    }
    const rows = await db.select().from(guilds).where(eq(guilds.id, guildId)).limit(1);
    if (!rows[0]) {
      throw new HttpError(404, 'النقابة المطلوبة غير موجودة.');
    }
    if (!canManageKingdom(req.adminPerms!, normalizeKingdomId(rows[0].kingdomId))) {
      throw new HttpError(403, 'ليست لديك صلاحية حذف هذه النقابة.');
    }

    const memberImgs = await db
      .select({ imageUrl: guildMembers.imageUrl })
      .from(guildMembers)
      .where(eq(guildMembers.guildId, guildId));

    await db.delete(guilds).where(eq(guilds.id, guildId));

    await deleteOwnedMedia(rows[0].imageUrl);
    for (const m of memberImgs) {
      await deleteOwnedMedia(m.imageUrl);
    }

    res.json({ ok: true });
  } catch (error) {
    sendRouteError(res, error, 'تعذر حذف النقابة.');
  }
});

// ---------- Admin Royal Members CRUD ----------
app.post('/api/admin/royal-members', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await assertNotFrozen();
    const rankOrder = Number(req.body?.rankOrder);
    const rankDef = getKingdomRank(rankOrder);
    if (!rankDef) {
      throw new HttpError(400, 'الرتبة الملكية المحددة غير صالحة.');
    }
    const kingdomId: KingdomId | null =
      rankOrder <= 3 ? null : normalizeKingdomId(req.body?.kingdomId);
    if (!canManageRoyalRank(req.adminPerms!, rankOrder, kingdomId)) {
      throw new HttpError(403, 'ليست لديك صلاحية إدارة هذه الرتبة الملكية.');
    }
    const displayName = clampString(req.body?.displayName, MAX_NAME_LEN);
    const notes = clampString(req.body?.notes, MAX_NOTES_LEN);
    if (displayName.length < 2) {
      throw new HttpError(400, 'يرجى كتابة اسم العضو (حرفين على الأقل).');
    }

    const imageUrl = await saveImageInput(req.body?.imageDataUrl);
    const id = crypto.randomBytes(12).toString('base64url');
    const rankTitle = getKingdomRankStoredTitle(rankOrder, kingdomId);

    await db.insert(royalMembers).values({
      id,
      kingdomId,
      rankOrder,
      rankTitle,
      displayName,
      notes,
      isInfinite: true,
      imageUrl,
      createdBy: req.user!.uid,
      createdAt: new Date(),
      updatedAt: new Date(),
    });

    res.status(201).json({
      royalMember: {
        id,
        kingdomId,
        rankOrder,
        rankTitle,
        displayName,
        notes,
        isInfinite: true,
        isRegistered: true,
        imageUrl: imageUrl ?? null,
      },
    });
  } catch (error) {
    sendRouteError(res, error, 'تعذر إضافة العضو الملكي.');
  }
});

app.put('/api/admin/royal-members/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await assertNotFrozen();
    const id = String(req.params.id || '').trim();
    if (!ID_REGEX.test(id)) {
      throw new HttpError(400, 'معرّف العضو الملكي غير صالح.');
    }
    const rows = await db.select().from(royalMembers).where(eq(royalMembers.id, id)).limit(1);
    if (!rows[0]) {
      throw new HttpError(404, 'العضو الملكي غير موجود.');
    }
    const current = rows[0];
    const normK: KingdomId | null =
      current.rankOrder <= 3 ? null : normalizeKingdomId(current.kingdomId);
    if (!canManageRoyalRank(req.adminPerms!, current.rankOrder, normK)) {
      throw new HttpError(403, 'ليست لديك صلاحية تعديل هذا العضو الملكي.');
    }
    const displayName = clampString(req.body?.displayName ?? current.displayName, MAX_NAME_LEN);
    const notes = clampString(req.body?.notes ?? current.notes, MAX_NOTES_LEN);
    if (displayName.length < 2) {
      throw new HttpError(400, 'يرجى كتابة اسم العضو (حرفين على الأقل).');
    }

    let nextImageUrl = current.imageUrl;
    if (typeof req.body?.imageDataUrl === 'string' && req.body.imageDataUrl.trim()) {
      nextImageUrl = await saveImageInput(req.body.imageDataUrl);
    } else if (req.body?.removeImage === true) {
      nextImageUrl = null;
    }

    await db
      .update(royalMembers)
      .set({ displayName, notes, imageUrl: nextImageUrl, updatedAt: new Date() })
      .where(eq(royalMembers.id, id));

    if (current.imageUrl && current.imageUrl !== nextImageUrl) {
      await deleteOwnedMedia(current.imageUrl);
    }

    res.json({
      royalMember: {
        id,
        kingdomId: normK,
        rankOrder: current.rankOrder,
        rankTitle: normalizeRoyalTitle(current.rankOrder, current.rankTitle, normK),
        displayName,
        notes,
        isInfinite: true,
        isRegistered: true,
        imageUrl: nextImageUrl ?? null,
      },
    });
  } catch (error) {
    sendRouteError(res, error, 'تعذر تحديث بيانات العضو الملكي.');
  }
});

app.delete('/api/admin/royal-members/:id', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    await assertNotFrozen();
    const id = String(req.params.id || '').trim();
    if (!ID_REGEX.test(id)) {
      throw new HttpError(400, 'معرّف العضو الملكي غير صالح.');
    }
    const rows = await db.select().from(royalMembers).where(eq(royalMembers.id, id)).limit(1);
    if (!rows[0]) {
      throw new HttpError(404, 'العضو الملكي غير موجود.');
    }
    const normK: KingdomId | null =
      rows[0].rankOrder <= 3 ? null : normalizeKingdomId(rows[0].kingdomId);
    if (!canManageRoyalRank(req.adminPerms!, rows[0].rankOrder, normK)) {
      throw new HttpError(403, 'ليست لديك صلاحية حذف هذا العضو الملكي.');
    }
    await db.delete(royalMembers).where(eq(royalMembers.id, id));
    await deleteOwnedMedia(rows[0].imageUrl);
    res.json({ ok: true });
  } catch (error) {
    sendRouteError(res, error, 'تعذر حذف العضو الملكي.');
  }
});

// ---------- Admin & Sub-Admin Guild Members & Balances ----------
app.post('/api/guilds/:guildId/members', async (req: Request, res: Response) => {
  try {
    const guildId = String(req.params.guildId || '').trim();
    if (!ID_REGEX.test(guildId)) {
      throw new HttpError(400, 'معرّف النقابة غير صالح.');
    }
    const actor = await resolveGuildWriteActor(req, guildId);

    const name = clampString(req.body?.name, MAX_NAME_LEN);
    const rankKey = clampString(req.body?.rankKey, 40);
    const notes = clampString(req.body?.notes, MAX_NOTES_LEN);
    if (name.length < 2) {
      throw new HttpError(400, 'اسم العضو مطلوب (حرفين على الأقل).');
    }
    const rankDef = getGuildRank(rankKey);
    if (!rankDef) {
      throw new HttpError(400, 'الرتبة المحددة غير صالحة.');
    }

    const numericBalance = rankDef.isInfinite
      ? 0
      : Math.max(-MAX_BALANCE, Math.min(MAX_BALANCE, Math.trunc(Number(req.body?.balance ?? 0))));
    if (!Number.isFinite(numericBalance)) {
      throw new HttpError(400, 'الرصيد المدخل غير صالح.');
    }

    const imageUrl = await saveImageInput(req.body?.imageDataUrl);
    const id = crypto.randomBytes(12).toString('base64url');
    const now = new Date();

    await db.transaction(async (tx) => {
      await tx.insert(guildMembers).values({
        id,
        guildId,
        name,
        rankKey: rankDef.key,
        rankTitle: rankDef.title,
        rankOrder: rankDef.order,
        balance: numericBalance,
        isInfinite: rankDef.isInfinite,
        notes,
        imageUrl,
        createdBy: actor.actorUid,
        createdAt: now,
        updatedAt: now,
      });
      const countRes = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(guildMembers)
        .where(eq(guildMembers.guildId, guildId));
      await tx
        .update(guilds)
        .set({ memberCount: countRes[0]?.count ?? 0, updatedAt: now })
        .where(eq(guilds.id, guildId));
    });

    res.status(201).json({
      member: {
        id,
        guildId,
        name,
        rankKey: rankDef.key,
        rankTitle: rankDef.title,
        rankOrder: rankDef.order,
        balance: rankDef.isInfinite ? null : numericBalance,
        isInfinite: rankDef.isInfinite,
        notes,
        imageUrl: imageUrl ?? null,
      },
    });
  } catch (error) {
    sendRouteError(res, error, 'تعذر إضافة العضو.');
  }
});

app.put('/api/guilds/:guildId/members/:memberId', async (req: Request, res: Response) => {
  try {
    const guildId = String(req.params.guildId || '').trim();
    const memberId = String(req.params.memberId || '').trim();
    if (!ID_REGEX.test(guildId) || !ID_REGEX.test(memberId)) {
      throw new HttpError(400, 'معرّفات الطلب غير صالحة.');
    }
    await resolveGuildWriteActor(req, guildId);

    const rows = await db
      .select()
      .from(guildMembers)
      .where(and(eq(guildMembers.id, memberId), eq(guildMembers.guildId, guildId)))
      .limit(1);
    if (!rows[0]) {
      throw new HttpError(404, 'العضو غير موجود في هذه النقابة.');
    }
    const current = rows[0];

    const name = clampString(req.body?.name ?? current.name, MAX_NAME_LEN);
    const rankKey = clampString(req.body?.rankKey ?? current.rankKey, 40);
    const notes = clampString(req.body?.notes ?? current.notes, MAX_NOTES_LEN);
    if (name.length < 2) {
      throw new HttpError(400, 'اسم العضو مطلوب (حرفين على الأقل).');
    }
    const rankDef = getGuildRank(rankKey);
    if (!rankDef) {
      throw new HttpError(400, 'الرتبة المحددة غير صالحة.');
    }

    let nextBalance = 0;
    if (!rankDef.isInfinite) {
      if (req.body?.balance !== undefined && req.body?.balance !== null && req.body?.balance !== '') {
        const parsed = Math.trunc(Number(req.body.balance));
        if (!Number.isFinite(parsed)) {
          throw new HttpError(400, 'الرصيد المدخل غير صالح.');
        }
        nextBalance = Math.max(-MAX_BALANCE, Math.min(MAX_BALANCE, parsed));
      } else {
        nextBalance = current.isInfinite ? 0 : Number(current.balance);
      }
    }

    let nextImageUrl = current.imageUrl;
    if (typeof req.body?.imageDataUrl === 'string' && req.body.imageDataUrl.trim()) {
      nextImageUrl = await saveImageInput(req.body.imageDataUrl);
    } else if (req.body?.removeImage === true) {
      nextImageUrl = null;
    }

    await db
      .update(guildMembers)
      .set({
        name,
        rankKey: rankDef.key,
        rankTitle: rankDef.title,
        rankOrder: rankDef.order,
        balance: nextBalance,
        isInfinite: rankDef.isInfinite,
        notes,
        imageUrl: nextImageUrl,
        updatedAt: new Date(),
      })
      .where(and(eq(guildMembers.id, memberId), eq(guildMembers.guildId, guildId)));

    if (current.imageUrl && current.imageUrl !== nextImageUrl) {
      await deleteOwnedMedia(current.imageUrl);
    }

    res.json({
      member: {
        id: memberId,
        guildId,
        name,
        rankKey: rankDef.key,
        rankTitle: rankDef.title,
        rankOrder: rankDef.order,
        balance: rankDef.isInfinite ? null : nextBalance,
        isInfinite: rankDef.isInfinite,
        notes,
        imageUrl: nextImageUrl ?? null,
      },
    });
  } catch (error) {
    sendRouteError(res, error, 'تعذر تحديث بيانات العضو.');
  }
});

app.post('/api/guilds/:guildId/members/:memberId/balance', async (req: Request, res: Response) => {
  try {
    const guildId = String(req.params.guildId || '').trim();
    const memberId = String(req.params.memberId || '').trim();
    if (!ID_REGEX.test(guildId) || !ID_REGEX.test(memberId)) {
      throw new HttpError(400, 'معرّفات الطلب غير صالحة.');
    }
    await resolveGuildWriteActor(req, guildId);

    const action = req.body?.action;
    if (action !== 'deposit' && action !== 'withdraw' && action !== 'set') {
      throw new HttpError(400, 'نوع العملية غير صالح.');
    }
    const amount = Math.trunc(Number(req.body?.amount));
    if (!Number.isFinite(amount) || amount < -MAX_BALANCE || amount > MAX_BALANCE) {
      throw new HttpError(400, 'يرجى إدخال مبلغ رقمي صحيح.');
    }
    if ((action === 'deposit' || action === 'withdraw') && amount <= 0) {
      throw new HttpError(400, 'يجب أن يكون المبلغ أكبر من الصفر.');
    }

    const updated = await db.transaction(async (tx) => {
      const rows = await tx
        .select()
        .from(guildMembers)
        .where(and(eq(guildMembers.id, memberId), eq(guildMembers.guildId, guildId)))
        .limit(1);
      if (!rows[0]) {
        throw new HttpError(404, 'العضو غير موجود في هذه النقابة.');
      }
      const current = rows[0];
      if (current.isInfinite) {
        throw new HttpError(400, 'رصيد الأدميرال غير محدود ولا يمكن تعديله رقمياً.');
      }
      const prevBal = Number(current.balance);
      const nextBal =
        action === 'deposit'
          ? Math.min(MAX_BALANCE, prevBal + amount)
          : action === 'withdraw'
            ? Math.max(-MAX_BALANCE, prevBal - amount)
            : amount;

      await tx
        .update(guildMembers)
        .set({ balance: nextBal, updatedAt: new Date() })
        .where(and(eq(guildMembers.id, memberId), eq(guildMembers.guildId, guildId)));

      return {
        id: current.id,
        guildId: current.guildId,
        name: current.name,
        rankKey: current.rankKey,
        rankTitle: current.rankTitle,
        rankOrder: current.rankOrder,
        balance: nextBal,
        isInfinite: false,
        notes: current.notes,
        imageUrl: current.imageUrl ?? null,
      };
    });

    res.json({ member: updated });
  } catch (error) {
    sendRouteError(res, error, 'تعذر تعديل الرصيد.');
  }
});

app.delete('/api/guilds/:guildId/members/:memberId', async (req: Request, res: Response) => {
  try {
    const guildId = String(req.params.guildId || '').trim();
    const memberId = String(req.params.memberId || '').trim();
    if (!ID_REGEX.test(guildId) || !ID_REGEX.test(memberId)) {
      throw new HttpError(400, 'معرّفات الطلب غير صالحة.');
    }
    await resolveGuildWriteActor(req, guildId);

    const removedUrl = await db.transaction(async (tx) => {
      const rows = await tx
        .select({ imageUrl: guildMembers.imageUrl })
        .from(guildMembers)
        .where(and(eq(guildMembers.id, memberId), eq(guildMembers.guildId, guildId)))
        .limit(1);
      if (!rows[0]) {
        throw new HttpError(404, 'العضو غير موجود في هذه النقابة.');
      }
      await tx
        .delete(guildMembers)
        .where(and(eq(guildMembers.id, memberId), eq(guildMembers.guildId, guildId)));
      const countRes = await tx
        .select({ count: sql<number>`count(*)::int` })
        .from(guildMembers)
        .where(eq(guildMembers.guildId, guildId));
      await tx
        .update(guilds)
        .set({ memberCount: countRes[0]?.count ?? 0, updatedAt: new Date() })
        .where(eq(guilds.id, guildId));
      return rows[0].imageUrl;
    });

    await deleteOwnedMedia(removedUrl);
    res.json({ ok: true });
  } catch (error) {
    sendRouteError(res, error, 'تعذر حذف العضو.');
  }
});

// ---------- Admin Full JSON Backup Restore (Global Admins Only) ----------
app.post('/api/admin/restore-backup', requireAuth, async (req: AuthRequest, res: Response) => {
  try {
    if (req.adminPerms!.role !== 'global') {
      throw new HttpError(403, 'استعادة النسخة الاحتياطية مقتصرة على المشرفين العامّين فقط.');
    }

    const backup = req.body?.backup;
    if (!backup || typeof backup !== 'object') {
      throw new HttpError(400, 'ملف النسخة الاحتياطية غير صالح.');
    }
    const guildsData = Array.isArray(backup.guildsData) ? backup.guildsData : null;
    const royalList = Array.isArray(backup.royalMembers) ? backup.royalMembers : null;
    if (!guildsData && !royalList) {
      throw new HttpError(400, 'الملف لا يحتوي على بيانات نقابات أو أعضاء ملكيين صالحة.');
    }

    const uid = req.user!.uid;
    const referencedMediaIds = new Set<string>();
    let extractedImages = 0;

    const processBackupImage = async (raw: unknown): Promise<string | null> => {
      if (typeof raw !== 'string' || !raw.trim()) return null;
      const trimmed = raw.trim();
      if (trimmed.startsWith('data:')) {
        const saved = await saveImageInput(trimmed);
        const ownedId = extractOwnedMediaId(saved);
        if (ownedId) referencedMediaIds.add(ownedId);
        extractedImages += 1;
        return saved;
      }
      const ownedId = extractOwnedMediaId(trimmed);
      if (ownedId) {
        referencedMediaIds.add(ownedId);
        return trimmed;
      }
      return await saveImageInput(trimmed);
    };

    const existingMediaRows = await db.select({ id: mediaAssets.id }).from(mediaAssets);

    const preparedRoyals: Array<{
      id: string;
      kingdomId: KingdomId | null;
      rankOrder: number;
      rankTitle: string;
      displayName: string;
      notes: string;
      imageUrl: string | null;
    }> = [];
    for (const rm of royalList || []) {
      if (!rm || typeof rm !== 'object') continue;
      const rankOrder = Number(rm.rankOrder) || 1;
      if (!getKingdomRank(rankOrder)) continue;
      const displayName = clampString(rm.displayName, MAX_NAME_LEN);
      if (displayName.length < 1) continue;
      const kingdomId: KingdomId | null = rankOrder <= 3 ? null : normalizeKingdomId(rm.kingdomId);
      const idRaw = typeof rm.id === 'string' && ID_REGEX.test(rm.id) ? rm.id : crypto.randomBytes(12).toString('base64url');
      preparedRoyals.push({
        id: idRaw,
        kingdomId,
        rankOrder,
        rankTitle: normalizeRoyalTitle(rankOrder, clampString(rm.rankTitle, 100), kingdomId),
        displayName,
        notes: clampString(rm.notes, MAX_NOTES_LEN),
        imageUrl: await processBackupImage(rm.imageUrl),
      });
    }

    const preparedGuilds: Array<{
      id: string;
      kingdomId: KingdomId;
      name: string;
      description: string;
      imageUrl: string | null;
      members: Array<{
        id: string;
        name: string;
        rankKey: string;
        rankTitle: string;
        rankOrder: number;
        balance: number;
        isInfinite: boolean;
        notes: string;
        imageUrl: string | null;
      }>;
    }> = [];

    for (const item of guildsData || []) {
      const g = item?.guild;
      if (!g || typeof g !== 'object') continue;
      const name = clampString(g.name, MAX_NAME_LEN);
      if (name.length < 1) continue;
      const gId = typeof g.id === 'string' && ID_REGEX.test(g.id) ? g.id : crypto.randomBytes(12).toString('base64url');
      const gImg = await processBackupImage(g.imageUrl);
      const rawMembers = Array.isArray(item.members) ? item.members : [];
      const membersOut = [];
      for (const m of rawMembers) {
        if (!m || typeof m !== 'object') continue;
        const mName = clampString(m.name, MAX_NAME_LEN);
        if (mName.length < 1) continue;
        const mId = typeof m.id === 'string' && ID_REGEX.test(m.id) ? m.id : crypto.randomBytes(12).toString('base64url');
        const rankDef = getGuildRank(String(m.rankKey || 'member'));
        const isInf = rankDef ? rankDef.isInfinite : Boolean(m.isInfinite);
        const bal = isInf
          ? 0
          : Math.max(-MAX_BALANCE, Math.min(MAX_BALANCE, Math.trunc(Number(m.balance ?? 0) || 0)));
        membersOut.push({
          id: mId,
          name: mName,
          rankKey: rankDef ? rankDef.key : 'member',
          rankTitle: rankDef ? rankDef.title : clampString(m.rankTitle, 60) || 'بدون رتبة (عضو)',
          rankOrder: rankDef ? rankDef.order : 9,
          balance: bal,
          isInfinite: isInf,
          notes: clampString(m.notes, MAX_NOTES_LEN),
          imageUrl: await processBackupImage(m.imageUrl),
        });
      }
      preparedGuilds.push({
        id: gId,
        kingdomId: normalizeKingdomId(g.kingdomId),
        name,
        description: clampString(g.description, MAX_DESC_LEN),
        imageUrl: gImg,
        members: membersOut,
      });
    }

    const branding = backup.siteSettings?.brandingImages || {};
    const brandingSlots: Array<[string, string]> = [
      ['landing', (await processBackupImage(branding.landingImageUrl)) || ''],
      ['kingdom_elite', (await processBackupImage(branding.kingdomImages?.elite)) || ''],
      ['kingdom_yumir', (await processBackupImage(branding.kingdomImages?.yumir)) || ''],
      ['kingdom_south', (await processBackupImage(branding.kingdomImages?.south)) || ''],
    ];

    const now = new Date();
    let totalMembers = 0;

    await db.transaction(async (tx) => {
      if (backup.freezeState && typeof backup.freezeState === 'object') {
        const freezeVal = {
          frozen: Boolean(backup.freezeState.frozen),
          updatedByEmail: clampString(backup.freezeState.updatedByEmail, 160),
        };
        await tx
          .insert(siteSettings)
          .values({ key: 'freezeMode', valueJson: JSON.stringify(freezeVal), updatedBy: uid, updatedAt: now })
          .onConflictDoUpdate({
            target: siteSettings.key,
            set: { valueJson: JSON.stringify(freezeVal), updatedBy: uid, updatedAt: now },
          });
      }

      if (backup.siteSettings?.bankSupervisors && typeof backup.siteSettings.bankSupervisors === 'object') {
        const rawSup = backup.siteSettings.bankSupervisors;
        const eliteRaw = clampString(rawSup.elite, MAX_NAME_LEN);
        const supVal = {
          elite: eliteRaw && eliteRaw !== 'ساسوري' ? eliteRaw : 'المسؤول⚖️:شادو',
          yumir: clampString(rawSup.yumir, MAX_NAME_LEN),
          south: clampString(rawSup.south, MAX_NAME_LEN),
        };
        await tx
          .insert(siteSettings)
          .values({ key: 'bankSupervisors', valueJson: JSON.stringify(supVal), updatedBy: uid, updatedAt: now })
          .onConflictDoUpdate({
            target: siteSettings.key,
            set: { valueJson: JSON.stringify(supVal), updatedBy: uid, updatedAt: now },
          });
      }

      if (backup.siteSettings?.brandingImages) {
        for (const [key, imgUrl] of brandingSlots) {
          await tx
            .insert(siteSettings)
            .values({ key, valueJson: JSON.stringify({ imageUrl: imgUrl }), updatedBy: uid, updatedAt: now })
            .onConflictDoUpdate({
              target: siteSettings.key,
              set: { valueJson: JSON.stringify({ imageUrl: imgUrl }), updatedBy: uid, updatedAt: now },
            });
        }
      }

      if (backup.kingdomSettings && typeof backup.kingdomSettings === 'object') {
        for (const kId of KINGDOM_IDS) {
          const k = backup.kingdomSettings[kId];
          if (!k || typeof k !== 'object') continue;
          const def = getDefaultKingdomDefinition(kId);
          await tx
            .insert(kingdomSettings)
            .values({
              kingdomId: kId,
              nameAr: clampString(k.nameAr, MAX_NAME_LEN) || def.nameAr,
              nameEn: clampString(k.nameEn, MAX_NAME_LEN) || def.nameEn,
              taglineAr: clampString(k.taglineAr, 300),
              taglineEn: clampString(k.taglineEn, 300),
              updatedBy: uid,
              updatedAt: now,
            })
            .onConflictDoUpdate({
              target: kingdomSettings.kingdomId,
              set: {
                nameAr: clampString(k.nameAr, MAX_NAME_LEN) || def.nameAr,
                nameEn: clampString(k.nameEn, MAX_NAME_LEN) || def.nameEn,
                taglineAr: clampString(k.taglineAr, 300),
                taglineEn: clampString(k.taglineEn, 300),
                updatedBy: uid,
                updatedAt: now,
              },
            });
        }
      }

      if (royalList) {
        await tx.delete(royalMembers);
        for (const rm of preparedRoyals) {
          await tx.insert(royalMembers).values({
            ...rm,
            isInfinite: true,
            createdBy: uid,
            createdAt: now,
            updatedAt: now,
          });
        }
      }

      if (guildsData) {
        await tx.delete(guildMembers);
        await tx.delete(guilds);
        for (const g of preparedGuilds) {
          await tx.insert(guilds).values({
            id: g.id,
            kingdomId: g.kingdomId,
            name: g.name,
            description: g.description,
            imageUrl: g.imageUrl,
            memberCount: g.members.length,
            createdBy: uid,
            createdAt: now,
            updatedAt: now,
          });
          for (const m of g.members) {
            await tx.insert(guildMembers).values({
              id: m.id,
              guildId: g.id,
              name: m.name,
              rankKey: m.rankKey,
              rankTitle: m.rankTitle,
              rankOrder: m.rankOrder,
              balance: m.balance,
              isInfinite: m.isInfinite,
              notes: m.notes,
              imageUrl: m.imageUrl,
              createdBy: uid,
              createdAt: now,
              updatedAt: now,
            });
            totalMembers += 1;
          }
        }
      }
    });

    // Clean up orphaned media assets that are no longer referenced after full restore
    if (guildsData && royalList) {
      for (const row of existingMediaRows) {
        if (!referencedMediaIds.has(row.id)) {
          await db.delete(mediaAssets).where(eq(mediaAssets.id, row.id)).catch(() => undefined);
        }
      }
    }

    res.json({
      restoredGuilds: preparedGuilds.length,
      restoredMembers: totalMembers,
      restoredRoyals: preparedRoyals.length,
      extractedImages,
    });
  } catch (error) {
    sendRouteError(res, error, 'تعذر استعادة النسخة الاحتياطية.');
  }
});

// Unknown API routes return clean JSON 404
app.use('/api', (_req: Request, res: Response) => {
  res.status(404).json({ error: 'المسار غير موجود.' });
});

const DEFAULT_OG_ORIGIN = 'https://arv.shadow';

function resolvePublicBaseUrl(req: Request): string {
  const rawHost = (req.get('x-forwarded-host') || req.get('host') || '')
    .split(',')[0]
    .trim();
  const rawProto = (req.get('x-forwarded-proto') || req.protocol || 'https')
    .split(',')[0]
    .trim()
    .toLowerCase();

  if (
    rawHost &&
    !rawHost.startsWith('localhost') &&
    !rawHost.startsWith('127.0.0.1') &&
    !rawHost.startsWith('0.0.0.0')
  ) {
    const proto = rawProto === 'http' ? 'https' : rawProto || 'https';
    return `${proto}://${rawHost}`.replace(/\/+$/, '');
  }

  const envAppUrl = (process.env.APP_URL || '').trim().replace(/\/+$/, '');
  if (envAppUrl && /^https?:\/\/[^/]+$/i.test(envAppUrl) && !envAppUrl.includes('MY_APP_URL')) {
    return envAppUrl.replace(/^http:\/\//i, 'https://');
  }

  const vercelUrl = (process.env.VERCEL_URL || '').trim().replace(/^https?:\/\//i, '').replace(/\/+$/, '');
  if (vercelUrl) {
    return `https://${vercelUrl}`;
  }

  return DEFAULT_OG_ORIGIN;
}

function injectSiteMetaUrls(html: string, req: Request): string {
  const baseUrl = resolvePublicBaseUrl(req);
  const pathSuffix = req.path && req.path !== '/' ? req.path : '/';
  const pageUrl = `${baseUrl}${pathSuffix.startsWith('/') ? pathSuffix : `/${pathSuffix}`}`;
  const imageUrl = `${baseUrl}/share-preview.jpg`;

  return html
    .replaceAll(`${DEFAULT_OG_ORIGIN}/share-preview.jpg`, imageUrl)
    .replaceAll(`${DEFAULT_OG_ORIGIN}/`, pageUrl)
    .replaceAll(DEFAULT_OG_ORIGIN, baseUrl);
}

function isHtmlPageRequest(req: Request): boolean {
  if (req.method !== 'GET') return false;
  const p = req.path;
  if (
    p.startsWith('/api') ||
    p.startsWith('/@') ||
    p.startsWith('/__') ||
    p.startsWith('/src/') ||
    p.startsWith('/node_modules/') ||
    p.startsWith('/assets/')
  ) {
    return false;
  }
  return p === '/' || !path.extname(p);
}

async function startServer(): Promise<void> {
  const PORT = Number(process.env.PORT) || 3000;
  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(process.cwd(), 'dist');
  const publicDir = path.resolve(process.cwd(), 'public');

  // Ensure social preview image is always publicly served with clean JPEG headers
  app.get('/share-preview.jpg', (_req: Request, res: Response) => {
    const prodFile = path.join(distDir, 'share-preview.jpg');
    const publicFile = path.join(publicDir, 'share-preview.jpg');
    const filePath = isProd && fs.existsSync(prodFile) ? prodFile : publicFile;
    if (!fs.existsSync(filePath)) {
      res.status(404).end();
      return;
    }
    res.setHeader('Content-Type', 'image/jpeg');
    res.setHeader('Cache-Control', 'public, max-age=86400');
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.sendFile(filePath);
  });

  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });

    app.use(async (req: Request, res: Response, next) => {
      if (!isHtmlPageRequest(req)) {
        next();
        return;
      }
      try {
        const rawHtml = fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf-8');
        const transformed = await vite.transformIndexHtml(req.originalUrl, rawHtml);
        const finalHtml = injectSiteMetaUrls(transformed, req);
        res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').send(finalHtml);
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        next(err);
      }
    });

    app.use(vite.middlewares);
  } else {
    app.use(express.static(distDir, { index: false }));
    app.get('*', (req: Request, res: Response) => {
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        const rawHtml = fs.readFileSync(indexFile, 'utf-8');
        const finalHtml = injectSiteMetaUrls(rawHtml, req);
        res.status(200).setHeader('Content-Type', 'text/html; charset=utf-8').send(finalHtml);
      } else {
        res.status(404).send('Build output not found.');
      }
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`ARIVANIA BANK server running on http://0.0.0.0:${PORT}`);
  });
}

if (!process.env.VERCEL) {
  startServer();
}

export { app };
export default app;
