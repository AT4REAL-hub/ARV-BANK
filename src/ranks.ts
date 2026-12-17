import type { KingdomId } from './kingdoms';
import { getKingdomDefinition } from './kingdoms';

export type RoyalRankTier = 'imperial_supreme' | 'supreme';
export type GuildRankTier = 'administrative' | 'unranked';

export interface KingdomRankDefinition {
  rankOrder: number;
  rankTitle: string;
  rankTitleEn: string;
  tier: RoyalRankTier;
}

export interface GuildRankDefinition {
  key: string;
  title: string;
  titleEn: string;
  order: number;
  isInfinite: boolean;
  tier: GuildRankTier;
}

export const KINGDOM_PERMANENT_RANKS: KingdomRankDefinition[] = [
  // First 3: Imperial Supreme Ranks (الرتب الإمبراطورية العليا) - shared across ALL kingdoms
  {
    rankOrder: 1,
    rankTitle: 'امبراطور اريفانيا',
    rankTitleEn: 'Emperor of Arivania',
    tier: 'imperial_supreme',
  },
  {
    rankOrder: 2,
    rankTitle: 'نائب الإمبراطور',
    rankTitleEn: 'Vice Emperor',
    tier: 'imperial_supreme',
  },
  {
    rankOrder: 3,
    rankTitle: 'لورد الإمبراطورية',
    rankTitleEn: 'Lord of the Empire',
    tier: 'imperial_supreme',
  },

  // Next 13 (4..16): Supreme Ranks (الرتب العليا) - per kingdom
  {
    rankOrder: 4,
    rankTitle: 'مؤسس المملكة',
    rankTitleEn: 'Kingdom Founder',
    tier: 'supreme',
  },
  {
    rankOrder: 5,
    rankTitle: 'نائب مؤسس المملكة',
    rankTitleEn: 'Deputy Kingdom Founder',
    tier: 'supreme',
  },
  {
    rankOrder: 6,
    rankTitle: 'لورد المنطقة',
    rankTitleEn: 'Region Lord',
    tier: 'supreme',
  },
  {
    rankOrder: 7,
    rankTitle: 'نواب لورد المنطقة',
    rankTitleEn: 'Deputy Region Lords',
    tier: 'supreme',
  },
  {
    rankOrder: 8,
    rankTitle: 'لورد الفروع',
    rankTitleEn: 'Branch Lord',
    tier: 'supreme',
  },
  {
    rankOrder: 9,
    rankTitle: 'نائب لورد الفروع',
    rankTitleEn: 'Deputy Branch Lord',
    tier: 'supreme',
  },
  {
    rankOrder: 10,
    rankTitle: 'الملك',
    rankTitleEn: 'King',
    tier: 'supreme',
  },
  {
    rankOrder: 11,
    rankTitle: 'نائب الملك',
    rankTitleEn: 'Vice King',
    tier: 'supreme',
  },
  {
    rankOrder: 12,
    rankTitle: 'مستشار الملك',
    rankTitleEn: 'Royal Advisor',
    tier: 'supreme',
  },
  {
    rankOrder: 13,
    rankTitle: 'وزير الملك',
    rankTitleEn: 'Royal Minister',
    tier: 'supreme',
  },
  {
    rankOrder: 14,
    rankTitle: 'الدوق',
    rankTitleEn: 'Duke',
    tier: 'supreme',
  },
  {
    rankOrder: 15,
    rankTitle: 'نواب الدوق',
    rankTitleEn: 'Deputy Dukes',
    tier: 'supreme',
  },
  {
    rankOrder: 16,
    rankTitle: 'وزير الدوق',
    rankTitleEn: "Duke's Minister",
    tier: 'supreme',
  },
];

export const GUILD_RANKS: GuildRankDefinition[] = [
  // Administrative Ranks (الرتب الإدارية): Admiral & below
  {
    key: 'admiral',
    title: 'الأدميرال',
    titleEn: 'Admiral',
    order: 0,
    isInfinite: true,
    tier: 'administrative',
  },
  {
    key: 'vice_admiral',
    title: 'نواب الأدميرال',
    titleEn: 'Vice Admirals',
    order: 1,
    isInfinite: false,
    tier: 'administrative',
  },
  {
    key: 'marshal',
    title: 'المارشال',
    titleEn: 'Marshal',
    order: 2,
    isInfinite: false,
    tier: 'administrative',
  },
  {
    key: 'brigadier',
    title: 'العميد',
    titleEn: 'Brigadier',
    order: 3,
    isInfinite: false,
    tier: 'administrative',
  },
  {
    key: 'shichibukai',
    title: 'تشيبوكاي',
    titleEn: 'Shichibukai',
    order: 4,
    isInfinite: false,
    tier: 'administrative',
  },
  {
    key: 'knight',
    title: 'فارس',
    titleEn: 'Knight',
    order: 5,
    isInfinite: false,
    tier: 'administrative',
  },
  {
    key: 'lieutenant',
    title: 'الملازم',
    titleEn: 'Lieutenant',
    order: 6,
    isInfinite: false,
    tier: 'administrative',
  },
  {
    key: 'standard_bearer',
    title: 'حامل بيرق',
    titleEn: 'Standard Bearer',
    order: 7,
    isInfinite: false,
    tier: 'administrative',
  },
  {
    key: 'banner_bearer',
    title: 'حامل راية',
    titleEn: 'Banner Bearer',
    order: 8,
    isInfinite: false,
    tier: 'administrative',
  },
  {
    key: 'training_supervisor',
    title: 'مشرف تدريبي',
    titleEn: 'Training Supervisor',
    order: 9,
    isInfinite: false,
    tier: 'administrative',
  },
  // Regular Members (Unranked): بدون رتبة
  {
    key: 'member',
    title: 'بدون رتبة (عضو)',
    titleEn: 'Unranked (Regular Member)',
    order: 10,
    isInfinite: false,
    tier: 'unranked',
  },
];

const guildRankMap = new Map<string, GuildRankDefinition>(
  GUILD_RANKS.map((rank) => [rank.key, rank]),
);

const kingdomRankMap = new Map<number, KingdomRankDefinition>(
  KINGDOM_PERMANENT_RANKS.map((rank) => [rank.rankOrder, rank]),
);

export function getGuildRank(rankKey: string): GuildRankDefinition | undefined {
  return guildRankMap.get(rankKey);
}

export function getKingdomRank(rankOrder: number): KingdomRankDefinition | undefined {
  return kingdomRankMap.get(rankOrder);
}

export function getRoyalRankTier(rankOrder: number): RoyalRankTier {
  if (rankOrder <= 3) return 'imperial_supreme';
  return 'supreme';
}

export function getKingdomRankStoredTitle(rankOrder: number, kingdomId?: KingdomId | null): string {
  const def = kingdomRankMap.get(rankOrder);
  if (!def) return '';
  if ((rankOrder === 4 || rankOrder === 5) && kingdomId) {
    const kName = getKingdomDefinition(kingdomId).displayName;
    return rankOrder === 4 ? `مؤسس ${kName}` : `نائب مؤسس ${kName}`;
  }
  return def.rankTitle;
}

export function getLocalizedKingdomRankTitle(
  rankOrder: number,
  fallbackTitle: string,
  lang: 'ar' | 'en',
  kingdomId?: KingdomId | null,
): string {
  const def = kingdomRankMap.get(rankOrder);
  if (!def) return fallbackTitle;
  if ((rankOrder === 4 || rankOrder === 5) && kingdomId) {
    const kDef = getKingdomDefinition(kingdomId);
    if (lang === 'en') {
      return rankOrder === 4 ? `Founder of ${kDef.nameEn}` : `Deputy Founder of ${kDef.nameEn}`;
    }
    return rankOrder === 4 ? `مؤسس ${kDef.displayName}` : `نائب مؤسس ${kDef.displayName}`;
  }
  if ((rankOrder === 4 || rankOrder === 5) && fallbackTitle) {
    // Preserve stored kingdom-specific title in Arabic if no kingdomId passed
    if (lang === 'ar') return fallbackTitle;
    if (fallbackTitle.includes('ELITE')) {
      return rankOrder === 4 ? 'Founder of ELITE' : 'Deputy Founder of ELITE';
    }
    if (fallbackTitle.includes('YUMIR')) {
      return rankOrder === 4 ? 'Founder of YUMIR' : 'Deputy Founder of YUMIR';
    }
    if (fallbackTitle.includes('SOUTH')) {
      return rankOrder === 4 ? 'Founder of SOUTH' : 'Deputy Founder of SOUTH';
    }
  }
  return lang === 'en' ? def.rankTitleEn : def.rankTitle;
}

export function getLocalizedGuildRankTitle(
  rankKey: string,
  fallbackTitle: string,
  lang: 'ar' | 'en',
): string {
  if (rankKey === 'member') {
    return lang === 'en' ? 'Unranked' : 'بدون رتبة';
  }
  const def = guildRankMap.get(rankKey);
  if (!def) return fallbackTitle;
  return lang === 'en' ? def.titleEn : def.title;
}
