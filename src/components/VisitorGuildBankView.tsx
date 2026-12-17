import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Crown,
  Search,
  Shield,
  ShieldCheck,
  User,
  Users,
  X,
} from 'lucide-react';
import { api } from '../api';
import { formatFirestoreUiError } from '../firebase';
import {
  getLocalizedGuildRankTitle,
  getLocalizedKingdomRankTitle,
  getRoyalRankTier,
} from '../ranks';
import { getKingdomDefinition, getKingdomLabel } from '../kingdoms';
import type { Guild, GuildMember, RoyalMember } from '../types';
import { GuildCrestAvatar, SafeImage } from './RoyalVisuals';
import { useAppPreferences } from '../contexts/AppPreferencesContext';
import { formatLimitedBalance } from '../formatters';

interface VisitorGuildBankViewProps {
  guildId: string;
  onBackToGuilds: () => void;
}

export function VisitorGuildBankView({ guildId, onBackToGuilds }: VisitorGuildBankViewProps) {
  const { t, language, dir, bankSupervisors } = useAppPreferences();
  const [guild, setGuild] = useState<Guild | null>(null);
  const [royalMembers, setRoyalMembers] = useState<RoyalMember[]>([]);
  const [guildMembers, setGuildMembers] = useState<GuildMember[]>([]);
  const [sectionFilter, setSectionFilter] = useState<'all' | 'royal' | 'guild'>('all');
  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const BackArrow = dir === 'rtl' ? ArrowRight : ArrowLeft;

  const loadBank = async () => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await api.getGuildDetail(guildId);
      setGuild(data.guild);
      setRoyalMembers(data.royalMembers);
      setGuildMembers(data.guildMembers);
    } catch (err) {
      setError(formatFirestoreUiError(err, language));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadBank();
  }, [guildId]);

  const query = search.trim().toLowerCase();

  const filteredRoyal = useMemo(() => {
    if (!query) return royalMembers;
    return royalMembers.filter((rm) => {
      const localizedRank = getLocalizedKingdomRankTitle(
        rm.rankOrder,
        rm.rankTitle,
        language,
        guild?.kingdomId,
      );
      return (
        rm.rankTitle.toLowerCase().includes(query) ||
        localizedRank.toLowerCase().includes(query) ||
        rm.displayName.toLowerCase().includes(query)
      );
    });
  }, [royalMembers, query, language, guild?.kingdomId]);

  const imperialSupremeMembers = useMemo(
    () => filteredRoyal.filter((rm) => getRoyalRankTier(rm.rankOrder) === 'imperial_supreme'),
    [filteredRoyal],
  );
  const supremeMembers = useMemo(
    () => filteredRoyal.filter((rm) => getRoyalRankTier(rm.rankOrder) === 'supreme'),
    [filteredRoyal],
  );

  const filteredGuildMembers = useMemo(() => {
    if (!query) return guildMembers;
    return guildMembers.filter((m) => {
      const localizedRank = getLocalizedGuildRankTitle(m.rankKey, m.rankTitle, language);
      return (
        m.name.toLowerCase().includes(query) ||
        m.rankTitle.toLowerCase().includes(query) ||
        localizedRank.toLowerCase().includes(query)
      );
    });
  }, [guildMembers, query, language]);

  const administrativeGuildMembers = useMemo(
    () => filteredGuildMembers.filter((m) => m.rankKey !== 'member'),
    [filteredGuildMembers],
  );
  const unrankedGuildMembers = useMemo(
    () => filteredGuildMembers.filter((m) => m.rankKey === 'member'),
    [filteredGuildMembers],
  );

  if (isLoading) {
    return (
      <div className="max-w-[1380px] mx-auto px-3 sm:px-6 lg:px-8 py-8 space-y-6 animate-pulse">
        <div className="h-44 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-gold-subtle)]" />
        <div className="h-64 rounded-xl bg-[var(--bg-surface)] border border-[var(--border-gold-subtle)]" />
      </div>
    );
  }

  if (error || !guild) {
    return (
      <div className="max-w-3xl mx-auto px-4 py-16 text-center space-y-4">
        <p className="text-[var(--alert-error-text)] text-sm">{error || t.loadGuildError}</p>
        <button
          type="button"
          onClick={onBackToGuilds}
          className="ui-btn ui-btn-primary"
        >
          <BackArrow className="w-4 h-4 shrink-0" />
          <span>{t.backToGuildsBtn}</span>
        </button>
      </div>
    );
  }

  const kingdomAdministrator = bankSupervisors[guild.kingdomId]?.trim();

  const renderBalanceBox = (member: GuildMember) => {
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

  const renderRankBadge = (member: GuildMember, showRankColumn: boolean) => {
    if (!showRankColumn) {
      return (
        <span className="inline-flex items-center px-2.5 py-1 rounded-md bg-[var(--bg-surface-alt)] border border-[var(--border-gold-subtle)] text-[11px] font-medium text-[var(--text-subtle)]">
          {t.unrankedLabel}
        </span>
      );
    }
    const label = getLocalizedGuildRankTitle(member.rankKey, member.rankTitle, language);
    const isAdmiral = member.rankKey === 'admiral';
    return (
      <span
        className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-md text-xs font-bold whitespace-nowrap ${
          isAdmiral
            ? 'bg-[var(--gold-bg)] border border-[var(--gold-border)] text-[var(--gold-text-strong)]'
            : 'bg-[var(--bg-gold-soft)] border border-[var(--border-gold)] text-[var(--text-accent)]'
        }`}
      >
        {isAdmiral && <Crown className="w-3.5 h-3.5 shrink-0" />}
        <span>{label}</span>
      </span>
    );
  };

  const renderRoyalGrid = (items: RoyalMember[], isImperial: boolean) => (
    <div
      className={
        isImperial
          ? 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4'
          : 'grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-3.5'
      }
    >
      {items.map((rm) => {
        const rankLabel = getLocalizedKingdomRankTitle(
          rm.rankOrder,
          rm.rankTitle,
          language,
          guild.kingdomId,
        );
        return (
          <div
            key={rm.id}
            className={`ui-surface p-4 rounded-xl flex items-center justify-between gap-3 min-w-0 ${
              isImperial ? 'border-[var(--gold-border)]' : ''
            }`}
          >
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div
                className={`${
                  isImperial ? 'w-14 h-14' : 'w-12 h-12'
                } rounded-xl overflow-hidden shrink-0 border ${
                  isImperial ? 'border-[var(--gold-border)]' : 'border-[var(--border-gold)]'
                } bg-[var(--bg-input)]`}
              >
                <SafeImage src={rm.imageUrl} alt={rm.displayName} fallbackType="royal" />
              </div>

              <div className="min-w-0 flex-1 space-y-1">
                <span
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[11px] font-bold max-w-full truncate ${
                    isImperial
                      ? 'bg-[var(--gold-bg)] border border-[var(--gold-border)] text-[var(--gold-text-strong)]'
                      : 'bg-[var(--bg-gold-soft)] border border-[var(--border-gold)] text-[var(--text-accent)]'
                  }`}
                >
                  {isImperial && <Crown className="w-3 h-3 shrink-0" />}
                  <span className="truncate">{rankLabel}</span>
                </span>
                <div className="text-sm sm:text-base font-bold text-[var(--text-primary)] truncate">
                  {rm.displayName}
                </div>
              </div>
            </div>

            <div className="ui-balance-box rounded-lg px-3 py-1.5 font-mono font-bold text-sm sm:text-base tabular-nums shrink-0">
              {t.infiniteSymbol}
            </div>
          </div>
        );
      })}
    </div>
  );

  const renderGuildMembers = (items: GuildMember[], showRankColumn: boolean) => (
    <>
      {/* Mobile-First Member Cards with Dedicated Side Balance Box */}
      <div className="md:hidden space-y-2.5">
        {items.map((member) => (
          <div
            key={member.id}
            className="ui-surface rounded-xl p-3.5 flex items-center justify-between gap-3"
          >
            <div className="flex items-center gap-3 min-w-0 flex-1">
              <div className="w-11 h-11 rounded-xl overflow-hidden shrink-0 border border-[var(--border-gold)] bg-[var(--bg-input)]">
                <SafeImage src={member.imageUrl} alt={member.name} fallbackType="member" />
              </div>
              <div className="min-w-0 space-y-1">
                <div className="text-sm font-bold text-[var(--text-primary)] truncate">
                  {member.name}
                </div>
                <div className="flex flex-wrap items-center gap-1.5">
                  {renderRankBadge(member, showRankColumn)}
                </div>
                {member.notes && (
                  <p className="text-[11px] text-[var(--text-subtle)] truncate">
                    {member.notes}
                  </p>
                )}
              </div>
            </div>

            <div className="shrink-0">{renderBalanceBox(member)}</div>
          </div>
        ))}
      </div>

      {/* Desktop Structured Table with Rank Badges & Independent Gold Balance Box */}
      <div className="hidden md:block ui-surface w-full overflow-x-auto rounded-xl">
        <table className="w-full text-start border-collapse">
          <thead>
            <tr className="border-b border-[var(--border-gold-subtle)] text-xs text-[var(--text-muted)] bg-[var(--bg-sidebar)]">
              <th className="py-3.5 px-4 font-semibold text-start">{t.colMember}</th>
              <th className="py-3.5 px-4 font-semibold text-start">{t.colRank}</th>
              <th className="py-3.5 px-4 font-semibold text-start">{t.colBalance}</th>
              <th className="py-3.5 px-4 font-semibold text-start">{t.colNotes}</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[var(--border-gold-subtle)] text-sm">
            {items.map((member) => (
              <tr key={member.id} className="hover:bg-[var(--bg-hover)] transition-colors">
                <td className="py-3.5 px-4">
                  <div className="flex items-center gap-3 min-w-0">
                    <div className="w-10 h-10 rounded-lg overflow-hidden shrink-0 border border-[var(--border-gold)] bg-[var(--bg-input)]">
                      <SafeImage src={member.imageUrl} alt={member.name} fallbackType="member" />
                    </div>
                    <span className="font-bold text-[var(--text-primary)] truncate">
                      {member.name}
                    </span>
                  </div>
                </td>
                <td className="py-3.5 px-4 whitespace-nowrap">
                  {renderRankBadge(member, showRankColumn)}
                </td>
                <td className="py-3.5 px-4 whitespace-nowrap">
                  {renderBalanceBox(member)}
                </td>
                <td className="py-3.5 px-4 text-xs text-[var(--text-subtle)]">
                  {member.notes || t.noNotes}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );

  return (
    <div className="w-full max-w-[1380px] mx-auto px-3 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Guild Masthead + Independent Bank Administrator Box */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-8 ui-surface rounded-xl p-5 sm:p-6 flex flex-col sm:flex-row items-center sm:items-start gap-5">
          <div className="p-1 rounded-full border-2 border-[var(--gold-border)] shrink-0">
            <GuildCrestAvatar
              name={guild.name}
              imageUrl={guild.imageUrl || getKingdomDefinition(guild.kingdomId).defaultBannerUrl}
              sizeClass="w-20 h-20 sm:w-24 sm:h-24"
            />
          </div>

          <div className="min-w-0 flex-1 flex flex-col justify-between gap-3 w-full text-center sm:text-start">
            <div className="space-y-2 min-w-0">
              <div>
                <button
                  type="button"
                  onClick={onBackToGuilds}
                  className="ui-btn ui-btn-sm ui-btn-secondary"
                >
                  <BackArrow className="w-4 h-4 shrink-0" />
                  <span>{t.backToGuilds}</span>
                </button>
              </div>

              <p className="text-xs font-semibold text-[var(--text-accent)]">
                {t.kingdomBadgePrefix} {getKingdomLabel(guild.kingdomId, language)}
              </p>

              <h1 className="text-2xl sm:text-3xl font-bold text-[var(--text-primary)] break-words">
                {t.guildBankPrefix} {guild.name}
              </h1>
              {guild.description && (
                <p className="text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed max-w-2xl">
                  {guild.description}
                </p>
              )}
            </div>

            <div className="pt-3 border-t border-[var(--border-gold-subtle)] flex flex-wrap items-center justify-center sm:justify-start gap-x-6 gap-y-1.5 text-xs text-[var(--text-muted)] tabular-nums">
              <span>
                {t.royalRegisteredCount}:{' '}
                <strong className="text-[var(--text-primary)] font-mono">{royalMembers.length}</strong>
              </span>
              <span>
                {t.guildMembersLabel}:{' '}
                <strong className="text-[var(--text-primary)] font-mono">{guildMembers.length}</strong>
              </span>
            </div>
          </div>
        </div>

        {/* Independent Bank Administrator Box */}
        <aside className="lg:col-span-4 ui-surface rounded-xl p-5 flex flex-col justify-between gap-4">
          <div className="flex items-start gap-3">
            <div className="w-11 h-11 rounded-xl flex items-center justify-center shrink-0 bg-[var(--gold-bg)] border border-[var(--gold-border)] text-[var(--gold-text-strong)]">
              <ShieldCheck className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-1">
              <p className="text-xs font-bold text-[var(--gold-text)]">
                {t.bankAdministratorTitle}
              </p>
              <p className="text-base sm:text-lg font-bold text-[var(--text-primary)] break-words">
                {kingdomAdministrator || t.bankAdministratorNotSet}
              </p>
            </div>
          </div>

          <div className="pt-3 border-t border-[var(--border-gold-subtle)] flex items-center justify-between text-xs text-[var(--text-muted)]">
            <span>{getKingdomLabel(guild.kingdomId, language)}</span>
            <span className="px-2 py-0.5 rounded-md ui-balance-box text-[11px] font-bold">
              {guild.name}
            </span>
          </div>
        </aside>
      </div>

      {/* Filter Segmented Bar & Enlarged Single-X Search */}
      <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
        <div className="ui-surface grid grid-cols-3 sm:inline-flex items-center gap-1.5 p-1.5 rounded-xl w-full lg:w-auto">
          <button
            type="button"
            onClick={() => setSectionFilter('all')}
            className={`min-h-[40px] px-3 sm:px-4 py-2 text-xs font-bold rounded-lg transition-colors cursor-pointer truncate ${
              sectionFilter === 'all'
                ? 'bg-[var(--btn-gold-bg)] text-[var(--btn-gold-text)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            {t.filterAll}
          </button>
          <button
            type="button"
            onClick={() => setSectionFilter('royal')}
            className={`min-h-[40px] px-3 sm:px-4 py-2 text-xs font-bold rounded-lg transition-colors cursor-pointer truncate ${
              sectionFilter === 'royal'
                ? 'bg-[var(--btn-gold-bg)] text-[var(--btn-gold-text)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            {t.filterRoyal}
          </button>
          <button
            type="button"
            onClick={() => setSectionFilter('guild')}
            className={`min-h-[40px] px-3 sm:px-4 py-2 text-xs font-bold rounded-lg transition-colors cursor-pointer truncate ${
              sectionFilter === 'guild'
                ? 'bg-[var(--btn-gold-bg)] text-[var(--btn-gold-text)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
            }`}
          >
            {t.filterGuild}
          </button>
        </div>

        <form
          onSubmit={(e) => e.preventDefault()}
          className="flex items-center gap-2 w-full lg:w-96"
        >
          <div className="relative flex-1 min-w-0">
            <Search className="w-4 h-4 text-[var(--text-subtle)] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              inputMode="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder={t.searchMemberPlaceholder}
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
            className="ui-btn ui-btn-primary shrink-0"
          >
            <Search className="w-4 h-4 shrink-0" />
            <span>{t.searchBtnLabel}</span>
          </button>
        </form>
      </div>

      {/* Section 1: Imperial & Supreme Ranks */}
      {((sectionFilter === 'all' && royalMembers.length > 0) || sectionFilter === 'royal') && (
        <section className="space-y-6">
          {royalMembers.length === 0 ? (
            <div className="ui-surface p-8 rounded-xl text-center space-y-1">
              <p className="text-sm font-semibold text-[var(--text-secondary)]">
                {t.noRoyalRegisteredTitle}
              </p>
              <p className="text-xs text-[var(--text-subtle)]">{t.noRoyalRegisteredDesc}</p>
            </div>
          ) : filteredRoyal.length === 0 ? (
            <p className="text-sm text-[var(--text-subtle)] py-6">{t.noRoyalMatches}</p>
          ) : (
            <>
              {imperialSupremeMembers.length > 0 && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-gold-subtle)] pb-2.5">
                    <div className="flex items-center gap-2">
                      <Crown className="w-4 h-4 text-[var(--gold-text)] shrink-0" />
                      <h2 className="text-lg sm:text-xl font-bold text-[var(--text-primary)]">
                        {t.tierImperialSupreme}
                      </h2>
                    </div>
                    <span className="text-xs text-[var(--text-subtle)]">
                      {t.tierImperialSupremeDesc}
                    </span>
                  </div>
                  {renderRoyalGrid(imperialSupremeMembers, true)}
                </div>
              )}

              {supremeMembers.length > 0 && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-gold-subtle)] pb-2.5">
                    <div className="flex items-center gap-2">
                      <Crown className="w-4 h-4 text-[var(--text-accent)] shrink-0" />
                      <h2 className="text-lg sm:text-xl font-bold text-[var(--text-primary)]">
                        {t.tierSupreme}
                      </h2>
                    </div>
                    <span className="text-xs text-[var(--text-subtle)]">{t.tierSupremeDesc}</span>
                  </div>
                  {renderRoyalGrid(supremeMembers, false)}
                </div>
              )}
            </>
          )}
        </section>
      )}

      {/* Section 2: Guild Members */}
      {(sectionFilter === 'all' || sectionFilter === 'guild') && (
        <section className="space-y-6">
          <div className="flex items-center justify-between border-b border-[var(--border-gold-subtle)] pb-3">
            <div className="flex items-center gap-2">
              <Users className="w-4 h-4 text-[var(--text-accent)]" />
              <h2 className="text-lg sm:text-xl font-bold text-[var(--text-primary)]">
                {t.guildMembersSectionPrefix} {guild.name}
              </h2>
            </div>
            <span className="text-xs text-[var(--text-subtle)] tabular-nums">
              {t.countLabel}:{' '}
              <strong className="font-mono text-[var(--text-primary)]">
                {filteredGuildMembers.length}
              </strong>
            </span>
          </div>

          {filteredGuildMembers.length === 0 ? (
            <div className="ui-surface p-10 rounded-xl text-center space-y-2">
              <p className="text-base font-semibold text-[var(--text-secondary)]">
                {guildMembers.length === 0 ? t.noGuildMembersTitle : t.noSearchMatches}
              </p>
              <p className="text-xs text-[var(--text-subtle)]">
                {guildMembers.length === 0 ? t.noGuildMembersDesc : t.tryDifferentSearch}
              </p>
            </div>
          ) : (
            <div className="space-y-6">
              {administrativeGuildMembers.length > 0 && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Shield className="w-4 h-4 text-[var(--text-accent)]" />
                      <h3 className="text-base font-bold text-[var(--text-primary)]">
                        {t.tierAdministrative} ({administrativeGuildMembers.length})
                      </h3>
                    </div>
                    <span className="text-xs text-[var(--text-subtle)]">
                      {t.tierAdministrativeDesc}
                    </span>
                  </div>
                  {renderGuildMembers(administrativeGuildMembers, true)}
                </div>
              )}

              {unrankedGuildMembers.length > 0 && (
                <div className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <User className="w-4 h-4 text-[var(--text-muted)]" />
                      <h3 className="text-base font-bold text-[var(--text-primary)]">
                        {t.tierUnranked} ({unrankedGuildMembers.length})
                      </h3>
                    </div>
                    <span className="text-xs text-[var(--text-subtle)]">{t.tierUnrankedDesc}</span>
                  </div>
                  {renderGuildMembers(unrankedGuildMembers, false)}
                </div>
              )}
            </div>
          )}
        </section>
      )}
    </div>
  );
}
