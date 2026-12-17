import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  Landmark,
  Crown,
  Shield,
  Settings,
  Plus,
  Pencil,
  Trash2,
  LogOut,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  KeyRound,
  Copy,
  Check,
  Snowflake,
  RefreshCw,
  Search,
  X,
  CheckCircle2,
  PauseCircle,
  MailPlus,
  Scale,
} from 'lucide-react';
import { api, sortGuildsAlphabetically } from '../../api';
import { formatFirestoreUiError } from '../../firebase';
import {
  KINGDOM_IDS,
  MAIN_HERO_ADMIN_EMAIL,
  getKingdomLabel,
  getKingdomShortName,
  type KingdomId,
} from '../../kingdoms';
import type {
  AdminUser,
  FreezeState,
  Guild,
  GuildRank,
  GuildSubAdminCode,
  SiteBrandingImages,
  SiteImageSlot,
} from '../../types';
import { GuildCrestAvatar, SafeImage } from '../RoyalVisuals';
import { ImagePickerField } from '../ImagePickerField';
import { KingdomEditModal } from '../KingdomEditModal';
import { ModalShell } from '../ui/ModalShell';
import { AdminRoyalMembersPanel } from './AdminRoyalMembersPanel';
import { AdminAccountSettings } from './AdminAccountSettings';
import { AdminGuildBankPanel } from './AdminGuildBankPanel';
import { AdminSubAdminCodesPanel } from './AdminSubAdminCodesPanel';
import { AdminEmailsPanel } from './AdminEmailsPanel';
import { AdminLawsPanel } from './AdminLawsPanel';
import { useAppPreferences } from '../../contexts/AppPreferencesContext';

interface AdminDashboardProps {
  admin: AdminUser;
  brandingImages: SiteBrandingImages;
  freezeState: FreezeState;
  requestedSection?: { key: 'laws'; nonce: number } | null;
  onFreezeStateChanged: (next: FreezeState) => void;
  onUpdateBrandingImage: (slot: SiteImageSlot, imageDataUrl: string | null) => Promise<string>;
  onAdminUpdated: (admin: AdminUser) => void;
  onLogout: () => void;
}

export function AdminDashboard({
  admin,
  brandingImages,
  freezeState,
  requestedSection = null,
  onFreezeStateChanged,
  onUpdateBrandingImage,
  onAdminUpdated,
  onLogout,
}: AdminDashboardProps) {
  const { t, language, dir, kingdomMetadata } = useAppPreferences();
  const [selectedGlobalKingdom, setSelectedGlobalKingdom] = useState<KingdomId>('elite');
  const [isKingdomModalOpen, setIsKingdomModalOpen] = useState(false);
  const [isFreezeConfirmOpen, setIsFreezeConfirmOpen] = useState(false);
  const [isTogglingFreeze, setIsTogglingFreeze] = useState(false);
  const [freezeError, setFreezeError] = useState<string | null>(null);
  const activeKingdom: KingdomId =
    admin.role === 'kingdom' && admin.assignedKingdom
      ? admin.assignedKingdom
      : selectedGlobalKingdom;

  const [section, setSection] = useState<
    'guilds' | 'guild-bank' | 'royal' | 'codes' | 'account' | 'admin-emails' | 'laws'
  >('guilds');
  const [selectedGuildId, setSelectedGuildId] = useState<string | null>(null);
  const [guildSearch, setGuildSearch] = useState('');

  const [guilds, setGuilds] = useState<Guild[]>([]);
  const [guildRanks, setGuildRanks] = useState<GuildRank[]>([]);
  const [guildCodes, setGuildCodes] = useState<GuildSubAdminCode[]>([]);
  const [isLoadingCodes, setIsLoadingCodes] = useState(true);
  const [codesError, setCodesError] = useState<string | null>(null);
  const [copiedCardGuildId, setCopiedCardGuildId] = useState<string | null>(null);
  const [isLoadingGuilds, setIsLoadingGuilds] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Guild Create/Edit Modal
  const [guildModalMode, setGuildModalMode] = useState<'create' | 'edit' | null>(null);
  const [editingGuild, setEditingGuild] = useState<Guild | null>(null);
  const [guildName, setGuildName] = useState('');
  const [guildDesc, setGuildDesc] = useState('');
  const [guildCreateCode, setGuildCreateCode] = useState('');
  const [guildImageDataUrl, setGuildImageDataUrl] = useState('');
  const [guildRemoveImage, setGuildRemoveImage] = useState(false);
  const [guildModalError, setGuildModalError] = useState<string | null>(null);
  const [isSavingGuild, setIsSavingGuild] = useState(false);

  // Guild Delete Confirmation Modal
  const [deleteGuildTarget, setDeleteGuildTarget] = useState<Guild | null>(null);
  const [isDeletingGuild, setIsDeletingGuild] = useState(false);

  const ForwardChevron = dir === 'rtl' ? ChevronLeft : ChevronRight;
  const activeKingdomDef = kingdomMetadata[activeKingdom];
  const activeKingdomImg =
    brandingImages.kingdomImages[activeKingdom] || activeKingdomDef.defaultBannerUrl;
  const isGlobalRole = admin.role === 'global';
  const isExclusiveEmailOwner =
    admin.email?.trim().toLowerCase() === MAIN_HERO_ADMIN_EMAIL;

  useEffect(() => {
    if (requestedSection?.key === 'laws' && isExclusiveEmailOwner) {
      setSection('laws');
    }
  }, [requestedSection, isExclusiveEmailOwner]);

  const syncGuildCodes = async (
    targetKingdom: KingdomId,
    targetGuilds: Guild[],
    forceRefresh = false,
  ) => {
    if (targetGuilds.length === 0) {
      setGuildCodes([]);
      setCodesError(null);
      setIsLoadingCodes(false);
      return;
    }
    setIsLoadingCodes(true);
    setCodesError(null);
    try {
      const res = await api.ensureGuildSubAdminCodes(targetKingdom, targetGuilds, {
        forceRefresh,
      });
      setGuildCodes(res.codes);
    } catch (err) {
      setCodesError(formatFirestoreUiError(err, language));
    } finally {
      setIsLoadingCodes(false);
    }
  };

  const loadInitial = async (targetKingdom: KingdomId, forceRefresh = false) => {
    setIsLoadingGuilds(true);
    setError(null);
    try {
      const [guildsRes, ranksRes] = await Promise.all([
        api.getGuilds(targetKingdom, { forceRefresh }),
        api.getRanks(),
      ]);
      setGuilds(guildsRes.guilds);
      setGuildRanks(ranksRes.guildRanks);
      if (guildsRes.guilds.length > 0) {
        void syncGuildCodes(targetKingdom, guildsRes.guilds, forceRefresh);
      } else {
        setGuildCodes([]);
        setIsLoadingCodes(false);
      }
    } catch (err) {
      setError(formatFirestoreUiError(err, language));
      setIsLoadingCodes(false);
    } finally {
      setIsLoadingGuilds(false);
    }
  };

  useEffect(() => {
    void loadInitial(activeKingdom);
  }, [activeKingdom]);

  const handleSwitchGlobalKingdom = (nextKingdom: KingdomId) => {
    if (!isGlobalRole || nextKingdom === activeKingdom) return;
    setSelectedGlobalKingdom(nextKingdom);
    setSelectedGuildId(null);
    setGuildSearch('');
    if (section === 'guild-bank') {
      setSection('guilds');
    }
  };

  const handleConfirmActivateFreeze = async () => {
    if (!isGlobalRole) return;
    setFreezeError(null);
    setIsTogglingFreeze(true);
    try {
      const next = await api.setBankFreezeMode(!freezeState.frozen);
      setIsFreezeConfirmOpen(false);
      onFreezeStateChanged(next);
    } catch (err) {
      setFreezeError(formatFirestoreUiError(err, language));
    } finally {
      setIsTogglingFreeze(false);
    }
  };

  const openCreateGuild = () => {
    setGuildModalMode('create');
    setEditingGuild(null);
    setGuildName('');
    setGuildDesc('');
    setGuildCreateCode('');
    setGuildImageDataUrl('');
    setGuildRemoveImage(false);
    setGuildModalError(null);
  };

  const openEditGuild = (guild: Guild) => {
    setGuildModalMode('edit');
    setEditingGuild(guild);
    setGuildName(guild.name);
    setGuildDesc(guild.description);
    setGuildCreateCode('');
    setGuildImageDataUrl('');
    setGuildRemoveImage(false);
    setGuildModalError(null);
  };

  const handleSaveGuild = async (e: FormEvent) => {
    e.preventDefault();
    setGuildModalError(null);

    if (!guildName.trim() || guildName.trim().length < 2) {
      setGuildModalError(t.guildNameError);
      return;
    }

    if (
      guildModalMode === 'create' &&
      guildCreateCode.trim() !== '' &&
      !/^\d{4}$/.test(guildCreateCode.trim())
    ) {
      setGuildModalError(
        language === 'en'
          ? 'Sub-admin code must be 4 digits or left empty.'
          : 'يجب أن يتكون كود المشرف الفرعي من 4 أرقام صحيحة أو يُترك فارغاً.',
      );
      return;
    }

    setIsSavingGuild(true);
    try {
      if (guildModalMode === 'create') {
        const res = await api.createGuild({
          kingdomId: activeKingdom,
          name: guildName.trim(),
          description: guildDesc.trim(),
          imageDataUrl: guildImageDataUrl || undefined,
          subAdminCode: guildCreateCode.trim() || undefined,
        });
        const nextGuilds = sortGuildsAlphabetically([res.guild, ...guilds]);
        setGuilds(nextGuilds);
        setGuildCodes((prev) => {
          const map = new Map(prev.map((c) => [c.guildId, c]));
          map.set(res.codeItem.guildId, res.codeItem);
          return nextGuilds
            .map((g) => map.get(g.id))
            .filter((item): item is GuildSubAdminCode => Boolean(item));
        });
      } else if (guildModalMode === 'edit' && editingGuild) {
        const res = await api.updateGuild(editingGuild.id, {
          name: guildName.trim(),
          description: guildDesc.trim(),
          imageDataUrl: guildImageDataUrl || undefined,
          removeImage: guildRemoveImage,
        });
        const nextGuilds = sortGuildsAlphabetically(
          guilds.map((g) => (g.id === res.guild.id ? res.guild : g)),
        );
        setGuilds(nextGuilds);
        if (editingGuild.name !== res.guild.name) {
          setGuildCodes((prev) =>
            prev.map((c) => (c.guildId === res.guild.id ? { ...c, guildName: res.guild.name } : c)),
          );
        }
      }
      setGuildModalMode(null);
    } catch (err) {
      setGuildModalError(formatFirestoreUiError(err, language));
    } finally {
      setIsSavingGuild(false);
    }
  };

  const handleConfirmDeleteGuild = async () => {
    if (!deleteGuildTarget) return;
    setIsDeletingGuild(true);
    try {
      const deletedId = deleteGuildTarget.id;
      await api.deleteGuild(deletedId);
      setGuilds((prev) => prev.filter((g) => g.id !== deletedId));
      setGuildCodes((prev) => prev.filter((c) => c.guildId !== deletedId));
      if (selectedGuildId === deletedId) {
        setSelectedGuildId(null);
        setSection('guilds');
      }
      setDeleteGuildTarget(null);
    } catch (err) {
      setError(formatFirestoreUiError(err, language));
    } finally {
      setIsDeletingGuild(false);
    }
  };

  const filteredGuilds = useMemo(() => {
    const q = guildSearch.trim().toLowerCase();
    if (!q) return guilds;
    return guilds.filter(
      (g) =>
        g.name.toLowerCase().includes(q) ||
        (g.description && g.description.toLowerCase().includes(q)),
    );
  }, [guilds, guildSearch]);

  const totalMembersCount = guilds.reduce((sum, g) => sum + (g.memberCount || 0), 0);
  const activeCodesCount = guildCodes.filter((c) => c.active).length;

  const navItems: Array<{
    index: string;
    key: 'guilds' | 'royal' | 'codes' | 'account' | 'admin-emails' | 'laws';
    label: string;
    icon: typeof Landmark;
    count?: number;
    isActive: boolean;
  }> = [
    {
      index: '01',
      key: 'guilds',
      label: t.tabGuilds,
      icon: Landmark,
      count: guilds.length,
      isActive: section === 'guilds' || section === 'guild-bank',
    },
    {
      index: '02',
      key: 'royal',
      label: t.tabRoyal,
      icon: Crown,
      isActive: section === 'royal',
    },
    {
      index: '03',
      key: 'codes',
      label: t.tabSubAdminCodes,
      icon: KeyRound,
      count: guildCodes.length,
      isActive: section === 'codes',
    },
    {
      index: '04',
      key: 'account',
      label: t.tabSettings,
      icon: Settings,
      isActive: section === 'account',
    },
    ...(isExclusiveEmailOwner
      ? [
          {
            index: '05',
            key: 'admin-emails' as const,
            label: t.adminEmailsTitle,
            icon: MailPlus,
            isActive: section === 'admin-emails',
          },
          {
            index: '06',
            key: 'laws' as const,
            label: t.lawsManageTab,
            icon: Scale,
            isActive: section === 'laws',
          },
        ]
      : []),
  ];

  return (
    <div className="w-full max-w-[1400px] mx-auto px-4 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Executive Role Masthead Banner */}
      <section className="ui-surface rounded-2xl overflow-hidden">
        <div className="p-5 sm:p-6 bg-[var(--bg-surface-elevated)] flex flex-col xl:flex-row xl:items-center justify-between gap-5">
          {/* Role Emblem & Authority Identity */}
          <div className="flex items-start sm:items-center gap-4 min-w-0">
            {isGlobalRole ? (
              <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-2xl bg-[var(--gold-bg)] border border-[var(--gold-border)] flex items-center justify-center text-[var(--gold-text-strong)] shrink-0">
                <Crown className="w-7 h-7" />
              </div>
            ) : (
              <div className="w-14 h-14 sm:w-16 sm:h-16 rounded-full p-0.5 border-2 border-[var(--border-gold-strong)] bg-[var(--bg-canvas)] shrink-0 overflow-hidden">
                <div className="w-full h-full rounded-full overflow-hidden">
                  <SafeImage
                    src={activeKingdomImg}
                    alt={getKingdomLabel(activeKingdom, language)}
                    fallbackType="guild"
                    className="w-full h-full object-cover object-center"
                  />
                </div>
              </div>
            )}

            <div className="min-w-0 space-y-1">
              <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 text-xs font-bold">
                <span
                  className={
                    isGlobalRole ? 'text-[var(--gold-text)]' : 'text-[var(--text-accent)]'
                  }
                >
                  {isGlobalRole ? t.globalRoleLabel : t.kingdomRoleLabel}
                </span>
                <span className="text-[var(--text-subtle)]" aria-hidden="true">
                  ·
                </span>
                <span className="text-[var(--text-primary)] truncate">{admin.username}</span>
                <span className="text-[var(--text-subtle)] hidden sm:inline" aria-hidden="true">
                  ·
                </span>
                <span dir="ltr" className="font-mono font-normal text-[var(--text-subtle)] truncate hidden sm:inline">
                  {admin.email}
                </span>
              </div>

              <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-[var(--text-primary)] leading-tight">
                {isGlobalRole
                  ? t.centralBankConsoleTitle
                  : `${t.kingdomBankConsoleTitle} ${getKingdomLabel(activeKingdom, language)}`}
              </h1>

              <p className="text-xs sm:text-sm text-[var(--text-muted)] max-w-2xl leading-relaxed">
                {isGlobalRole ? t.centralBankConsoleSubtitle : t.kingdomBankConsoleSubtitle}
              </p>
            </div>
          </div>

          {/* Executive Actions Cluster (Freeze Button Preserved Verbatim) */}
          <div className="flex flex-wrap items-center gap-2.5 shrink-0">
            {isGlobalRole && (
              <button
                type="button"
                onClick={() => {
                  setFreezeError(null);
                  setIsFreezeConfirmOpen(true);
                }}
                className="ui-btn ui-btn-freeze flex-1 lg:flex-initial"
              >
                <Snowflake className="w-4 h-4 text-[var(--freeze-icon)] shrink-0" />
                <span className="truncate">
                  {freezeState.frozen ? t.deactivateFreezeBtn : t.activateFreezeBtn}
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={onLogout}
              className="ui-btn ui-btn-danger flex-1 lg:flex-initial"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span className="truncate">{t.secureLogout}</span>
            </button>
          </div>
        </div>

        {/* Global Kingdom Command Bar OR Kingdom Scope Strip */}
        {isGlobalRole ? (
          <div className="px-5 sm:px-6 py-3.5 border-t border-[var(--border-gold-subtle)] bg-[var(--bg-surface)] flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 text-xs">
              <span className="text-[var(--text-muted)] font-semibold">
                {t.switchActiveKingdomLabel}:
              </span>
              <span className="font-bold text-[var(--text-primary)]">
                {getKingdomLabel(activeKingdom, language)}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2">
              <div className="grid grid-cols-3 sm:inline-flex items-center gap-1.5 p-1 rounded-xl bg-[var(--bg-input)] border border-[var(--border-gold)] flex-1 sm:flex-initial">
                {KINGDOM_IDS.map((kId) => {
                  const k = kingdomMetadata[kId];
                  const isActive = k.id === activeKingdom;
                  const kImg = brandingImages.kingdomImages[k.id] || k.defaultBannerUrl;
                  return (
                    <button
                      key={k.id}
                      type="button"
                      onClick={() => handleSwitchGlobalKingdom(k.id)}
                      className={`inline-flex items-center justify-center gap-2 px-3 py-1.5 rounded-lg text-xs font-bold transition-colors cursor-pointer whitespace-nowrap min-h-[36px] ${
                        isActive
                          ? 'bg-[var(--btn-gold-bg)] text-[var(--btn-gold-text)]'
                          : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                      }`}
                    >
                      <span className="w-5 h-5 rounded-full overflow-hidden shrink-0 border border-[var(--border-gold)] bg-[var(--bg-canvas)]">
                        <SafeImage
                          src={kImg}
                          alt={getKingdomShortName(k.id, language)}
                          fallbackType="guild"
                          className="w-full h-full object-cover object-center"
                        />
                      </span>
                      <span>{getKingdomShortName(k.id, language)}</span>
                    </button>
                  );
                })}
              </div>

              <button
                type="button"
                onClick={() => setIsKingdomModalOpen(true)}
                className="ui-btn ui-btn-secondary shrink-0"
              >
                <Pencil className="w-3.5 h-3.5 shrink-0" />
                <span>{t.editKingdomBtn}</span>
              </button>
            </div>
          </div>
        ) : (
          <div className="px-5 sm:px-6 py-3 border-t border-[var(--border-gold-subtle)] bg-[var(--bg-surface)] flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 text-[var(--text-muted)]">
              <Shield className="w-4 h-4 text-[var(--text-accent)] shrink-0" />
              <span>{t.kingdomAdminScopeBadge}:</span>
              <strong className="text-[var(--text-primary)]">
                {getKingdomLabel(activeKingdom, language)}
              </strong>
            </div>
            <span className="text-[var(--text-subtle)] line-clamp-1">
              {language === 'en' ? activeKingdomDef.taglineEn : activeKingdomDef.taglineAr}
            </span>
          </div>
        )}

        {/* Integrated 4-Cell Executive Telemetry Strip (Real DB Counts Only) */}
        <div className="border-t border-[var(--border-gold-subtle)] grid grid-cols-2 lg:grid-cols-4 divide-y lg:divide-y-0 divide-x rtl:divide-x-reverse divide-[var(--border-gold-subtle)] bg-[var(--bg-surface-alt)]">
          <div className="px-5 py-3.5 flex items-center justify-between gap-3">
            <div className="min-w-0">
              <p className="text-[11px] font-medium text-[var(--text-subtle)] truncate">
                {t.switchActiveKingdomLabel}
              </p>
              <p className="text-sm sm:text-base font-bold text-[var(--text-primary)] truncate mt-0.5">
                {getKingdomShortName(activeKingdom, language)}
              </p>
            </div>
            <div className="w-8 h-8 rounded-full overflow-hidden border border-[var(--gold-border)] shrink-0">
              <SafeImage
                src={activeKingdomImg}
                alt={getKingdomLabel(activeKingdom, language)}
                fallbackType="guild"
                className="w-full h-full object-cover"
              />
            </div>
          </div>

          <div className="px-5 py-3.5">
            <p className="text-[11px] font-medium text-[var(--text-subtle)] truncate">
              {t.tabGuilds}
            </p>
            <p className="text-lg sm:text-xl font-bold font-mono tabular-nums text-[var(--text-primary)] mt-0.5">
              {isLoadingGuilds ? '—' : guilds.length}
            </p>
          </div>

          <div className="px-5 py-3.5">
            <p className="text-[11px] font-medium text-[var(--text-subtle)] truncate">
              {t.guildMembersCount}
            </p>
            <p className="text-lg sm:text-xl font-bold font-mono tabular-nums text-[var(--text-primary)] mt-0.5">
              {isLoadingGuilds ? '—' : totalMembersCount}
            </p>
          </div>

          <div className="px-5 py-3.5">
            <p className="text-[11px] font-medium text-[var(--text-subtle)] truncate">
              {t.codeActive}
            </p>
            <p className="text-lg sm:text-xl font-bold font-mono tabular-nums text-[var(--text-accent)] mt-0.5">
              {isLoadingCodes ? '—' : `${activeCodesCount}/${guildCodes.length || guilds.length}`}
            </p>
          </div>
        </div>
      </section>

      {/* Main Two-Column Executive Shell (Workspace Rail + Dynamic Console Canvas) */}
      <div className="grid grid-cols-1 lg:grid-cols-[280px_minmax(0,1fr)] gap-6 items-start">
        {/* Structured Navigation Rail */}
        <aside className="ui-surface w-full rounded-2xl overflow-hidden lg:sticky lg:top-20">
          <div className="hidden lg:flex items-center justify-between px-4 py-3 border-b border-[var(--border-gold-subtle)] bg-[var(--bg-surface-elevated)]">
            <span className="text-xs font-bold text-[var(--text-muted)]">
              {t.navAdminPanel}
            </span>
            <span className="font-mono text-[11px] font-semibold text-[var(--text-accent)]">
              {getKingdomShortName(activeKingdom, language)}
            </span>
          </div>

          <nav className="p-2 flex lg:flex-col gap-1.5 overflow-x-auto">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setSection(item.key)}
                  className={`flex items-center justify-between gap-2.5 min-h-[44px] px-3.5 py-2.5 rounded-xl text-xs sm:text-sm font-semibold transition-colors cursor-pointer whitespace-nowrap shrink-0 lg:w-full text-start ${
                    item.isActive
                      ? 'bg-[var(--btn-gold-bg)] text-[var(--btn-gold-text)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                  }`}
                >
                  <span className="flex items-center gap-2.5 min-w-0">
                    <span
                      className={`hidden lg:inline font-mono text-[11px] tabular-nums ${
                        item.isActive ? 'opacity-75' : 'text-[var(--text-subtle)]'
                      }`}
                    >
                      {item.index}
                    </span>
                    <Icon className="w-4 h-4 shrink-0" />
                    <span className="truncate">{item.label}</span>
                  </span>

                  {typeof item.count === 'number' && !isLoadingGuilds && (
                    <span
                      className={`hidden lg:inline-block font-mono text-xs tabular-nums ${
                        item.isActive ? 'opacity-90' : 'text-[var(--text-subtle)]'
                      }`}
                    >
                      {item.count}
                    </span>
                  )}
                </button>
              );
            })}
          </nav>
        </aside>

        {/* Main Workspace Canvas */}
        <main className="min-w-0 w-full space-y-5">
          {section === 'guilds' && (
            <div className="space-y-5">
              {/* Section Toolbar: Title + Search Filter + Actions */}
              <div className="ui-surface rounded-2xl p-4 sm:p-5 space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="min-w-0">
                    <h2 className="text-lg sm:text-xl font-bold text-[var(--text-primary)]">
                      {t.guildBanksHeading} {getKingdomLabel(activeKingdom, language)}
                    </h2>
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
                    <button
                      type="button"
                      disabled={isLoadingGuilds}
                      onClick={() => void loadInitial(activeKingdom, true)}
                      className="ui-btn ui-btn-secondary shrink-0"
                    >
                      <RefreshCw className={`w-4 h-4 shrink-0 ${isLoadingGuilds ? 'animate-spin' : ''}`} />
                      <span>{t.refreshDataBtn}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => setSection('codes')}
                      className="ui-btn ui-btn-primary shrink-0 flex-1 sm:flex-initial"
                    >
                      <KeyRound className="w-4 h-4 shrink-0" />
                      <span>{t.tabSubAdminCodes}</span>
                    </button>

                    <button
                      type="button"
                      onClick={openCreateGuild}
                      className="ui-btn ui-btn-gold shrink-0 flex-1 sm:flex-initial"
                    >
                      <Plus className="w-4 h-4 shrink-0" />
                      <span>{t.addNewGuild}</span>
                    </button>
                  </div>
                </div>

                {guilds.length > 0 && (
                  <div className="relative">
                    <Search className="w-4 h-4 text-[var(--text-subtle)] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      inputMode="search"
                      value={guildSearch}
                      onChange={(e) => setGuildSearch(e.target.value)}
                      placeholder={t.searchGuildsAdminPlaceholder}
                      className="ui-input min-h-[44px] ps-10 pe-10 py-2.5 text-sm"
                    />
                    {guildSearch && (
                      <button
                        type="button"
                        onClick={() => setGuildSearch('')}
                        aria-label={t.clearSearchAria}
                        className="absolute end-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-md flex items-center justify-center text-[var(--text-subtle)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                      >
                        <X className="w-4 h-4" />
                      </button>
                    )}
                  </div>
                )}
              </div>

              {error && (
                <div className="p-4 rounded-xl bg-[var(--alert-error-bg)] border border-[var(--alert-error-border)] text-[var(--alert-error-text)] text-sm">
                  {error}
                </div>
              )}

              {codesError && (
                <div className="p-3.5 rounded-xl bg-[var(--alert-error-bg)] border border-[var(--alert-error-border)] text-[var(--alert-error-text)] text-xs sm:text-sm flex flex-wrap items-center justify-between gap-2">
                  <span>{codesError}</span>
                  <button
                    type="button"
                    onClick={() => syncGuildCodes(activeKingdom, guilds)}
                    className="ui-btn ui-btn-sm ui-btn-danger"
                  >
                    {t.retry}
                  </button>
                </div>
              )}

              {isLoadingGuilds ? (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {[1, 2, 3, 4].map((n) => (
                    <div
                      key={n}
                      className="h-52 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-gold-subtle)] animate-pulse"
                    />
                  ))}
                </div>
              ) : guilds.length === 0 ? (
                <div className="ui-surface p-12 rounded-2xl text-center space-y-3">
                  <div className="w-12 h-12 rounded-xl bg-[var(--bg-gold-soft)] border border-[var(--border-gold)] flex items-center justify-center text-[var(--text-accent)] mx-auto">
                    <Landmark className="w-5 h-5" />
                  </div>
                  <h3 className="text-lg font-bold text-[var(--text-primary)]">
                    {t.noGuildsAdminTitle}
                  </h3>
                  <p className="text-sm text-[var(--text-subtle)] max-w-md mx-auto">
                    {t.noGuildsAdminDesc}
                  </p>
                  <button
                    type="button"
                    onClick={openCreateGuild}
                    className="ui-btn ui-btn-gold mt-2"
                  >
                    <Plus className="w-4 h-4 shrink-0" />
                    <span>{t.createFirstGuild}</span>
                  </button>
                </div>
              ) : filteredGuilds.length === 0 ? (
                <div className="ui-surface p-10 rounded-2xl text-center space-y-2">
                  <p className="text-base font-bold text-[var(--text-primary)]">
                    {t.noSearchMatches}
                  </p>
                  <p className="text-xs text-[var(--text-subtle)]">{t.tryAnotherGuild}</p>
                </div>
              ) : (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {filteredGuilds.map((guild) => {
                    const codeEntry = guildCodes.find((c) => c.guildId === guild.id);
                    const isCardCopied = copiedCardGuildId === guild.id;

                    return (
                      <article
                        key={guild.id}
                        className="ui-surface rounded-2xl overflow-hidden flex flex-col justify-between hover:border-[var(--border-gold-strong)] transition-colors"
                      >
                        <div className="p-5 space-y-4">
                          <div className="flex items-start justify-between gap-3">
                            <div className="flex items-center gap-3.5 min-w-0">
                              <div className="p-0.5 rounded-full border-2 border-[var(--gold-border)] shrink-0">
                                <GuildCrestAvatar
                                  name={guild.name}
                                  imageUrl={guild.imageUrl || activeKingdomDef.defaultBannerUrl}
                                  sizeClass="w-14 h-14 sm:w-16 sm:h-16"
                                />
                              </div>

                              <div className="min-w-0 space-y-1">
                                <h3 className="text-lg font-bold text-[var(--text-primary)] truncate">
                                  {guild.name}
                                </h3>
                                {guild.description ? (
                                  <p className="text-xs text-[var(--text-muted)] line-clamp-1 leading-relaxed">
                                    {guild.description}
                                  </p>
                                ) : (
                                  <p className="text-xs text-[var(--text-subtle)]">
                                    {getKingdomLabel(activeKingdom, language)}
                                  </p>
                                )}
                              </div>
                            </div>

                            {codeEntry && (
                              <button
                                type="button"
                                onClick={async () => {
                                  try {
                                    await navigator.clipboard.writeText(
                                      `${guild.name} : ${codeEntry.code}`,
                                    );
                                    setCopiedCardGuildId(guild.id);
                                    setTimeout(
                                      () =>
                                        setCopiedCardGuildId((prev) =>
                                          prev === guild.id ? null : prev,
                                        ),
                                      1600,
                                    );
                                  } catch {
                                    // ignore
                                  }
                                }}
                                title={isCardCopied ? t.copiedCode : t.copyCodeBtn}
                                className="inline-flex items-center gap-1.5 min-h-[38px] px-3 py-1.5 rounded-lg ui-balance-box hover:opacity-90 active:scale-[0.98] text-xs cursor-pointer shrink-0 transition-all"
                              >
                                <KeyRound className="w-3.5 h-3.5 shrink-0" />
                                <span
                                  dir="ltr"
                                  className="font-mono font-bold tracking-[0.16em] tabular-nums"
                                >
                                  {codeEntry.code}
                                </span>
                                {isCardCopied ? (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-bold text-[var(--alert-success-icon)]">
                                    <Check className="w-3.5 h-3.5 shrink-0" />
                                    <span>{t.copiedCode}</span>
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-1 text-[11px] font-semibold opacity-85">
                                    <Copy className="w-3 h-3 shrink-0" />
                                    <span className="hidden sm:inline">{t.copyCodeBtn}</span>
                                  </span>
                                )}
                              </button>
                            )}
                          </div>

                          {/* Clean Hairline Metadata Ledger */}
                          <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-[var(--border-gold-subtle)] text-xs">
                            <span className="text-[var(--text-muted)] tabular-nums">
                              {t.guildMembersCount}:{' '}
                              <strong className="font-mono text-sm text-[var(--text-primary)]">
                                {guild.memberCount}
                              </strong>
                            </span>

                            {codeEntry && (
                              <span
                                className={`inline-flex items-center gap-1 font-semibold ${
                                  codeEntry.active
                                    ? 'text-[var(--alert-success-icon)]'
                                    : 'text-[var(--text-negative)]'
                                }`}
                              >
                                {codeEntry.active ? (
                                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                                ) : (
                                  <PauseCircle className="w-3.5 h-3.5 shrink-0" />
                                )}
                                <span>{codeEntry.active ? t.codeActive : t.codePaused}</span>
                              </span>
                            )}
                          </div>
                        </div>

                        <div className="px-5 py-3.5 bg-[var(--bg-surface-alt)] border-t border-[var(--border-gold-subtle)] flex flex-wrap items-center justify-between gap-2">
                          <button
                            type="button"
                            onClick={() => {
                              setSelectedGuildId(guild.id);
                              setSection('guild-bank');
                            }}
                            className="ui-btn ui-btn-sm ui-btn-gold flex-1"
                          >
                            <span>{t.manageBank}</span>
                            <ForwardChevron className="w-4 h-4 shrink-0" />
                          </button>

                          <button
                            type="button"
                            onClick={() => openEditGuild(guild)}
                            aria-label={`${t.editDataBtn} ${guild.name}`}
                            className="ui-btn ui-btn-sm ui-btn-secondary"
                          >
                            <Pencil className="w-3.5 h-3.5 shrink-0" />
                            <span>{t.editDataBtn}</span>
                          </button>

                          <button
                            type="button"
                            onClick={() => setDeleteGuildTarget(guild)}
                            aria-label={`${t.delete} ${guild.name}`}
                            className="ui-btn ui-btn-sm ui-btn-danger"
                          >
                            <Trash2 className="w-3.5 h-3.5 shrink-0" />
                            <span>{t.delete}</span>
                          </button>
                        </div>
                      </article>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {section === 'guild-bank' && selectedGuildId !== null && (
            <AdminGuildBankPanel
              guildId={selectedGuildId}
              guildRanks={guildRanks}
              onBackToGuilds={() => setSection('guilds')}
              onGuildUpdated={(updatedGuild) => {
                setGuilds((prev) =>
                  sortGuildsAlphabetically(
                    prev.map((g) => (g.id === updatedGuild.id ? updatedGuild : g)),
                  ),
                );
              }}
            />
          )}

          {section === 'royal' && (
            <AdminRoyalMembersPanel
              kingdomId={activeKingdom}
              canManageImperial={isGlobalRole}
            />
          )}

          {section === 'codes' && (
            <AdminSubAdminCodesPanel
              codes={guildCodes}
              isLoading={isLoadingCodes}
              syncError={codesError}
              onRetrySync={() => syncGuildCodes(activeKingdom, guilds, true)}
              onCodeUpdated={(updated) => {
                setGuildCodes((prev) =>
                  prev.map((c) => (c.guildId === updated.guildId ? updated : c)),
                );
              }}
            />
          )}

          {section === 'account' && (
            <AdminAccountSettings
              admin={admin}
              brandingImages={brandingImages}
              onUpdateBrandingImage={onUpdateBrandingImage}
              onAdminUpdated={onAdminUpdated}
              onLogout={onLogout}
            />
          )}

          {section === 'admin-emails' && isExclusiveEmailOwner && <AdminEmailsPanel />}

          {section === 'laws' && isExclusiveEmailOwner && <AdminLawsPanel />}
        </main>
      </div>

      {/* Modal: Create / Edit Guild */}
      <ModalShell
        isOpen={Boolean(guildModalMode)}
        onClose={() => !isSavingGuild && setGuildModalMode(null)}
        title={guildModalMode === 'create' ? t.createGuildTitle : t.editGuildTitle}
        icon={<Landmark className="w-4 h-4" />}
        disableClose={isSavingGuild}
      >
        {guildModalError && (
          <div className="p-3 rounded-lg bg-[var(--alert-error-bg)] border border-[var(--alert-error-border)] text-[var(--alert-error-text)] text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-[var(--alert-error-icon)] shrink-0" />
            <span>{guildModalError}</span>
          </div>
        )}

        <form onSubmit={handleSaveGuild} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-[var(--text-body)] mb-1.5">
              {t.guildNameLabel}
            </label>
            <input
              type="text"
              value={guildName}
              onChange={(e) => setGuildName(e.target.value)}
              placeholder={t.guildNamePlaceholder}
              className="ui-input px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[var(--text-body)] mb-1.5">
              {t.guildDescLabel}
            </label>
            <textarea
              rows={2}
              value={guildDesc}
              onChange={(e) => setGuildDesc(e.target.value)}
              placeholder={t.guildDescPlaceholder}
              className="ui-input px-3.5 py-2.5 text-sm"
            />
          </div>

          {guildModalMode === 'create' && (
            <div>
              <label className="block text-sm font-medium text-[var(--text-body)] mb-1.5">
                {t.guildCreateCodeLabel}
              </label>
              <input
                type="text"
                inputMode="numeric"
                maxLength={4}
                value={guildCreateCode}
                onChange={(e) => {
                  const digits = e.target.value.replace(/\D/g, '').slice(0, 4);
                  setGuildCreateCode(digits);
                }}
                placeholder={t.subAdminCodePlaceholder}
                dir="ltr"
                className="ui-input px-3.5 py-2.5 text-sm font-mono font-bold tracking-[0.35em] text-[var(--text-gold)]"
              />
              <p className="text-[11px] text-[var(--text-subtle)] mt-1">
                {t.guildCreateCodeHint}
              </p>
            </div>
          )}

          <ImagePickerField
            label={t.guildImageLabel}
            currentImageUrl={editingGuild?.imageUrl ?? null}
            pendingDataUrl={guildImageDataUrl}
            removeRequested={guildRemoveImage}
            onSelectDataUrl={(dataUrl) => {
              setGuildImageDataUrl(dataUrl);
              setGuildRemoveImage(false);
            }}
            onRequestRemove={() => {
              setGuildImageDataUrl('');
              setGuildRemoveImage(true);
            }}
            fallbackType="guild"
          />

          <div className="flex items-center gap-3 pt-2 border-t border-[var(--border-gold-subtle)]">
            <button
              type="submit"
              disabled={isSavingGuild}
              className="ui-btn ui-btn-gold flex-1"
            >
              {isSavingGuild
                ? t.saving
                : guildModalMode === 'create'
                  ? t.createGuildBtn
                  : t.saveChanges}
            </button>
            <button
              type="button"
              disabled={isSavingGuild}
              onClick={() => setGuildModalMode(null)}
              className="ui-btn ui-btn-secondary"
            >
              {t.cancel}
            </button>
          </div>
        </form>
      </ModalShell>

      {/* Modal: Delete Guild Confirmation */}
      <ModalShell
        isOpen={Boolean(deleteGuildTarget)}
        onClose={() => !isDeletingGuild && setDeleteGuildTarget(null)}
        title={t.deleteGuildTitle}
        maxWidthClass="max-w-sm"
        dangerBorder
        disableClose={isDeletingGuild}
      >
        {deleteGuildTarget && (
          <div className="space-y-4">
            <p className="text-sm text-[var(--text-muted)] leading-relaxed">
              {t.deleteGuildConfirmPrefix}{' '}
              <strong className="text-[var(--text-primary)]">{deleteGuildTarget.name}</strong>
              {t.deleteGuildConfirmSuffix}
            </p>
            <div className="flex items-center gap-3 pt-2 border-t border-[var(--border-gold-subtle)]">
              <button
                type="button"
                disabled={isDeletingGuild}
                onClick={handleConfirmDeleteGuild}
                className="ui-btn ui-btn-danger-solid flex-1"
              >
                {isDeletingGuild ? t.deleting : t.confirmDelete}
              </button>
              <button
                type="button"
                disabled={isDeletingGuild}
                onClick={() => setDeleteGuildTarget(null)}
                className="ui-btn ui-btn-secondary"
              >
                {t.cancel}
              </button>
            </div>
          </div>
        )}
      </ModalShell>

      {isGlobalRole && (
        <KingdomEditModal
          kingdomId={activeKingdom}
          isOpen={isKingdomModalOpen}
          onClose={() => setIsKingdomModalOpen(false)}
        />
      )}

      {/* Modal: Confirm Activating Freeze Mode */}
      <ModalShell
        isOpen={Boolean(isGlobalRole && isFreezeConfirmOpen)}
        onClose={() => !isTogglingFreeze && setIsFreezeConfirmOpen(false)}
        title={t.freezeConfirmActivateTitle}
        icon={<Snowflake className="w-4 h-4" />}
        disableClose={isTogglingFreeze}
      >
        <div className="space-y-4">
          <p className="text-sm text-[var(--text-muted)] leading-relaxed">
            {t.freezeConfirmActivateDesc}
          </p>
          {freezeError && (
            <div className="p-3 rounded-lg bg-[var(--alert-error-bg)] border border-[var(--alert-error-border)] text-[var(--alert-error-text)] text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-[var(--alert-error-icon)] shrink-0" />
              <span>{freezeError}</span>
            </div>
          )}
          <div className="flex items-center gap-3 pt-2 border-t border-[var(--border-gold-subtle)]">
            <button
              type="button"
              disabled={isTogglingFreeze}
              onClick={handleConfirmActivateFreeze}
              className="ui-btn ui-btn-gold flex-1"
            >
              {isTogglingFreeze ? t.activatingFreeze : t.activateFreezeBtn}
            </button>
            <button
              type="button"
              disabled={isTogglingFreeze}
              onClick={() => setIsFreezeConfirmOpen(false)}
              className="ui-btn ui-btn-secondary"
            >
              {t.cancel}
            </button>
          </div>
        </div>
      </ModalShell>
    </div>
  );
}
