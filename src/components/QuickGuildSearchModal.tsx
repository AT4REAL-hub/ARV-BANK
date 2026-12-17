import { useEffect, useMemo, useRef, useState } from 'react';
import { Landmark, Loader2, Search, Users, X } from 'lucide-react';
import { api } from '../api';
import { KINGDOM_IDS, getKingdomLabel, type KingdomId } from '../kingdoms';
import type { Guild } from '../types';
import { GuildCrestAvatar } from './RoyalVisuals';
import { useAppPreferences } from '../contexts/AppPreferencesContext';

interface QuickGuildSearchModalProps {
  isOpen: boolean;
  initialKingdom: KingdomId;
  onClose: () => void;
  onSelectGuild: (kingdomId: KingdomId, guildId: string) => void;
}

export function QuickGuildSearchModal({
  isOpen,
  initialKingdom,
  onClose,
  onSelectGuild,
}: QuickGuildSearchModalProps) {
  const { t, language, kingdomMetadata } = useAppPreferences();
  const [selectedKingdom, setSelectedKingdom] = useState<KingdomId>(initialKingdom);
  const [guilds, setGuilds] = useState<Guild[]>([]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const inputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (isOpen) {
      setSelectedKingdom(initialKingdom);
      setSearchQuery('');
      setTimeout(() => inputRef.current?.focus(), 60);
    }
  }, [isOpen, initialKingdom]);

  useEffect(() => {
    if (!isOpen) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [isOpen, onClose]);

  useEffect(() => {
    if (!isOpen) return;
    let active = true;
    setLoading(true);
    setError(null);
    api
      .getGuilds(selectedKingdom)
      .then((res) => {
        if (!active) return;
        setGuilds(res.guilds);
      })
      .catch((err) => {
        if (!active) return;
        setError(err instanceof Error ? err.message : t.loadGuildError);
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [isOpen, selectedKingdom, t.loadGuildError]);

  const filteredGuilds = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return guilds;
    return guilds.filter((g) => g.name.toLowerCase().includes(q));
  }, [guilds, searchQuery]);

  if (!isOpen) return null;

  const fallbackGuildBanner = kingdomMetadata[selectedKingdom].defaultBannerUrl;

  return (
    <div
      className="fixed inset-0 z-50 flex items-end sm:items-center justify-center p-0 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby="quick-guild-search-title"
    >
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-[3px]"
        onClick={onClose}
      />

      <div className="relative w-full sm:max-w-3xl max-h-[86dvh] flex flex-col rounded-t-2xl sm:rounded-2xl ui-modal-panel overflow-hidden pb-safe">
        {/* Header */}
        <div className="flex items-start justify-between gap-3 px-4 sm:px-6 pt-5 pb-3.5 border-b border-[var(--border-gold-subtle)]">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[var(--bg-gold-soft)] border border-[var(--border-gold)] flex items-center justify-center text-[var(--text-accent)] shrink-0">
              <Search className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <h2
                id="quick-guild-search-title"
                className="text-base sm:text-lg font-bold text-[var(--text-primary)] truncate"
              >
                {t.quickSearchTitle}
              </h2>
              <p className="text-xs text-[var(--text-muted)] truncate">
                {t.quickSearchSubtitle}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            title={t.closeModal}
            aria-label={t.closeModal}
            className="w-9 h-9 rounded-xl border border-[var(--border-gold-subtle)] bg-[var(--bg-input)] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--border-gold-strong)] hover:bg-[var(--bg-hover)] active:scale-95 transition-all cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Kingdom Filter & Search Bar */}
        <div className="px-4 sm:px-6 pt-3.5 pb-3 space-y-3 border-b border-[var(--border-gold-subtle)] bg-[var(--bg-surface-alt)]">
          <div className="grid grid-cols-3 gap-1.5">
            {KINGDOM_IDS.map((kId) => {
              const active = kId === selectedKingdom;
              return (
                <button
                  key={kId}
                  type="button"
                  onClick={() => setSelectedKingdom(kId)}
                  className={`min-h-[40px] px-2.5 py-2 rounded-lg border text-xs font-bold transition-colors cursor-pointer whitespace-nowrap truncate ${
                    active
                      ? 'bg-[var(--btn-gold-bg)] border-[var(--btn-gold-bg)] text-[var(--btn-gold-text)]'
                      : 'bg-[var(--bg-surface)] border-[var(--border-gold)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--border-gold-strong)]'
                  }`}
                >
                  {getKingdomLabel(kId, language)}
                </button>
              );
            })}
          </div>

          <form
            onSubmit={(e) => {
              e.preventDefault();
              if (filteredGuilds.length === 1) {
                onSelectGuild(selectedKingdom, filteredGuilds[0].id);
                onClose();
              }
            }}
            className="flex items-center gap-2"
          >
            <div className="relative flex-1 min-w-0">
              <Search className="w-4 h-4 text-[var(--text-subtle)] absolute start-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                ref={inputRef}
                type="text"
                inputMode="search"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder={t.quickSearchPlaceholder}
                className="ui-input min-h-[44px] ps-10 pe-10 py-2.5 text-sm"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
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

        {/* Circular Guild Profiles Results */}
        <div className="flex-1 overflow-y-auto p-4 sm:p-6">
          {loading ? (
            <div className="py-12 flex items-center justify-center">
              <Loader2 className="w-6 h-6 animate-spin text-[var(--text-accent)]" />
            </div>
          ) : error ? (
            <div className="py-8 text-center text-sm text-[var(--alert-error-text)]">
              {error}
            </div>
          ) : filteredGuilds.length === 0 ? (
            <div className="py-10 text-center space-y-1.5">
              <Landmark className="w-8 h-8 mx-auto text-[var(--text-faint)]" />
              <p className="text-sm font-bold text-[var(--text-primary)]">
                {searchQuery ? t.noSearchMatches : t.noGuildsTitle}
              </p>
              <p className="text-xs text-[var(--text-muted)]">
                {searchQuery ? t.tryAnotherGuild : t.noGuildsDesc}
              </p>
            </div>
          ) : (
            <div className="grid grid-cols-3 sm:grid-cols-4 gap-3 sm:gap-4">
              {filteredGuilds.map((guild) => (
                <button
                  key={guild.id}
                  type="button"
                  onClick={() => {
                    onSelectGuild(selectedKingdom, guild.id);
                    onClose();
                  }}
                  className="group flex flex-col items-center text-center p-2.5 rounded-xl border border-transparent hover:border-[var(--border-gold)] hover:bg-[var(--bg-hover)] transition-colors cursor-pointer"
                >
                  <div className="relative mb-2 p-1 rounded-full border-2 border-[var(--gold-border)] group-hover:border-[var(--text-accent)] transition-colors">
                    <GuildCrestAvatar
                      name={guild.name}
                      imageUrl={guild.imageUrl || fallbackGuildBanner}
                      sizeClass="w-14 h-14 sm:w-16 sm:h-16"
                    />
                  </div>
                  <span className="text-xs sm:text-sm font-bold text-[var(--text-primary)] group-hover:text-[var(--text-accent)] transition-colors line-clamp-1 max-w-full">
                    {guild.name}
                  </span>
                  <span className="mt-0.5 inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-muted)] tabular-nums">
                    <Users className="w-3 h-3 shrink-0" />
                    <span>{guild.memberCount}</span>
                  </span>
                </button>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
