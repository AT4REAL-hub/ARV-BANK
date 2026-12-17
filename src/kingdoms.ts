export type KingdomId = 'elite' | 'yumir' | 'south';

export interface KingdomDefinition {
  id: KingdomId;
  nameAr: string;
  nameEn: string;
  displayName: string;
  taglineAr: string;
  taglineEn: string;
  defaultBannerUrl: string;
}

export const KINGDOM_IDS: KingdomId[] = ['elite', 'yumir', 'south'];

export const KINGDOMS: KingdomDefinition[] = [
  {
    id: 'elite',
    nameAr: 'إيليت',
    nameEn: 'ELITE',
    displayName: 'ELITE',
    taglineAr: 'المملكة الإمبراطورية المركزية وخزائنها الملكية',
    taglineEn: 'The Central Imperial Kingdom & Royal Vaults',
    defaultBannerUrl: '/src/assets/images/kingdom_elite_winter_1795976655649.jpg',
  },
  {
    id: 'yumir',
    nameAr: 'يومير',
    nameEn: 'YUMIR',
    displayName: 'YUMIR',
    taglineAr: 'مملكة الشفق والقمم الجليدية وبنوكها المستقلة',
    taglineEn: 'Kingdom of Frost Peaks & Independent Guild Banks',
    defaultBannerUrl: '/src/assets/images/kingdom_yumir_winter_1795976656021.jpg',
  },
  {
    id: 'south',
    nameAr: 'الشمال',
    nameEn: 'SOUTH',
    displayName: 'SOUTH',
    taglineAr: 'حصن الشمال والرايات الجليدية وبنوك نقاباته',
    taglineEn: 'Bastion of the Winter Banners & Guild Treasuries',
    defaultBannerUrl: '/src/assets/images/kingdom_south_winter_1795976657199.jpg',
  },
];

const DEFAULT_KINGDOM_MAP = new Map<KingdomId, KingdomDefinition>(KINGDOMS.map((k) => [k.id, k]));

let runtimeKingdomMap: Record<KingdomId, KingdomDefinition> = {
  elite: KINGDOMS[0],
  yumir: KINGDOMS[1],
  south: KINGDOMS[2],
};

export function getDefaultKingdomDefinition(id: KingdomId): KingdomDefinition {
  return DEFAULT_KINGDOM_MAP.get(id) ?? KINGDOMS[0];
}

export function setRuntimeKingdomOverrides(
  overrides: Partial<Record<KingdomId, Partial<KingdomDefinition>>>,
): Record<KingdomId, KingdomDefinition> {
  const next: Record<KingdomId, KingdomDefinition> = {
    elite: { ...KINGDOMS[0], ...overrides.elite },
    yumir: { ...KINGDOMS[1], ...overrides.yumir },
    south: { ...KINGDOMS[2], ...overrides.south },
  };
  next.elite.displayName = next.elite.nameEn || KINGDOMS[0].displayName;
  next.yumir.displayName = next.yumir.nameEn || KINGDOMS[1].displayName;
  next.south.displayName = next.south.nameEn || KINGDOMS[2].displayName;
  runtimeKingdomMap = next;
  return next;
}

export function isValidKingdomId(value: unknown): value is KingdomId {
  return value === 'elite' || value === 'yumir' || value === 'south';
}

export function normalizeKingdomId(value: unknown): KingdomId {
  return isValidKingdomId(value) ? value : 'elite';
}

export function getKingdomDefinition(id: KingdomId): KingdomDefinition {
  return runtimeKingdomMap[id] ?? KINGDOMS[0];
}

export function getKingdomLabel(id: KingdomId, lang: 'ar' | 'en'): string {
  const def = getKingdomDefinition(id);
  if (lang === 'en') return def.nameEn;
  return def.nameAr === def.nameEn ? def.nameAr : `${def.nameAr} (${def.nameEn})`;
}

export function getKingdomShortName(id: KingdomId, lang: 'ar' | 'en'): string {
  const def = getKingdomDefinition(id);
  return lang === 'en' ? def.nameEn : def.nameAr;
}

export const GLOBAL_ADMIN_EMAILS = [
  'bankadmin4real@gmail.com',
  'ywsfaldwsh20@gmail.com',
  'm962hj@gmail.com',
] as const;

export const MAIN_HERO_ADMIN_EMAIL = 'bankadmin4real@gmail.com';

export const KINGDOM_ADMIN_EMAIL_MAP: Record<string, KingdomId> = {
  'ekeowoqpjwvd283928@gmail.com': 'elite',
  'mohamedlagbouri5@gmail.com': 'yumir',
};

export interface AdminPermissionProfile {
  role: 'global' | 'kingdom';
  assignedKingdom: KingdomId | null;
  canEditLandingAndKingdomImages: boolean;
  canManageAdminEmails: boolean;
}

export function resolveAdminPermissions(email: string | null | undefined): AdminPermissionProfile | null {
  const normalized = (email || '').trim().toLowerCase();
  if (!normalized) return null;

  if ((GLOBAL_ADMIN_EMAILS as readonly string[]).includes(normalized)) {
    return {
      role: 'global',
      assignedKingdom: null,
      canEditLandingAndKingdomImages: normalized === MAIN_HERO_ADMIN_EMAIL,
      canManageAdminEmails: normalized === MAIN_HERO_ADMIN_EMAIL,
    };
  }

  const kingdom = KINGDOM_ADMIN_EMAIL_MAP[normalized];
  if (kingdom) {
    return {
      role: 'kingdom',
      assignedKingdom: kingdom,
      canEditLandingAndKingdomImages: false,
      canManageAdminEmails: false,
    };
  }

  return null;
}
