import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ChevronLeft,
  ChevronRight,
  Landmark,
  Search,
  ShieldCheck,
  Snowflake,
  Users,
  X,
} from 'lucide-react';
import { api } from '../api';
import { formatFirestoreUiError } from '../firebase';
import {
  KINGDOM_IDS,
  getKingdomLabel,
  type KingdomId,
} from '../kingdoms';
import type { Guild, SiteBrandingImages } from '../types';
import { GuildCrestAvatar, SafeImage } from './RoyalVisuals';
import { useAppPreferences } from '../contexts/AppPreferencesContext';

interface VisitorGuildsViewProps {
  selectedKingdom: KingdomId;
  onSelectKingdom: (kingdomId: KingdomId) => void;
  brandingImages: SiteBrandingImages;
  onSelectGuild: (guildId: string) => void;
  onOpenQuickSearch?: () => void;
  onBackHome: () => void;
}

export function VisitorGuildsView({
  selectedKingdom,
  onSelectKingdom,
  brandingImages,
  onSelectGuild,
  onOpenQuickSearch,
  onBackHome,
}: VisitorGuildsViewProps) {
  const { t, language, dir, kingdomMetadata, bankSupervisors } = useAppPreferences();
  const [guilds, setGuilds] = useState<Guild[]>([]);
  const [search, setSearch] = useState('');
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const BackArrow = dir === 'rtl' ? ArrowRight : ArrowLeft;
  const ForwardChevron = dir === 'rtl' ? ChevronLeft : ChevronRight;
  const activeKingdomDef = kingdomMetadata[selectedKingdom];
  const activeKingdomBanner =
    brandingImages.kingdomImages[selectedKingdom] || activeKingdomDef.defaultBannerUrl;
  const kingdomAdministrator = bankSupervisors[selectedKingdom]?.trim();

  const loadGuilds = async (kingdomId: KingdomId) => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await api.getGuilds(kingdomId);
      setGuilds(data.guilds);
    } catch (err) {
      setError(formatFirestoreUiError(err, language));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    void loadGuilds(selectedKingdom);
  }, [selectedKingdom]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    if (!q) return guilds;
    return guilds.filter((g) => g.name.toLowerCase().includes(q));
  }, [guilds, search]);

  return (
    <div className="w-full max-w-[1380px] mx-auto px-3 sm:px-6 lg:px-8 py-6 sm:py-8 space-y-6">
      {/* Breadcrumb & Three-Kingdom Switcher */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center justify-between sm:justify-start gap-2">
          <button
            type="button"
            onClick={onBackHome}
            className="ui-btn ui-btn-sm ui-btn-secondary"
          >
            <BackArrow className="w-4 h-4 shrink-0" />
            <span>{t.backHome}</span>
          </button>

          {onOpenQuickSearch && (
            <button
              type="button"
              onClick={onOpenQuickSearch}
              className="ui-btn ui-btn-sm ui-btn-secondary text-[var(--text-accent)] sm:hidden"
            >
              <Search className="w-3.5 h-3.5 shrink-0" />
              <span>{t.quickSearchBtn}</span>
            </button>
          )}
        </div>

        <div
          role="tablist"
          aria-label={t.selectKingdomLabel}
          className="ui-surface grid grid-cols-3 sm:inline-flex items-center gap-1.5 p-1.5 rounded-xl w-full sm:w-auto"
        >
          {KINGDOM_IDS.map((kId) => {
            const kingdom = kingdomMetadata[kId];
            const isActive = kingdom.id === selectedKingdom;
            return (
              <button
                key={kingdom.id}
                type="button"
                role="tab"
                aria-selected={isActive}
                onClick={() => {
                  setSearch('');
                  onSelectKingdom(kingdom.id);
                }}
                className={`min-h-[42px] px-3 sm:px-5 py-2 rounded-lg text-xs sm:text-sm font-bold transition-colors cursor-pointer whitespace-nowrap truncate ${
                  isActive
                    ? 'bg-[var(--btn-gold-bg)] text-[var(--btn-gold-text)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)]'
                }`}
              >
                {getKingdomLabel(kingdom.id, language)}
              </button>
            );
          })}
        </div>
      </div>

      {/* Kingdom Masthead + Independent Bank Administrator Box */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-stretch">
        <div className="lg:col-span-8 ui-surface rounded-xl overflow-hidden">
          <div className="grid grid-cols-1 sm:grid-cols-12 items-stretch h-full">
            <div className="sm:col-span-4 h-36 sm:h-auto min-h-[150px] bg-[var(--bg-surface-alt)] relative overflow-hidden">
              <SafeImage
                src={activeKingdomBanner}
                alt={getKingdomLabel(selectedKingdom, language)}
                fallbackType="guild"
                loading="eager"
                className="w-full h-full object-cover"
              />
              <div className="absolute inset-0 bg-gradient-to-t from-black/55 via-transparent to-transparent" />
            </div>

            <div className="sm:col-span-8 p-5 sm:p-6 flex flex-col justify-between gap-4 min-w-0">
              <div className="space-y-1.5">
                <div className="flex items-center gap-2 text-xs font-semibold text-[var(--text-accent)]">
                  <Snowflake className="w-3.5 h-3.5 shrink-0" />
                  <span dir="ltr" className="font-royal tracking-widest">
                    {t.winterTagline}
                  </span>
                </div>
                <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold text-[var(--text-primary)]">
                  {t.visitorGuildsTitle} {getKingdomLabel(selectedKingdom, language)}
                </h1>
                <p className="text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed">
                  {language === 'en' ? activeKingdomDef.taglineEn : activeKingdomDef.taglineAr}
                </p>
              </div>

              {/* Search Bar (Single Clear X + Explicit Search Action) */}
              <form
                onSubmit={(e) => e.preventDefault()}
                className="flex items-center gap-2 w-full"
              >
                <div className="relative flex-1 min-w-0">
                  <Search className="w-4 h-4 text-[var(--text-subtle)] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    inputMode="search"
                    value={search}
                    onChange={(e) => setSearch(e.target.value)}
                    placeholder={t.searchGuildPlaceholder}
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
            <span className="inline-flex items-center gap-1.5">
              <Landmark className="w-3.5 h-3.5 text-[var(--text-accent)] shrink-0" />
              <span>{getKingdomLabel(selectedKingdom, language)}</span>
            </span>
            <span className="font-mono font-bold text-[var(--text-primary)] tabular-nums">
              {guilds.length}
            </span>
          </div>
        </aside>
      </div>

      {/* Circular Instagram-style Guild Profiles Grid */}
      {isLoading ? (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-4 sm:gap-5">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-gold-subtle)] p-5 flex flex-col items-center space-y-3 animate-pulse"
            >
              <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full bg-[var(--bg-surface-alt)]" />
              <div className="h-4 w-2/3 bg-[var(--bg-surface-alt)] rounded" />
              <div className="h-3 w-1/3 bg-[var(--bg-surface-alt)] rounded" />
            </div>
          ))}
        </div>
      ) : error ? (
        <div className="ui-surface p-6 sm:p-8 rounded-xl border-[var(--alert-error-border)] text-center space-y-3">
          <p className="text-[var(--alert-error-text)] text-sm">{error}</p>
          <button
            type="button"
            onClick={() => loadGuilds(selectedKingdom)}
            className="ui-btn ui-btn-primary"
          >
            {t.retry}
          </button>
        </div>
      ) : filtered.length === 0 ? (
        <div className="ui-surface p-10 sm:p-12 rounded-xl text-center space-y-3">
          <div className="w-11 h-11 rounded-lg bg-[var(--bg-gold-soft)] border border-[var(--border-gold)] flex items-center justify-center text-[var(--text-accent)] mx-auto">
            <Landmark className="w-5 h-5" />
          </div>
          <h2 className="text-base sm:text-lg font-bold text-[var(--text-primary)]">
            {guilds.length === 0 ? t.noGuildsTitle : t.noSearchMatches}
          </h2>
          <p className="text-xs sm:text-sm text-[var(--text-subtle)] max-w-md mx-auto">
            {guilds.length === 0 ? t.noGuildsDesc : t.tryAnotherGuild}
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 xl:grid-cols-5 gap-4 sm:gap-5">
          {filtered.map((guild) => (
            <button
              key={guild.id}
              type="button"
              onClick={() => onSelectGuild(guild.id)}
              className="ui-surface group rounded-2xl p-4 sm:p-5 hover:border-[var(--border-gold-strong)] hover:bg-[var(--bg-surface-elevated)] hover:-translate-y-0.5 active:scale-[0.99] transition-all duration-150 cursor-pointer flex flex-col items-center text-center min-w-0"
            >
              {/* Circular Profile Ring */}
              <div className="relative mb-3 p-1 rounded-full border-2 border-[var(--gold-border)] group-hover:border-[var(--text-accent)] transition-colors">
                <GuildCrestAvatar
                  name={guild.name}
                  imageUrl={guild.imageUrl || activeKingdomBanner}
                  sizeClass="w-20 h-20 sm:w-24 sm:h-24"
                />
                <span className="absolute -bottom-1 end-0 w-7 h-7 rounded-full bg-[var(--bg-surface)] border border-[var(--gold-border)] flex items-center justify-center text-[var(--gold-text)]">
                  <Landmark className="w-3.5 h-3.5" />
                </span>
              </div>

              <h2 className="text-base sm:text-lg font-bold text-[var(--text-primary)] group-hover:text-[var(--text-accent)] transition-colors line-clamp-1 max-w-full">
                {guild.name}
              </h2>

              <div className="mt-1.5 inline-flex items-center gap-1.5 text-xs text-[var(--text-muted)] tabular-nums">
                <Users className="w-3.5 h-3.5 text-[var(--text-accent)] shrink-0" />
                <span>
                  {t.guildMembersCount}:{' '}
                  <strong className="font-mono text-[var(--text-primary)]">
                    {guild.memberCount.toLocaleString('en-US')}
                  </strong>
                </span>
              </div>

              {guild.description && (
                <p className="mt-2 text-[11px] text-[var(--text-subtle)] line-clamp-1 max-w-full">
                  {guild.description}
                </p>
              )}

              <div className="mt-4 pt-3 w-full border-t border-[var(--border-gold-subtle)] flex items-center justify-center gap-1 text-xs font-bold text-[var(--text-accent)]">
                <span>{t.enterBank}</span>
                <ForwardChevron className="w-4 h-4 shrink-0" />
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
