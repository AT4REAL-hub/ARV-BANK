import { useEffect, useMemo, useState, type FormEvent } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  UserPlus,
  Pencil,
  Trash2,
  Wallet,
  Crown,
  Shield,
  Users,
  User,
  Search,
  AlertCircle,
  RefreshCw,
  X,
} from 'lucide-react';
import { api } from '../../api';
import { formatFirestoreUiError } from '../../firebase';
import {
  getLocalizedGuildRankTitle,
  getLocalizedKingdomRankTitle,
  getRoyalRankTier,
} from '../../ranks';
import type {
  Guild,
  GuildMember,
  GuildRank,
  RoyalMember,
  SubAdminSession,
} from '../../types';
import { getKingdomDefinition, getKingdomLabel } from '../../kingdoms';
import { GuildCrestAvatar, SafeImage } from '../RoyalVisuals';
import { ImagePickerField } from '../ImagePickerField';
import { ModalShell } from '../ui/ModalShell';
import { useAppPreferences } from '../../contexts/AppPreferencesContext';
import { formatLimitedBalance } from '../../formatters';

interface AdminGuildBankPanelProps {
  guildId: string;
  guildRanks: GuildRank[];
  subAdminSession?: SubAdminSession | null;
  onBackToGuilds: () => void;
  onGuildUpdated?: (guild: Guild) => void;
}

export function AdminGuildBankPanel({
  guildId,
  guildRanks,
  subAdminSession,
  onBackToGuilds,
  onGuildUpdated,
}: AdminGuildBankPanelProps) {
  const { t, language, dir } = useAppPreferences();
  const isSubAdmin = Boolean(subAdminSession && subAdminSession.guildId === guildId);
  const [guild, setGuild] = useState<Guild | null>(null);
  const [guildMembers, setGuildMembers] = useState<GuildMember[]>([]);
  const [royalMembers, setRoyalMembers] = useState<RoyalMember[]>([]);
  const [activeTab, setActiveTab] = useState<'members' | 'royal'>('members');
  const [memberTierFilter, setMemberTierFilter] = useState<'all' | 'officers' | 'unranked'>('all');
  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [error, setError] = useState<string | null>(null);

  // Add / Edit Member Modal State
  const [memberModalMode, setMemberModalMode] = useState<'create' | 'edit' | null>(null);
  const [editingMember, setEditingMember] = useState<GuildMember | null>(null);
  const [memberName, setMemberName] = useState('');
  const [memberRankKey, setMemberRankKey] = useState('member');
  const [memberBalanceInput, setMemberBalanceInput] = useState('0');
  const [memberNotes, setMemberNotes] = useState('');
  const [memberImageDataUrl, setMemberImageDataUrl] = useState('');
  const [memberRemoveImage, setMemberRemoveImage] = useState(false);
  const [memberModalError, setMemberModalError] = useState<string | null>(null);
  const [isSavingMember, setIsSavingMember] = useState(false);

  // Balance Operation Modal State
  const [balanceTarget, setBalanceTarget] = useState<GuildMember | null>(null);
  const [balanceAction, setBalanceAction] = useState<'deposit' | 'withdraw' | 'set'>('deposit');
  const [balanceAmount, setBalanceAmount] = useState('');
  const [balanceError, setBalanceError] = useState<string | null>(null);
  const [isAdjustingBalance, setIsAdjustingBalance] = useState(false);

  // Delete Confirmation Modal State
  const [deleteTarget, setDeleteTarget] = useState<GuildMember | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);

  const BackArrow = dir === 'rtl' ? ArrowRight : ArrowLeft;

  const sortMembersList = (list: GuildMember[]) =>
    [...list].sort(
      (a, b) =>
        a.rankOrder - b.rankOrder ||
        a.name.localeCompare(b.name, 'ar', { sensitivity: 'base', numeric: true }),
    );

  const loadData = async (forceRefresh = false) => {
    if (!forceRefresh) setIsLoading(true);
    else setIsRefreshing(true);
    setError(null);
    try {
      const detail = await api.getGuildDetail(guildId, { forceRefresh });
      setGuild(detail.guild);
      setRoyalMembers(detail.royalMembers);
      setGuildMembers(detail.guildMembers);
      onGuildUpdated?.(detail.guild);
    } catch (err) {
      setError(formatFirestoreUiError(err, language));
    } finally {
      setIsLoading(false);
      setIsRefreshing(false);
    }
  };

  useEffect(() => {
    void loadData(false);
  }, [guildId, isSubAdmin]);

  const handleManualRefresh = async () => {
    await loadData(true);
  };

  const selectedRankDef = guildRanks.find((r) => r.key === memberRankKey);
  const isSelectedRankInfinite = selectedRankDef?.isInfinite ?? false;

  const openCreateMemberModal = () => {
    setMemberModalMode('create');
    setEditingMember(null);
    setMemberName('');
    setMemberRankKey(guildRanks[guildRanks.length - 1]?.key || 'member');
    setMemberBalanceInput('0');
    setMemberNotes('');
    setMemberImageDataUrl('');
    setMemberRemoveImage(false);
    setMemberModalError(null);
  };

  const openEditMemberModal = (member: GuildMember) => {
    setMemberModalMode('edit');
    setEditingMember(member);
    setMemberName(member.name);
    setMemberRankKey(member.rankKey);
    setMemberBalanceInput(member.isInfinite ? '0' : String(member.balance ?? 0));
    setMemberNotes(member.notes);
    setMemberImageDataUrl('');
    setMemberRemoveImage(false);
    setMemberModalError(null);
  };

  const handleSaveMember = async (e: FormEvent) => {
    e.preventDefault();
    setMemberModalError(null);

    if (!memberName.trim() || memberName.trim().length < 2) {
      setMemberModalError(t.memberNameError);
      return;
    }

    let numericBalance: number | null = null;
    if (!isSelectedRankInfinite) {
      if (!/^-?\d+$/.test(memberBalanceInput.trim())) {
        setMemberModalError(t.balanceIntError);
        return;
      }
      numericBalance = Number(memberBalanceInput.trim());
    }

    setIsSavingMember(true);
    try {
      if (memberModalMode === 'create') {
        const res = await api.createGuildMember(
          guildId,
          {
            name: memberName.trim(),
            rankKey: memberRankKey,
            balance: numericBalance,
            notes: memberNotes.trim(),
            imageDataUrl: memberImageDataUrl || undefined,
          },
          subAdminSession,
        );
        setGuildMembers((prev) => sortMembersList([...prev, res.member]));
        if (guild) {
          const updatedGuild: Guild = {
            ...guild,
            memberCount: guild.memberCount + 1,
          };
          setGuild(updatedGuild);
          onGuildUpdated?.(updatedGuild);
        }
      } else if (memberModalMode === 'edit' && editingMember) {
        const res = await api.updateGuildMember(
          guildId,
          editingMember.id,
          {
            name: memberName.trim(),
            rankKey: memberRankKey,
            balance: numericBalance,
            notes: memberNotes.trim(),
            imageDataUrl: memberImageDataUrl || undefined,
            removeImage: memberRemoveImage,
          },
          subAdminSession,
        );
        setGuildMembers((prev) =>
          sortMembersList(prev.map((m) => (m.id === res.member.id ? res.member : m))),
        );
      }
      setMemberModalMode(null);
    } catch (err) {
      setMemberModalError(formatFirestoreUiError(err, language));
    } finally {
      setIsSavingMember(false);
    }
  };

  const openBalanceModal = (member: GuildMember) => {
    setBalanceTarget(member);
    setBalanceAction('deposit');
    setBalanceAmount('');
    setBalanceError(null);
  };

  const computePreviewNumericBalance = (): number => {
    if (!balanceTarget || balanceTarget.isInfinite) return 0;
    const current = balanceTarget.balance ?? 0;
    const raw = balanceAmount.trim();
    const isValid = balanceAction === 'set' ? /^-?\d+$/.test(raw) : /^\d+$/.test(raw);
    if (!isValid) return current;
    const amt = Number(raw);
    if (balanceAction === 'deposit') return current + amt;
    if (balanceAction === 'withdraw') return current - amt;
    return amt;
  };

  const computePreviewBalance = (): string => {
    if (!balanceTarget || balanceTarget.isInfinite) return t.infiniteSymbol;
    return formatLimitedBalance(computePreviewNumericBalance());
  };

  const handleAdjustBalance = async (e: FormEvent) => {
    e.preventDefault();
    if (!balanceTarget) return;
    setBalanceError(null);

    const isValidAmount =
      balanceAction === 'set'
        ? /^-?\d+$/.test(balanceAmount.trim())
        : /^\d+$/.test(balanceAmount.trim());

    if (!isValidAmount) {
      setBalanceError(t.amountValidError);
      return;
    }

    const amount = Number(balanceAmount.trim());
    if ((balanceAction === 'deposit' || balanceAction === 'withdraw') && amount <= 0) {
      setBalanceError(t.amountPositiveError);
      return;
    }

    setIsAdjustingBalance(true);
    try {
      const res = await api.adjustMemberBalance(
        guildId,
        balanceTarget.id,
        {
          action: balanceAction,
          amount,
        },
        subAdminSession,
      );
      setGuildMembers((prev) =>
        sortMembersList(prev.map((m) => (m.id === res.member.id ? res.member : m))),
      );
      setBalanceTarget(null);
    } catch (err) {
      setBalanceError(formatFirestoreUiError(err, language));
    } finally {
      setIsAdjustingBalance(false);
    }
  };

  const handleConfirmDeleteMember = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    try {
      const deletedId = deleteTarget.id;
      await api.deleteGuildMember(guildId, deletedId, subAdminSession);
      setGuildMembers((prev) => prev.filter((m) => m.id !== deletedId));
      if (guild) {
        const updatedGuild: Guild = {
          ...guild,
          memberCount: Math.max(0, guild.memberCount - 1),
        };
        setGuild(updatedGuild);
        onGuildUpdated?.(updatedGuild);
      }
      setDeleteTarget(null);
    } catch (err) {
      setError(formatFirestoreUiError(err, language));
    } finally {
      setIsDeleting(false);
    }
  };

  const query = search.trim().toLowerCase();
  const filteredMembers = useMemo(() => {
    return guildMembers.filter((m) => {
      if (memberTierFilter === 'officers' && m.rankKey === 'member') return false;
      if (memberTierFilter === 'unranked' && m.rankKey !== 'member') return false;
      if (!query) return true;
      const localizedRank = getLocalizedGuildRankTitle(m.rankKey, m.rankTitle, language);
      return (
        m.name.toLowerCase().includes(query) ||
        m.rankTitle.toLowerCase().includes(query) ||
        localizedRank.toLowerCase().includes(query)
      );
    });
  }, [guildMembers, memberTierFilter, query, language]);

  const administrativeMembers = useMemo(
    () => filteredMembers.filter((m) => m.rankKey !== 'member'),
    [filteredMembers],
  );
  const unrankedMembers = useMemo(
    () => filteredMembers.filter((m) => m.rankKey === 'member'),
    [filteredMembers],
  );

  const totalOfficersCount = useMemo(
    () => guildMembers.filter((m) => m.rankKey !== 'member').length,
    [guildMembers],
  );

  const imperialSupremeMembers = useMemo(
    () => royalMembers.filter((rm) => getRoyalRankTier(rm.rankOrder) === 'imperial_supreme'),
    [royalMembers],
  );
  const supremeMembers = useMemo(
    () => royalMembers.filter((rm) => getRoyalRankTier(rm.rankOrder) === 'supreme'),
    [royalMembers],
  );

  if (isLoading) {
    return (
      <div className="space-y-4 animate-pulse">
        <div className="h-36 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-gold-subtle)]" />
        <div className="h-64 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-gold-subtle)]" />
      </div>
    );
  }

  if (error || !guild) {
    return (
      <div className="ui-surface p-8 rounded-2xl border-[var(--alert-error-border)] text-center space-y-3">
        <p className="text-sm text-[var(--alert-error-text)]">{error || t.loadGuildError}</p>
        {!isSubAdmin && (
          <button
            type="button"
            onClick={onBackToGuilds}
            className="ui-btn ui-btn-gold"
          >
            <BackArrow className="w-4 h-4 shrink-0" />
            <span>{t.backToGuildsBtn}</span>
          </button>
        )}
      </div>
    );
  }

  const renderAdminRankBadge = (member: GuildMember, showRankTitle: boolean) => {
    if (!showRankTitle) {
      return (
        <span className="text-xs font-medium text-[var(--text-subtle)]">{t.unrankedLabel}</span>
      );
    }
    const label = getLocalizedGuildRankTitle(member.rankKey, member.rankTitle, language);
    const isAdmiral = member.rankKey === 'admiral';
    return (
      <span
        className={`inline-flex items-center gap-1.5 text-xs font-bold whitespace-nowrap ${
          isAdmiral ? 'text-[var(--gold-text-strong)]' : 'text-[var(--text-accent)]'
        }`}
      >
        {isAdmiral ? (
          <Crown className="w-3.5 h-3.5 shrink-0" />
        ) : (
          <Shield className="w-3.5 h-3.5 shrink-0 opacity-80" />
        )}
        <span>{label}</span>
      </span>
    );
  };

  const renderAdminBalanceBox = (member: GuildMember) => {
    if (member.isInfinite) {
      return (
        <span className="ui-balance-box rounded-lg px-3 py-1.5 font-mono font-bold text-sm sm:text-base tabular-nums inline-flex items-center justify-center min-w-[74px]">
          {t.infiniteSymbol}
        </span>
      );
    }
    const raw = member.balance ?? 0;
    const isNegative = raw < 0;
    return (
      <span
        dir="ltr"
        title={raw.toLocaleString('en-US')}
        className={`rounded-lg px-3 py-1.5 font-mono font-bold text-xs sm:text-sm tabular-nums inline-flex items-center justify-center min-w-[74px] ${
          isNegative
            ? 'bg-[var(--bg-negative-soft)] border border-[var(--alert-error-border)] text-[var(--text-negative)]'
            : 'ui-balance-box'
        }`}
      >
        {formatLimitedBalance(raw)}
      </span>
    );
  };

  const renderAdminMembersTable = (items: GuildMember[], showRankTitle: boolean) => (
    <>
      {/* Mobile Ledger Cards */}
      <div className="md:hidden space-y-3">
        {items.map((member) => (
          <div key={member.id} className="ui-surface rounded-2xl p-4 space-y-3">
            <div className="flex items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0 flex-1">
                <div className="w-11 h-11 rounded-full overflow-hidden shrink-0 border border-[var(--border-gold)] bg-[var(--bg-input)]">
                  <SafeImage src={member.imageUrl} alt={member.name} fallbackType="member" />
                </div>
                <div className="min-w-0 space-y-1">
                  <div className="text-sm font-bold text-[var(--text-primary)] truncate">
                    {member.name}
                  </div>
                  <div>{renderAdminRankBadge(member, showRankTitle)}</div>
                  {member.notes && (
                    <div className="text-[11px] text-[var(--text-subtle)] truncate">
                      {member.notes}
                    </div>
                  )}
                </div>
              </div>
              <div className="shrink-0">{renderAdminBalanceBox(member)}</div>
            </div>

            <div className="pt-2.5 border-t border-[var(--border-gold-subtle)] flex flex-wrap items-center justify-end gap-2">
              {!member.isInfinite && (
                <button
                  type="button"
                  onClick={() => openBalanceModal(member)}
                  className="ui-btn ui-btn-sm ui-btn-primary flex-1"
                >
                  <Wallet className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.balanceAdjustBtn}</span>
                </button>
              )}
              <button
                type="button"
                onClick={() => openEditMemberModal(member)}
                aria-label={t.editDataBtn}
                className="ui-btn ui-btn-sm ui-btn-secondary"
              >
                <Pencil className="w-3.5 h-3.5 shrink-0" />
                <span>{t.editDataBtn}</span>
              </button>
              <button
                type="button"
                onClick={() => setDeleteTarget(member)}
                aria-label={t.delete}
                className="ui-btn ui-btn-sm ui-btn-danger"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                <span>{t.delete}</span>
              </button>
            </div>
          </div>
        ))}
      </div>

      {/* Desktop Ledger Table */}
      <div className="hidden md:block ui-surface w-full overflow-x-auto rounded-2xl">
        <table className="w-full text-start border-collapse">
          <thead>
            <tr className="border-b border-[var(--border-gold-subtle)] text-xs text-[var(--text-muted)] bg-[var(--bg-surface-alt)]">
              <th className="py-3.5 px-5 font-semibold text-start">{t.colMember}</th>
              <th className="py-3.5 px-5 font-semibold text-start">{t.colRank}</th>
              <th className="py-3.5 px-5 font-semibold text-start">{t.colBalance}</th>
              <th className="py-3.5 px-5 font-semibold text-end">{t.colActions}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-gold-subtle)] text-sm">
            {items.map((member) => (
              <tr key={member.id} className="hover:bg-[var(--bg-hover)] transition-colors">
                <td className="py-4 px-5">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-full overflow-hidden shrink-0 border border-[var(--border-gold)] bg-[var(--bg-input)]">
                      <SafeImage src={member.imageUrl} alt={member.name} fallbackType="member" />
                    </div>
                    <div className="min-w-0">
                      <div className="font-bold text-[var(--text-primary)] truncate">
                        {member.name}
                      </div>
                      {member.notes && (
                        <div className="text-[11px] text-[var(--text-subtle)] truncate">
                          {member.notes}
                        </div>
                      )}
                    </div>
                  </div>
                </td>
                <td className="py-4 px-5 whitespace-nowrap">
                  {renderAdminRankBadge(member, showRankTitle)}
                </td>
                <td className="py-4 px-5 whitespace-nowrap">
                  {renderAdminBalanceBox(member)}
                </td>
                <td className="py-4 px-5">
                  <div className="flex items-center justify-end gap-2">
                    {!member.isInfinite && (
                      <button
                        type="button"
                        onClick={() => openBalanceModal(member)}
                        className="ui-btn ui-btn-sm ui-btn-primary"
                      >
                        <Wallet className="w-3.5 h-3.5 shrink-0" />
                        <span>{t.balanceAdjustBtn}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      onClick={() => openEditMemberModal(member)}
                      aria-label={t.editDataBtn}
                      className="ui-btn ui-btn-sm ui-btn-secondary"
                    >
                      <Pencil className="w-3.5 h-3.5 shrink-0" />
                      <span>{t.editDataBtn}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(member)}
                      aria-label={t.delete}
                      className="ui-btn ui-btn-sm ui-btn-danger"
                    >
                      <Trash2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{t.delete}</span>
                    </button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );

  const renderRoyalCards = (items: RoyalMember[], isImperial: boolean) => (
    <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3.5">
      {items.map((rm) => (
        <div
          key={rm.id}
          className={`ui-surface p-4 rounded-2xl flex items-center justify-between gap-3 min-w-0 ${
            isImperial ? 'border-[var(--gold-border)]' : ''
          }`}
        >
          <div className="flex items-center gap-3 min-w-0 flex-1">
            <div
              className={`w-12 h-12 rounded-full p-0.5 overflow-hidden shrink-0 border-2 ${
                isImperial ? 'border-[var(--gold-border)]' : 'border-[var(--border-gold-strong)]'
              } bg-[var(--bg-canvas)]`}
            >
              <div className="w-full h-full rounded-full overflow-hidden">
                <SafeImage
                  src={rm.imageUrl}
                  alt={rm.displayName}
                  fallbackType="royal"
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
            <div className="min-w-0 flex-1 space-y-0.5">
              <div
                className={`flex items-center gap-1 text-[11px] font-bold truncate ${
                  isImperial ? 'text-[var(--gold-text-strong)]' : 'text-[var(--text-accent)]'
                }`}
              >
                {isImperial && <Crown className="w-3 h-3 shrink-0" />}
                <span className="truncate">
                  {getLocalizedKingdomRankTitle(
                    rm.rankOrder,
                    rm.rankTitle,
                    language,
                    guild?.kingdomId,
                  )}
                </span>
              </div>
              <div className="text-sm font-bold text-[var(--text-primary)] truncate">
                {rm.displayName}
              </div>
            </div>
          </div>

          <div className="ui-balance-box rounded-lg px-2.5 py-1.5 font-mono font-bold text-sm tabular-nums shrink-0">
            {t.infiniteSymbol}
          </div>
        </div>
      ))}
    </div>
  );

  return (
    <div className="space-y-5">
      {/* Treasury Masthead */}
      <section className="ui-surface rounded-2xl overflow-hidden">
        <div className="p-5 sm:p-6 bg-[var(--bg-surface-elevated)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-4 min-w-0">
            <div className="p-0.5 rounded-full border-2 border-[var(--gold-border)] shrink-0">
              <GuildCrestAvatar
                name={guild.name}
                imageUrl={guild.imageUrl || getKingdomDefinition(guild.kingdomId).defaultBannerUrl}
                sizeClass="w-16 h-16 sm:w-20 sm:h-20"
              />
            </div>

            <div className="min-w-0 space-y-1">
              {!isSubAdmin && (
                <button
                  type="button"
                  onClick={onBackToGuilds}
                  className="inline-flex items-center gap-1.5 min-h-[30px] text-xs font-semibold text-[var(--text-muted)] hover:text-[var(--text-accent)] cursor-pointer transition-colors"
                >
                  <BackArrow className="w-3.5 h-3.5" />
                  <span>{t.backToGuilds}</span>
                </button>
              )}

              <h2 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)] truncate">
                {t.guildBankPrefix} {guild.name}
              </h2>

              <p className="text-xs text-[var(--text-muted)]">
                {getKingdomLabel(guild.kingdomId, language)}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
            <button
              type="button"
              disabled={isRefreshing}
              onClick={handleManualRefresh}
              className="ui-btn ui-btn-secondary shrink-0"
            >
              <RefreshCw className={`w-4 h-4 shrink-0 ${isRefreshing ? 'animate-spin' : ''}`} />
              <span>{t.refreshDataBtn}</span>
            </button>

            <button
              type="button"
              onClick={openCreateMemberModal}
              className="ui-btn ui-btn-gold shrink-0 flex-1 sm:flex-initial"
            >
              <UserPlus className="w-4 h-4 shrink-0" />
              <span>{t.addMemberBtn}</span>
            </button>
          </div>
        </div>

        {/* Hairline 3-Cell Guild Telemetry Strip */}
        <div className="border-t border-[var(--border-gold-subtle)] grid grid-cols-3 divide-x rtl:divide-x-reverse divide-[var(--border-gold-subtle)] bg-[var(--bg-surface)]">
          <div className="px-4 py-3 sm:px-5">
            <p className="text-[11px] font-medium text-[var(--text-subtle)] truncate">
              {t.guildMembersLabel}
            </p>
            <p className="text-base sm:text-lg font-bold font-mono tabular-nums text-[var(--text-primary)] mt-0.5">
              {guildMembers.length}
            </p>
          </div>
          <div className="px-4 py-3 sm:px-5">
            <p className="text-[11px] font-medium text-[var(--text-subtle)] truncate">
              {t.tierAdministrative}
            </p>
            <p className="text-base sm:text-lg font-bold font-mono tabular-nums text-[var(--text-accent)] mt-0.5">
              {totalOfficersCount}
            </p>
          </div>
          <div className="px-4 py-3 sm:px-5">
            <p className="text-[11px] font-medium text-[var(--text-subtle)] truncate">
              {t.royalRegisteredCount}
            </p>
            <p className="text-base sm:text-lg font-bold font-mono tabular-nums text-[var(--gold-text)] mt-0.5">
              {royalMembers.length}
            </p>
          </div>
        </div>
      </section>

      {/* Sub-Tabs, Rank Filter & Search Toolbar */}
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-3">
        <div className="flex flex-wrap items-center gap-2.5">
          <div className="ui-surface flex items-center gap-1 p-1 rounded-xl w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setActiveTab('members')}
              className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'members'
                  ? 'bg-[var(--btn-gold-bg)] text-[var(--btn-gold-text)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <Users className="w-3.5 h-3.5 shrink-0" />
              <span>
                {t.tabMembers} ({guildMembers.length})
              </span>
            </button>

            <button
              type="button"
              onClick={() => setActiveTab('royal')}
              className={`flex-1 sm:flex-initial inline-flex items-center justify-center gap-1.5 min-h-[38px] px-3.5 py-1.5 text-xs font-bold rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                activeTab === 'royal'
                  ? 'bg-[var(--btn-gold-bg)] text-[var(--btn-gold-text)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
              }`}
            >
              <Crown className="w-3.5 h-3.5 shrink-0" />
              <span>
                {t.tabRoyalView} ({royalMembers.length})
              </span>
            </button>
          </div>

          {activeTab === 'members' && (
            <div className="ui-surface flex items-center gap-1 p-1 rounded-xl w-full sm:w-auto">
              {(
                [
                  { key: 'all', label: t.all },
                  { key: 'officers', label: t.tierAdministrative },
                  { key: 'unranked', label: t.unrankedLabel },
                ] as const
              ).map((item) => (
                <button
                  key={item.key}
                  type="button"
                  onClick={() => setMemberTierFilter(item.key)}
                  className={`flex-1 sm:flex-initial min-h-[36px] px-3 py-1.5 rounded-lg text-xs font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    memberTierFilter === item.key
                      ? 'bg-[var(--bg-gold-soft)] text-[var(--text-accent)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {item.label}
                </button>
              ))}
            </div>
          )}
        </div>

        {activeTab !== 'royal' && (
          <form
            onSubmit={(e) => e.preventDefault()}
            className="flex items-center gap-2 w-full xl:w-96"
          >
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-[var(--text-subtle)] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                inputMode="search"
                value={search}
                onChange={(e) => setSearch(e.target.value)}
                placeholder={t.searchGuildMemberPlaceholder}
                className="ui-input min-h-[44px] ps-10 pe-10 py-2.5 text-sm"
              />
              {search && (
                <button
                  type="button"
                  onClick={() => setSearch('')}
                  aria-label={t.clearSearchAria}
                  className="absolute end-2 top-1/2 -translate-y-1/2 w-8 h-8 rounded-md flex items-center justify-center text-[var(--text-subtle)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              )}
            </div>
            <button
              type="submit"
              className="ui-btn ui-btn-gold shrink-0"
            >
              <Search className="w-4 h-4 shrink-0" />
              <span>{t.searchBtnLabel}</span>
            </button>
          </form>
        )}
      </div>

      {/* Tab 1: Members Ledger */}
      {activeTab === 'members' && (
        <div>
          {filteredMembers.length === 0 ? (
            <div className="ui-surface p-12 rounded-2xl text-center space-y-3">
              <p className="text-base font-bold text-[var(--text-primary)]">
                {guildMembers.length === 0 ? t.noMembersYet : t.noSearchMatches}
              </p>
              <p className="text-xs text-[var(--text-subtle)]">
                {guildMembers.length === 0 ? t.noMembersYetDesc : t.tryDifferentSearch}
              </p>
              {guildMembers.length === 0 && (
                <button
                  type="button"
                  onClick={openCreateMemberModal}
                  className="ui-btn ui-btn-gold mt-2"
                >
                  <UserPlus className="w-4 h-4 shrink-0" />
                  <span>{t.addMemberBtn}</span>
                </button>
              )}
            </div>
          ) : (
            <div className="space-y-6">
              {administrativeMembers.length > 0 && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Shield className="w-4 h-4 text-[var(--text-accent)]" />
                      <h3 className="text-base font-bold text-[var(--text-primary)]">
                        {t.tierAdministrative} ({administrativeMembers.length})
                      </h3>
                    </div>
                    <span className="text-xs text-[var(--text-subtle)]">
                      {t.tierAdministrativeDesc}
                    </span>
                  </div>
                  {renderAdminMembersTable(administrativeMembers, true)}
                </div>
              )}

              {unrankedMembers.length > 0 && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <User className="w-4 h-4 text-[var(--text-muted)]" />
                      <h3 className="text-base font-bold text-[var(--text-primary)]">
                        {t.tierUnranked} ({unrankedMembers.length})
                      </h3>
                    </div>
                    <span className="text-xs text-[var(--text-subtle)]">{t.tierUnrankedDesc}</span>
                  </div>
                  {renderAdminMembersTable(unrankedMembers, false)}
                </div>
              )}
            </div>
          )}
        </div>
      )}

      {/* Tab 2: Universal Royal Ranks Preview */}
      {activeTab === 'royal' &&
        (royalMembers.length === 0 ? (
          <div className="ui-surface p-10 rounded-2xl text-center space-y-2">
            <p className="text-base font-bold text-[var(--text-primary)]">
              {t.noRoyalRegisteredTitle}
            </p>
            <p className="text-xs text-[var(--text-subtle)]">{t.noRoyalRegisteredDesc}</p>
          </div>
        ) : (
          <div className="space-y-6">
            {imperialSupremeMembers.length > 0 && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-gold-subtle)] pb-2">
                  <div className="flex items-center gap-2">
                    <Crown className="w-4 h-4 text-[var(--gold-text)]" />
                    <h3 className="text-base font-bold text-[var(--text-primary)]">
                      {t.tierImperialSupreme} ({imperialSupremeMembers.length})
                    </h3>
                  </div>
                  <span className="text-xs text-[var(--text-subtle)]">
                    {t.tierImperialSupremeDesc}
                  </span>
                </div>
                {renderRoyalCards(imperialSupremeMembers, true)}
              </div>
            )}

            {supremeMembers.length > 0 && (
              <div className="space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-gold-subtle)] pb-2">
                  <div className="flex items-center gap-2">
                    <Crown className="w-4 h-4 text-[var(--text-accent)]" />
                    <h3 className="text-base font-bold text-[var(--text-primary)]">
                      {t.tierSupreme} ({supremeMembers.length})
                    </h3>
                  </div>
                  <span className="text-xs text-[var(--text-subtle)]">{t.tierSupremeDesc}</span>
                </div>
                {renderRoyalCards(supremeMembers, false)}
              </div>
            )}
          </div>
        ))}

      {/* Modal: Create / Edit Guild Member */}
      <ModalShell
        isOpen={Boolean(memberModalMode)}
        onClose={() => !isSavingMember && setMemberModalMode(null)}
        title={memberModalMode === 'create' ? t.modalCreateMember : t.modalEditMember}
        icon={<UserPlus className="w-4 h-4" />}
        maxWidthClass="max-w-lg"
        disableClose={isSavingMember}
      >
        {memberModalError && (
          <div className="p-3 rounded-lg bg-[var(--alert-error-bg)] border border-[var(--alert-error-border)] text-[var(--alert-error-text)] text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-[var(--alert-error-icon)] shrink-0" />
            <span>{memberModalError}</span>
          </div>
        )}

        <form onSubmit={handleSaveMember} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-[var(--text-body)] mb-1.5">
              {t.memberNameLabel}
            </label>
            <input
              type="text"
              value={memberName}
              onChange={(e) => setMemberName(e.target.value)}
              placeholder={t.memberNamePlaceholder}
              className="ui-input px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[var(--text-body)] mb-1.5">
              {t.memberRankLabel}
            </label>
            <select
              value={memberRankKey}
              onChange={(e) => setMemberRankKey(e.target.value)}
              className="ui-input px-3.5 py-2.5 text-sm"
            >
              <optgroup label={t.tierAdministrative}>
                {guildRanks
                  .filter((r) => r.tier === 'administrative')
                  .map((rank) => (
                    <option key={rank.key} value={rank.key}>
                      {language === 'en' ? rank.titleEn : rank.title}{' '}
                      {rank.isInfinite ? `(${t.infiniteSymbol})` : ''}
                    </option>
                  ))}
              </optgroup>
              <optgroup label={t.tierUnranked}>
                {guildRanks
                  .filter((r) => r.tier === 'unranked')
                  .map((rank) => (
                    <option key={rank.key} value={rank.key}>
                      {language === 'en' ? rank.titleEn : rank.title}
                    </option>
                  ))}
              </optgroup>
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-[var(--text-body)] mb-1.5">
              {memberModalMode === 'create' ? t.initialBalanceLabel : t.currentBalanceLabel}
            </label>
            {isSelectedRankInfinite ? (
              <div className="px-3.5 py-2.5 rounded-lg bg-[var(--bg-input)] border border-[var(--border-gold)] text-sm text-[var(--text-gold)] font-mono flex items-center justify-between gap-3">
                <span className="font-sans text-xs">{t.admiralInfiniteHint}</span>
                <span className="text-lg font-bold shrink-0">{t.infiniteSymbol}</span>
              </div>
            ) : (
              <input
                type="number"
                step={1}
                value={memberBalanceInput}
                onChange={(e) => setMemberBalanceInput(e.target.value)}
                placeholder="0"
                className="ui-input px-3.5 py-2.5 text-sm font-mono tabular-nums"
                dir="ltr"
              />
            )}
          </div>

          <div>
            <label className="block text-sm font-medium text-[var(--text-body)] mb-1.5">
              {t.memberNotesLabel}
            </label>
            <input
              type="text"
              value={memberNotes}
              onChange={(e) => setMemberNotes(e.target.value)}
              placeholder={t.memberNotesPlaceholder}
              className="ui-input px-3.5 py-2.5 text-sm"
            />
          </div>

          <ImagePickerField
            label={t.memberAvatarLabel}
            currentImageUrl={editingMember?.imageUrl ?? null}
            pendingDataUrl={memberImageDataUrl}
            removeRequested={memberRemoveImage}
            onSelectDataUrl={(dataUrl) => {
              setMemberImageDataUrl(dataUrl);
              setMemberRemoveImage(false);
            }}
            onRequestRemove={() => {
              setMemberImageDataUrl('');
              setMemberRemoveImage(true);
            }}
            fallbackType="member"
          />

          <div className="flex items-center gap-3 pt-2 border-t border-[var(--border-gold-subtle)]">
            <button
              type="submit"
              disabled={isSavingMember}
              className="ui-btn ui-btn-gold flex-1"
            >
              {isSavingMember
                ? t.saving
                : memberModalMode === 'create'
                  ? t.addMemberSubmit
                  : t.saveChanges}
            </button>
            <button
              type="button"
              disabled={isSavingMember}
              onClick={() => setMemberModalMode(null)}
              className="ui-btn ui-btn-secondary"
            >
              {t.cancel}
            </button>
          </div>
        </form>
      </ModalShell>

      {/* Modal: Adjust Member Balance */}
      <ModalShell
        isOpen={Boolean(balanceTarget)}
        onClose={() => !isAdjustingBalance && setBalanceTarget(null)}
        title={balanceTarget ? `${t.adjustBalanceTitle}: ${balanceTarget.name}` : ''}
        subtitle={
          balanceTarget
            ? getLocalizedGuildRankTitle(balanceTarget.rankKey, balanceTarget.rankTitle, language)
            : undefined
        }
        icon={<Wallet className="w-4 h-4" />}
        disableClose={isAdjustingBalance}
      >
        {balanceTarget && (
          <>
            {balanceError && (
              <div className="p-3 rounded-lg bg-[var(--alert-error-bg)] border border-[var(--alert-error-border)] text-[var(--alert-error-text)] text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-[var(--alert-error-icon)] shrink-0" />
                <span>{balanceError}</span>
              </div>
            )}

            <form onSubmit={handleAdjustBalance} className="space-y-4">
              <div className="grid grid-cols-3 gap-1 p-1 rounded-lg bg-[var(--bg-input)] border border-[var(--border-gold)]">
                <button
                  type="button"
                  onClick={() => setBalanceAction('deposit')}
                  className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    balanceAction === 'deposit'
                      ? 'bg-[var(--btn-gold-bg)] text-[var(--btn-gold-text)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {t.opTypeDeposit}
                </button>
                <button
                  type="button"
                  onClick={() => setBalanceAction('withdraw')}
                  className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    balanceAction === 'withdraw'
                      ? 'bg-[var(--btn-gold-bg)] text-[var(--btn-gold-text)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {t.opTypeWithdraw}
                </button>
                <button
                  type="button"
                  onClick={() => setBalanceAction('set')}
                  className={`py-2 text-xs font-semibold rounded-md transition-colors cursor-pointer ${
                    balanceAction === 'set'
                      ? 'bg-[var(--btn-gold-bg)] text-[var(--btn-gold-text)]'
                      : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {t.opTypeSet}
                </button>
              </div>

              <div>
                <label className="block text-sm font-medium text-[var(--text-body)] mb-1.5">
                  {t.amountLabel}
                </label>
                <input
                  type="number"
                  min={balanceAction === 'set' ? undefined : 1}
                  step={1}
                  value={balanceAmount}
                  onChange={(e) => setBalanceAmount(e.target.value)}
                  placeholder={t.amountPlaceholder}
                  className="ui-input px-3.5 py-2.5 text-sm font-mono tabular-nums"
                  dir="ltr"
                />
              </div>

              <div className="ui-surface-inset p-3.5 rounded-lg grid grid-cols-2 divide-x rtl:divide-x-reverse divide-[var(--border-gold-subtle)] text-xs">
                <div className="pe-3 space-y-0.5">
                  <p className="text-[var(--text-subtle)]">{t.currentBalanceColon}</p>
                  <strong
                    dir="ltr"
                    className={`font-mono text-sm tabular-nums inline-block ${
                      (balanceTarget.balance ?? 0) < 0
                        ? 'text-[var(--text-negative)]'
                        : 'text-[var(--text-primary)]'
                    }`}
                    title={(balanceTarget.balance ?? 0).toLocaleString('en-US')}
                  >
                    {formatLimitedBalance(balanceTarget.balance ?? 0)}
                  </strong>
                </div>
                <div className="ps-3 space-y-0.5">
                  <p className="text-[var(--text-accent)]">{t.newBalanceLabel}</p>
                  <strong
                    dir="ltr"
                    className={`font-mono text-sm tabular-nums inline-block ${
                      computePreviewNumericBalance() < 0
                        ? 'text-[var(--text-negative)]'
                        : 'text-[var(--text-gold)]'
                    }`}
                  >
                    {computePreviewBalance()}
                  </strong>
                </div>
              </div>

              <div className="flex items-center gap-3 pt-2 border-t border-[var(--border-gold-subtle)]">
                <button
                  type="submit"
                  disabled={isAdjustingBalance}
                  className="ui-btn ui-btn-gold flex-1"
                >
                  {isAdjustingBalance ? t.executingOp : t.executeOpBtn}
                </button>
                <button
                  type="button"
                  disabled={isAdjustingBalance}
                  onClick={() => setBalanceTarget(null)}
                  className="ui-btn ui-btn-secondary"
                >
                  {t.cancel}
                </button>
              </div>
            </form>
          </>
        )}
      </ModalShell>

      {/* Modal: Delete Member Confirmation */}
      <ModalShell
        isOpen={Boolean(deleteTarget)}
        onClose={() => !isDeleting && setDeleteTarget(null)}
        title={t.deleteMemberTitle}
        maxWidthClass="max-w-sm"
        dangerBorder
        disableClose={isDeleting}
      >
        {deleteTarget && (
          <div className="space-y-4">
            <p className="text-sm text-[var(--text-muted)] leading-relaxed">
              {t.deleteMemberConfirmPrefix}{' '}
              <strong className="text-[var(--text-primary)]">{deleteTarget.name}</strong>{' '}
              {t.deleteMemberConfirmSuffix}
            </p>
            <div className="flex items-center gap-3 pt-2 border-t border-[var(--border-gold-subtle)]">
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDeleteMember}
                className="ui-btn ui-btn-danger-solid flex-1"
              >
                {isDeleting ? t.deleting : t.confirmDelete}
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeleteTarget(null)}
                className="ui-btn ui-btn-secondary"
              >
                {t.cancel}
              </button>
            </div>
          </div>
        )}
      </ModalShell>
    </div>
  );
}
