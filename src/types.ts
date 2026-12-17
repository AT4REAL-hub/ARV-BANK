import type { KingdomId } from './kingdoms';
import type { GuildRankTier, RoyalRankTier } from './ranks';

export interface KingdomRank {
  rankOrder: number;
  rankTitle: string;
  rankTitleEn: string;
  tier: RoyalRankTier;
}

export interface GuildRank {
  key: string;
  title: string;
  titleEn: string;
  order: number;
  isInfinite: boolean;
  tier: GuildRankTier;
}

export interface Guild {
  id: string;
  kingdomId: KingdomId;
  name: string;
  description: string;
  imageUrl: string | null;
  memberCount: number;
}

export interface RoyalMember {
  id: string;
  kingdomId: KingdomId | null;
  rankOrder: number;
  rankTitle: string;
  displayName: string;
  notes: string;
  isInfinite: true;
  isRegistered?: boolean;
  imageUrl: string | null;
}

export interface GuildMember {
  id: string;
  guildId: string;
  name: string;
  rankKey: string;
  rankTitle: string;
  rankOrder: number;
  balance: number | null;
  isInfinite: boolean;
  notes: string;
  imageUrl: string | null;
}

export interface AdminUser {
  uid: string;
  email: string;
  username: string;
  role: 'global' | 'kingdom';
  assignedKingdom: KingdomId | null;
  canEditLandingAndKingdomImages: boolean;
  canManageAdminEmails?: boolean;
  canManageKingdomLaws?: boolean;
  vaultLockEnabled: boolean;
}

export interface KingdomLaws {
  content: string;
  updatedAt: string | null;
}

export interface ManagedAdminRecord {
  email: string;
  role: 'global' | 'kingdom';
  assignedKingdom: KingdomId | null;
  note: string;
  active: boolean;
  isProtectedLegacy: boolean;
  canEditLandingAndKingdomImages?: boolean;
  canManageAdminEmails?: boolean;
  updatedAt?: string;
}

export interface AdminDirectoryResponse {
  legacyAdmins: ManagedAdminRecord[];
  managedAdmins: ManagedAdminRecord[];
}

export interface SubAdminSession {
  guildId: string;
  kingdomId: KingdomId;
  guildName: string;
  passcodeHash: string;
  label: string;
}

export interface GuildSubAdminCode {
  guildId: string;
  kingdomId: KingdomId;
  guildName: string;
  code: string;
  passcodeHash: string;
  active: boolean;
}

export type SiteImageSlot = 'landing' | 'kingdom_elite' | 'kingdom_yumir' | 'kingdom_south';

export interface SiteBrandingImages {
  landingImageUrl: string;
  kingdomImages: Record<KingdomId, string>;
}

export interface KingdomMetadataInput {
  nameAr: string;
  nameEn: string;
  taglineAr: string;
  taglineEn: string;
}

export interface BankSupervisors {
  elite: string;
  yumir: string;
  south: string;
}

export interface FreezeState {
  frozen: boolean;
  updatedByEmail: string;
}
