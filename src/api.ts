import { signInWithPopup, signOut, type User } from 'firebase/auth';
import { auth, authFetch, googleProvider } from './firebase';
import {
  setRuntimeKingdomOverrides,
  type KingdomDefinition,
  type KingdomId,
} from './kingdoms';
import { GUILD_RANKS, KINGDOM_PERMANENT_RANKS } from './ranks';
import {
  isSessionExpired,
  markSessionActivity,
  persistSubAdminSessionLocally,
  resetSessionTracking,
} from './sessionManager';
import type {
  AdminDirectoryResponse,
  AdminUser,
  BankSupervisors,
  FreezeState,
  Guild,
  GuildMember,
  GuildRank,
  GuildSubAdminCode,
  KingdomLaws,
  KingdomMetadataInput,
  KingdomRank,
  RoyalMember,
  SiteBrandingImages,
  SiteImageSlot,
  SubAdminSession,
} from './types';

export const DEFAULT_BANK_SUPERVISORS: BankSupervisors = {
  elite: 'المسؤول⚖️:شادو',
  yumir: '',
  south: '',
};

const DEFAULT_FREEZE_STATE: FreezeState = {
  frozen: false,
  updatedByEmail: '',
};

let freezeStateMemory: FreezeState = { ...DEFAULT_FREEZE_STATE };
const freezeListeners = new Set<(state: FreezeState) => void>();
const resolveAdminInFlight = new Map<
  string,
  Promise<{ admin: AdminUser; requiresVaultUnlock: boolean }>
>();

const READ_CACHE_TTL_MS = 45_000;
const memoryReadCache = new Map<string, { value: unknown; expiresAt: number }>();
const inFlightReads = new Map<string, Promise<unknown>>();

function cachedRead<T>(
  key: string,
  fetcher: () => Promise<T>,
  forceRefresh = false,
  ttlMs = READ_CACHE_TTL_MS,
): Promise<T> {
  if (forceRefresh) {
    memoryReadCache.delete(key);
  } else {
    const cached = memoryReadCache.get(key);
    if (cached && cached.expiresAt > Date.now()) {
      return Promise.resolve(cached.value as T);
    }
  }

  const pending = inFlightReads.get(key);
  if (pending && !forceRefresh) {
    return pending as Promise<T>;
  }

  const run = fetcher()
    .then((data) => {
      memoryReadCache.set(key, { value: data, expiresAt: Date.now() + ttlMs });
      return data;
    })
    .finally(() => {
      if (inFlightReads.get(key) === run) {
        inFlightReads.delete(key);
      }
    });

  inFlightReads.set(key, run);
  return run;
}

function invalidateReadCache(...prefixes: string[]): void {
  if (prefixes.length === 0) {
    memoryReadCache.clear();
    return;
  }
  for (const key of memoryReadCache.keys()) {
    if (prefixes.some((prefix) => key.startsWith(prefix))) {
      memoryReadCache.delete(key);
    }
  }
}

export function sortGuildsAlphabetically<T extends { name: string }>(list: T[]): T[] {
  return [...list].sort((a, b) =>
    a.name.localeCompare(b.name, 'ar', { sensitivity: 'base', numeric: true }),
  );
}

export function subscribeFreezeStateChanges(listener: (state: FreezeState) => void): () => void {
  freezeListeners.add(listener);
  return () => {
    freezeListeners.delete(listener);
  };
}

function notifyFreezeState(state: FreezeState): void {
  freezeStateMemory = state;
  freezeListeners.forEach((cb) => {
    try {
      cb(state);
    } catch {
      // ignore listener errors
    }
  });
}

function assertSessionActiveOrThrow(): void {
  if (isSessionExpired()) {
    throw new Error('انتهت الجلسة بعد 5 دقائق من عدم النشاط. يرجى تسجيل الدخول مجددًا.');
  }
}

async function parseApiResponse<T>(res: Response): Promise<T> {
  const text = await res.text();
  let data: unknown = null;
  if (text) {
    try {
      data = JSON.parse(text);
    } catch {
      data = null;
    }
  }
  if (!res.ok) {
    const msg =
      data && typeof data === 'object' && 'error' in data && typeof (data as { error: unknown }).error === 'string'
        ? (data as { error: string }).error
        : 'تعذر إتمام العملية، يرجى المحاولة لاحقًا.';
    if (res.status === 403 && msg.includes('غير قابل للتعديل')) {
      notifyFreezeState({ ...freezeStateMemory, frozen: true });
    }
    throw new Error(msg);
  }
  return data as T;
}

async function publicGet<T>(url: string): Promise<T> {
  const res = await fetch(url, { method: 'GET', cache: 'no-store' });
  return parseApiResponse<T>(res);
}

async function publicPost<T>(url: string, body: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    cache: 'no-store',
  });
  return parseApiResponse<T>(res);
}

async function guildActorFetch<T>(
  url: string,
  method: 'POST' | 'PUT' | 'DELETE',
  body: unknown,
  guildId: string,
  subAdminSession?: SubAdminSession | null,
): Promise<T> {
  assertSessionActiveOrThrow();
  const isSubAdmin = Boolean(subAdminSession && subAdminSession.guildId === guildId);
  if (isSubAdmin && subAdminSession) {
    const headers: Record<string, string> = {
      'X-SubAdmin-Passcode-Hash': subAdminSession.passcodeHash,
    };
    if (body !== undefined) {
      headers['Content-Type'] = 'application/json';
    }
    const res = await fetch(url, {
      method,
      headers,
      body: body !== undefined ? JSON.stringify(body) : undefined,
      cache: 'no-store',
    });
    markSessionActivity();
    return parseApiResponse<T>(res);
  }

  const res = await authFetch(url, {
    method,
    body: body !== undefined ? JSON.stringify(body) : undefined,
  });
  markSessionActivity();
  return parseApiResponse<T>(res);
}

export const api = {
  async getRanks(): Promise<{ kingdomRanks: KingdomRank[]; guildRanks: GuildRank[] }> {
    return { kingdomRanks: KINGDOM_PERMANENT_RANKS, guildRanks: GUILD_RANKS };
  },

  getCachedFreezeStateSync(): FreezeState {
    return freezeStateMemory;
  },

  async getFreezeState(options?: { forceServer?: boolean }): Promise<FreezeState> {
    const state = await cachedRead(
      'freeze',
      () => publicGet<FreezeState>('/api/site/freeze'),
      Boolean(options?.forceServer),
      15_000,
    );
    notifyFreezeState(state);
    return state;
  },

  async setBankFreezeMode(frozen: boolean): Promise<FreezeState> {
    assertSessionActiveOrThrow();
    const res = await authFetch('/api/admin/freeze', {
      method: 'PUT',
      body: JSON.stringify({ frozen }),
    });
    markSessionActivity();
    const next = await parseApiResponse<FreezeState>(res);
    invalidateReadCache('freeze');
    notifyFreezeState(next);
    return next;
  },

  async getSiteBrandingImages(options?: { forceRefresh?: boolean }): Promise<SiteBrandingImages> {
    return cachedRead(
      'branding',
      () => publicGet<SiteBrandingImages>('/api/site/branding'),
      Boolean(options?.forceRefresh),
    );
  },

  async updateSiteBrandingImage(
    slot: SiteImageSlot,
    imageDataUrl: string | null,
  ): Promise<{ imageUrl: string }> {
    assertSessionActiveOrThrow();
    const res = await authFetch(`/api/admin/branding/${encodeURIComponent(slot)}`, {
      method: 'PUT',
      body: JSON.stringify({ imageDataUrl }),
    });
    markSessionActivity();
    const parsed = await parseApiResponse<{ imageUrl: string }>(res);
    invalidateReadCache('branding');
    return parsed;
  },

  async getBankSupervisors(options?: { forceRefresh?: boolean }): Promise<BankSupervisors> {
    return cachedRead(
      'supervisors',
      () => publicGet<BankSupervisors>('/api/site/supervisors'),
      Boolean(options?.forceRefresh),
    );
  },

  async updateBankSupervisors(input: BankSupervisors): Promise<BankSupervisors> {
    assertSessionActiveOrThrow();
    const res = await authFetch('/api/admin/supervisors', {
      method: 'PUT',
      body: JSON.stringify(input),
    });
    markSessionActivity();
    const parsed = await parseApiResponse<BankSupervisors>(res);
    invalidateReadCache('supervisors');
    return parsed;
  },

  async getKingdomSettings(options?: {
    forceRefresh?: boolean;
  }): Promise<Record<KingdomId, KingdomDefinition>> {
    const map = await cachedRead(
      'kingdoms',
      () => publicGet<Record<KingdomId, KingdomDefinition>>('/api/site/kingdoms'),
      Boolean(options?.forceRefresh),
    );
    return setRuntimeKingdomOverrides(map);
  },

  async updateKingdomSettings(
    kingdomId: KingdomId,
    input: KingdomMetadataInput,
  ): Promise<Record<KingdomId, KingdomDefinition>> {
    assertSessionActiveOrThrow();
    const res = await authFetch(`/api/admin/kingdoms/${encodeURIComponent(kingdomId)}`, {
      method: 'PUT',
      body: JSON.stringify(input),
    });
    markSessionActivity();
    const map = await parseApiResponse<Record<KingdomId, KingdomDefinition>>(res);
    invalidateReadCache('kingdoms');
    return setRuntimeKingdomOverrides(map);
  },

  async resetKingdomSettings(
    kingdomId: KingdomId,
  ): Promise<Record<KingdomId, KingdomDefinition>> {
    assertSessionActiveOrThrow();
    const res = await authFetch(`/api/admin/kingdoms/${encodeURIComponent(kingdomId)}`, {
      method: 'DELETE',
    });
    markSessionActivity();
    const map = await parseApiResponse<Record<KingdomId, KingdomDefinition>>(res);
    invalidateReadCache('kingdoms');
    return setRuntimeKingdomOverrides(map);
  },

  async getKingdomLaws(options?: { forceRefresh?: boolean }): Promise<KingdomLaws> {
    return cachedRead(
      'laws',
      () => publicGet<KingdomLaws>('/api/site/laws'),
      Boolean(options?.forceRefresh),
    );
  },

  async updateKingdomLaws(content: string): Promise<KingdomLaws> {
    assertSessionActiveOrThrow();
    const res = await authFetch('/api/admin/laws', {
      method: 'PUT',
      body: JSON.stringify({ content }),
    });
    markSessionActivity();
    const saved = await parseApiResponse<KingdomLaws>(res);
    invalidateReadCache('laws');
    return saved;
  },

  async deleteKingdomLaws(): Promise<KingdomLaws> {
    assertSessionActiveOrThrow();
    const res = await authFetch('/api/admin/laws', {
      method: 'DELETE',
    });
    markSessionActivity();
    const cleared = await parseApiResponse<KingdomLaws>(res);
    invalidateReadCache('laws');
    return cleared;
  },

  async resolveAdminFromFirebaseUser(
    user: User,
    _options?: { syncProfile?: boolean },
  ): Promise<{ admin: AdminUser; requiresVaultUnlock: boolean }> {
    const existing = resolveAdminInFlight.get(user.uid);
    if (existing) return existing;

    const run = (async () => {
      try {
        const token = await user.getIdToken();
        const res = await fetch('/api/auth/resolve', {
          method: 'POST',
          headers: { Authorization: `Bearer ${token}` },
          cache: 'no-store',
        });
        return await parseApiResponse<{ admin: AdminUser; requiresVaultUnlock: boolean }>(res);
      } catch (err) {
        await signOut(auth).catch(() => undefined);
        resetSessionTracking();
        throw err;
      } finally {
        resolveAdminInFlight.delete(user.uid);
      }
    })();

    resolveAdminInFlight.set(user.uid, run);
    return run;
  },

  async signInAdminWithGoogle(): Promise<{ admin: AdminUser; requiresVaultUnlock: boolean }> {
    const credential = await signInWithPopup(auth, googleProvider);
    markSessionActivity(true);
    return api.resolveAdminFromFirebaseUser(credential.user);
  },

  async verifySecondaryVaultPassword(password: string): Promise<boolean> {
    assertSessionActiveOrThrow();
    const res = await authFetch('/api/auth/verify-vault', {
      method: 'POST',
      body: JSON.stringify({ password }),
    });
    markSessionActivity();
    const data = await parseApiResponse<{ valid: boolean }>(res);
    return Boolean(data.valid);
  },

  async logout(): Promise<{ ok: boolean }> {
    resolveAdminInFlight.clear();
    invalidateReadCache();
    resetSessionTracking();
    persistSubAdminSessionLocally(null);
    if (auth.currentUser) {
      await signOut(auth);
    }
    return { ok: true };
  },

  async updateManagerTitle(newTitle: string): Promise<AdminUser> {
    assertSessionActiveOrThrow();
    const res = await authFetch('/api/admin/security/title', {
      method: 'PUT',
      body: JSON.stringify({ managerTitle: newTitle }),
    });
    markSessionActivity();
    return parseApiResponse<AdminUser>(res);
  },

  async updateVaultPassword(data: {
    currentPassword?: string;
    newPassword: string;
    confirmPassword: string;
  }): Promise<AdminUser> {
    assertSessionActiveOrThrow();
    const res = await authFetch('/api/admin/security/vault-password', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
    markSessionActivity();
    return parseApiResponse<AdminUser>(res);
  },

  async disableVaultPassword(currentPassword: string): Promise<AdminUser> {
    assertSessionActiveOrThrow();
    const res = await authFetch('/api/admin/security/vault-password/disable', {
      method: 'POST',
      body: JSON.stringify({ currentPassword }),
    });
    markSessionActivity();
    return parseApiResponse<AdminUser>(res);
  },

  async getManagedAdmins(): Promise<AdminDirectoryResponse> {
    assertSessionActiveOrThrow();
    const res = await authFetch('/api/admin/managed-admins', {
      method: 'GET',
    });
    markSessionActivity();
    return parseApiResponse<AdminDirectoryResponse>(res);
  },

  async addManagedAdmin(data: {
    email: string;
    role: 'global' | 'kingdom';
    assignedKingdom: KingdomId | null;
    note?: string;
  }): Promise<AdminDirectoryResponse> {
    assertSessionActiveOrThrow();
    const res = await authFetch('/api/admin/managed-admins', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    markSessionActivity();
    return parseApiResponse<AdminDirectoryResponse>(res);
  },

  async updateManagedAdmin(data: {
    targetEmail: string;
    email?: string;
    role: 'global' | 'kingdom';
    assignedKingdom: KingdomId | null;
    note?: string;
    active?: boolean;
  }): Promise<AdminDirectoryResponse> {
    assertSessionActiveOrThrow();
    const res = await authFetch('/api/admin/managed-admins', {
      method: 'PUT',
      body: JSON.stringify(data),
    });
    markSessionActivity();
    return parseApiResponse<AdminDirectoryResponse>(res);
  },

  async deleteManagedAdmin(email: string): Promise<AdminDirectoryResponse> {
    assertSessionActiveOrThrow();
    const res = await authFetch(
      `/api/admin/managed-admins?email=${encodeURIComponent(email)}`,
      {
        method: 'DELETE',
      },
    );
    markSessionActivity();
    return parseApiResponse<AdminDirectoryResponse>(res);
  },

  async signInSubAdminWithCode(code: string): Promise<{ session: SubAdminSession }> {
    const data = await publicPost<{ session: SubAdminSession }>('/api/auth/sub-admin', { code });
    markSessionActivity(true);
    persistSubAdminSessionLocally(JSON.stringify(data.session));
    return data;
  },

  async ensureGuildSubAdminCodes(
    kingdomId: KingdomId,
    _guilds: Guild[],
    _options?: { forceRefresh?: boolean },
  ): Promise<{ codes: GuildSubAdminCode[] }> {
    assertSessionActiveOrThrow();
    const res = await authFetch('/api/admin/sub-admin-codes/ensure', {
      method: 'POST',
      body: JSON.stringify({ kingdomId }),
    });
    markSessionActivity();
    return parseApiResponse<{ codes: GuildSubAdminCode[] }>(res);
  },

  async setGuildSubAdminCode(
    guildId: string,
    _kingdomId: KingdomId,
    _guildName: string,
    customCode?: string,
    active = true,
  ): Promise<{ codeItem: GuildSubAdminCode }> {
    assertSessionActiveOrThrow();
    const res = await authFetch(`/api/admin/sub-admin-codes/${encodeURIComponent(guildId)}`, {
      method: 'PUT',
      body: JSON.stringify({ customCode, active }),
    });
    markSessionActivity();
    return parseApiResponse<{ codeItem: GuildSubAdminCode }>(res);
  },

  async toggleGuildSubAdminCodeActive(
    guildId: string,
    active: boolean,
  ): Promise<{ ok: boolean }> {
    assertSessionActiveOrThrow();
    const res = await authFetch(
      `/api/admin/sub-admin-codes/${encodeURIComponent(guildId)}/active`,
      {
        method: 'PATCH',
        body: JSON.stringify({ active }),
      },
    );
    markSessionActivity();
    return parseApiResponse<{ ok: boolean }>(res);
  },

  async getGuilds(
    kingdomId?: KingdomId,
    options?: { forceRefresh?: boolean },
  ): Promise<{ guilds: Guild[] }> {
    const target: KingdomId = kingdomId || 'elite';
    return cachedRead(
      `guilds:${target}`,
      () => publicGet<{ guilds: Guild[] }>(`/api/guilds?kingdomId=${encodeURIComponent(target)}`),
      Boolean(options?.forceRefresh),
    );
  },

  async getGuildDetail(
    guildId: string,
    options?: { forceRefresh?: boolean },
  ): Promise<{ guild: Guild; royalMembers: RoyalMember[]; guildMembers: GuildMember[] }> {
    return cachedRead(
      `guildDetail:${guildId}`,
      () =>
        publicGet<{ guild: Guild; royalMembers: RoyalMember[]; guildMembers: GuildMember[] }>(
          `/api/guilds/${encodeURIComponent(guildId)}`,
        ),
      Boolean(options?.forceRefresh),
    );
  },

  async getRoyalMembers(
    kingdomId?: KingdomId,
    options?: { forceRefresh?: boolean },
  ): Promise<{ royalMembers: RoyalMember[] }> {
    const qs = kingdomId ? `?kingdomId=${encodeURIComponent(kingdomId)}` : '';
    return cachedRead(
      `royalMembers:${kingdomId || 'all'}`,
      () => publicGet<{ royalMembers: RoyalMember[] }>(`/api/royal-members${qs}`),
      Boolean(options?.forceRefresh),
    );
  },

  async getAdminRoyalMembers(
    kingdomId: KingdomId,
    options?: { forceRefresh?: boolean },
  ): Promise<{ royalMembers: RoyalMember[]; kingdomRanks: KingdomRank[] }> {
    const { royalMembers } = await api.getRoyalMembers(kingdomId, options);
    return { royalMembers, kingdomRanks: KINGDOM_PERMANENT_RANKS };
  },

  async createGuild(data: {
    kingdomId: KingdomId;
    name: string;
    description: string;
    imageDataUrl?: string;
    subAdminCode?: string;
  }): Promise<{ guild: Guild; codeItem: GuildSubAdminCode }> {
    assertSessionActiveOrThrow();
    const res = await authFetch('/api/admin/guilds', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    markSessionActivity();
    const parsed = await parseApiResponse<{ guild: Guild; codeItem: GuildSubAdminCode }>(res);
    invalidateReadCache(`guilds:${data.kingdomId}`, 'guildDetail:');
    return parsed;
  },

  async updateGuild(
    guildId: string,
    data: {
      name: string;
      description: string;
      imageDataUrl?: string;
      removeImage?: boolean;
    },
  ): Promise<{ guild: Guild }> {
    assertSessionActiveOrThrow();
    const res = await authFetch(`/api/admin/guilds/${encodeURIComponent(guildId)}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
    markSessionActivity();
    const parsed = await parseApiResponse<{ guild: Guild }>(res);
    invalidateReadCache('guilds:', `guildDetail:${guildId}`);
    return parsed;
  },

  async deleteGuild(guildId: string): Promise<{ ok: boolean }> {
    assertSessionActiveOrThrow();
    const res = await authFetch(`/api/admin/guilds/${encodeURIComponent(guildId)}`, {
      method: 'DELETE',
    });
    markSessionActivity();
    const parsed = await parseApiResponse<{ ok: boolean }>(res);
    invalidateReadCache('guilds:', `guildDetail:${guildId}`);
    return parsed;
  },

  async createRoyalMember(data: {
    kingdomId: KingdomId;
    rankOrder: number;
    displayName: string;
    notes: string;
    imageDataUrl?: string;
  }): Promise<{ royalMember: RoyalMember }> {
    assertSessionActiveOrThrow();
    const res = await authFetch('/api/admin/royal-members', {
      method: 'POST',
      body: JSON.stringify(data),
    });
    markSessionActivity();
    const parsed = await parseApiResponse<{ royalMember: RoyalMember }>(res);
    invalidateReadCache('royalMembers:', 'guildDetail:');
    return parsed;
  },

  async updateRoyalMember(
    memberId: string,
    data: {
      displayName: string;
      notes: string;
      imageDataUrl?: string;
      removeImage?: boolean;
    },
  ): Promise<{ royalMember: RoyalMember }> {
    assertSessionActiveOrThrow();
    const res = await authFetch(`/api/admin/royal-members/${encodeURIComponent(memberId)}`, {
      method: 'PUT',
      body: JSON.stringify(data),
    });
    markSessionActivity();
    const parsed = await parseApiResponse<{ royalMember: RoyalMember }>(res);
    invalidateReadCache('royalMembers:', 'guildDetail:');
    return parsed;
  },

  async deleteRoyalMember(memberId: string): Promise<{ ok: boolean }> {
    assertSessionActiveOrThrow();
    const res = await authFetch(`/api/admin/royal-members/${encodeURIComponent(memberId)}`, {
      method: 'DELETE',
    });
    markSessionActivity();
    const parsed = await parseApiResponse<{ ok: boolean }>(res);
    invalidateReadCache('royalMembers:', 'guildDetail:');
    return parsed;
  },

  async createGuildMember(
    guildId: string,
    data: {
      name: string;
      rankKey: string;
      balance?: number | null;
      notes: string;
      imageDataUrl?: string;
    },
    subAdminSession?: SubAdminSession | null,
  ): Promise<{ member: GuildMember }> {
    const parsed = await guildActorFetch<{ member: GuildMember }>(
      `/api/guilds/${encodeURIComponent(guildId)}/members`,
      'POST',
      data,
      guildId,
      subAdminSession,
    );
    invalidateReadCache('guilds:', `guildDetail:${guildId}`);
    return parsed;
  },

  async updateGuildMember(
    guildId: string,
    memberId: string,
    data: {
      name: string;
      rankKey: string;
      balance?: number | null;
      notes: string;
      imageDataUrl?: string;
      removeImage?: boolean;
    },
    subAdminSession?: SubAdminSession | null,
  ): Promise<{ member: GuildMember }> {
    const parsed = await guildActorFetch<{ member: GuildMember }>(
      `/api/guilds/${encodeURIComponent(guildId)}/members/${encodeURIComponent(memberId)}`,
      'PUT',
      data,
      guildId,
      subAdminSession,
    );
    invalidateReadCache('guilds:', `guildDetail:${guildId}`);
    return parsed;
  },

  async adjustMemberBalance(
    guildId: string,
    memberId: string,
    data: {
      action: 'deposit' | 'withdraw' | 'set';
      amount: number;
    },
    subAdminSession?: SubAdminSession | null,
  ): Promise<{ member: GuildMember }> {
    const parsed = await guildActorFetch<{ member: GuildMember }>(
      `/api/guilds/${encodeURIComponent(guildId)}/members/${encodeURIComponent(memberId)}/balance`,
      'POST',
      data,
      guildId,
      subAdminSession,
    );
    invalidateReadCache(`guildDetail:${guildId}`);
    return parsed;
  },

  async deleteGuildMember(
    guildId: string,
    memberId: string,
    subAdminSession?: SubAdminSession | null,
  ): Promise<{ ok: boolean }> {
    const parsed = await guildActorFetch<{ ok: boolean }>(
      `/api/guilds/${encodeURIComponent(guildId)}/members/${encodeURIComponent(memberId)}`,
      'DELETE',
      undefined,
      guildId,
      subAdminSession,
    );
    invalidateReadCache('guilds:', `guildDetail:${guildId}`);
    return parsed;
  },

  async restoreBackupJson(backup: unknown): Promise<{
    restoredGuilds: number;
    restoredMembers: number;
    restoredRoyals: number;
    extractedImages: number;
  }> {
    assertSessionActiveOrThrow();
    const res = await authFetch('/api/admin/restore-backup', {
      method: 'POST',
      body: JSON.stringify({ backup }),
    });
    markSessionActivity();
    const parsed = await parseApiResponse<{
      restoredGuilds: number;
      restoredMembers: number;
      restoredRoyals: number;
      extractedImages: number;
    }>(res);
    invalidateReadCache();
    return parsed;
  },
};
