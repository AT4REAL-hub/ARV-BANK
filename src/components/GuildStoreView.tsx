import { useMemo, useState } from 'react';
import { motion } from 'motion/react';
import {
  AlertTriangle,
  ArrowLeft,
  ArrowRight,
  ArrowUpDown,
  ChevronDown,
  ChevronUp,
  Eye,
  Info,
  RotateCcw,
  Search,
  Sparkles,
  Store,
  X,
} from 'lucide-react';
import {
  GUILD_STORE_CATEGORIES,
  GUILD_STORE_ITEMS,
  getStoreCategoryById,
  type GuildStoreCategoryId,
  type GuildStoreItem,
} from '../data/guild-store';
import { useAppPreferences } from '../contexts/AppPreferencesContext';
import { GuildStoreIcon } from './GuildStoreIcon';
import { GuildStoreItemModal } from './GuildStoreItemModal';

type StoreSortMode = 'default' | 'price-asc' | 'price-desc';

interface GuildStoreViewProps {
  onBackHome: () => void;
}

function normalizeSearchText(value: string): string {
  return value
    .trim()
    .toLowerCase()
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[\u064B-\u065F\u0670]/g, '');
}

export function GuildStoreView({ onBackHome }: GuildStoreViewProps) {
  const { t, dir, language } = useAppPreferences();
  const isEn = language === 'en';
  const BackArrow = dir === 'rtl' ? ArrowRight : ArrowLeft;

  const [selectedCategory, setSelectedCategory] = useState<'all' | GuildStoreCategoryId>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [sortMode, setSortMode] = useState<StoreSortMode>('default');
  const [expandedNotesIds, setExpandedNotesIds] = useState<Record<string, boolean>>({});
  const [activeItem, setActiveItem] = useState<GuildStoreItem | null>(null);

  const totalCatalogCount = GUILD_STORE_ITEMS.length;

  const filteredAndSortedItems = useMemo(() => {
    const normalizedQuery = normalizeSearchText(searchQuery);

    const matched = GUILD_STORE_ITEMS.filter((item) => {
      if (selectedCategory !== 'all' && item.categoryId !== selectedCategory) {
        return false;
      }
      if (!normalizedQuery) return true;

      const cat = getStoreCategoryById(item.categoryId);
      const haystack = normalizeSearchText(
        [
          item.titleAr,
          item.titleEn,
          item.shortDescAr,
          item.shortDescEn,
          item.priceDisplayAr,
          item.priceTierSummaryAr || '',
          cat?.titleAr || '',
          cat?.titleEn || '',
          ...item.notes.map((n) => `${n.textAr} ${n.textEn}`),
        ].join(' '),
      );

      return haystack.includes(normalizedQuery);
    });

    if (sortMode === 'price-asc') {
      return [...matched].sort(
        (a, b) => a.priceNumeric - b.priceNumeric || a.order - b.order,
      );
    }
    if (sortMode === 'price-desc') {
      return [...matched].sort(
        (a, b) => b.priceNumeric - a.priceNumeric || a.order - b.order,
      );
    }
    return [...matched].sort((a, b) => a.order - b.order);
  }, [selectedCategory, searchQuery, sortMode]);

  const categoryCounts = useMemo(() => {
    const map: Record<GuildStoreCategoryId, number> = {
      visits: 0,
      titles: 0,
      appearance: 0,
      protection: 0,
      admin_services: 0,
      media: 0,
      ranks: 0,
    };
    for (const item of GUILD_STORE_ITEMS) {
      map[item.categoryId] += 1;
    }
    return map;
  }, []);

  const showGroupedByCategory =
    selectedCategory === 'all' &&
    sortMode === 'default' &&
    searchQuery.trim().length === 0;

  const toggleExpandedNotes = (itemId: string) => {
    setExpandedNotesIds((prev) => ({
      ...prev,
      [itemId]: !prev[itemId],
    }));
  };

  const renderProductCard = (item: GuildStoreItem) => {
    const category = getStoreCategoryById(item.categoryId);
    const title = isEn ? item.titleEn : item.titleAr;
    const desc = isEn ? item.shortDescEn : item.shortDescAr;
    const catName = category ? (isEn ? category.titleEn : category.titleAr) : '';
    const hasWarnings = item.notes.some((n) => n.severity === 'warning');
    const isLongNotes =
      item.notes.length > 2 || item.notes.some((n) => n.textAr.length > 78);
    const isExpanded = Boolean(expandedNotesIds[item.id]);
    const visibleNotes =
      isLongNotes && !isExpanded ? item.notes.slice(0, 2) : item.notes;

    return (
      <motion.article
        key={item.id}
        layout="position"
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
        onClick={() => setActiveItem(item)}
        className={`group ui-surface rounded-2xl p-5 flex flex-col justify-between gap-4 transition-all duration-200 hover:-translate-y-0.5 hover:border-[var(--border-gold-strong)] cursor-pointer ${
          item.isFreeOrTiered
            ? 'border-[var(--gold-border)] bg-[var(--bg-surface-elevated)]'
            : ''
        }`}
      >
        <div className="space-y-4">
          {/* Card Header */}
          <div className="flex items-start gap-3.5">
            <div
              className={`w-12 h-12 rounded-xl border flex items-center justify-center shrink-0 transition-transform duration-200 group-hover:scale-105 ${
                item.isFreeOrTiered
                  ? 'bg-[var(--gold-bg)] border-[var(--gold-border)] text-[var(--gold-text-strong)]'
                  : hasWarnings
                    ? 'bg-[var(--alert-error-bg)] border-[var(--alert-error-border)] text-[var(--alert-error-icon)]'
                    : 'bg-[var(--bg-gold-soft)] border-[var(--border-gold)] text-[var(--text-accent)]'
              }`}
            >
              <GuildStoreIcon iconKey={item.iconKey} className="w-5 h-5" />
            </div>

            <div className="min-w-0 flex-1 space-y-1">
              <p className="text-[11px] font-semibold text-[var(--text-muted)] truncate">
                {catName}
              </p>
              <h3 className="text-base sm:text-[17px] font-bold text-[var(--text-primary)] leading-snug group-hover:text-[var(--text-accent)] transition-colors">
                {title}
              </h3>
            </div>
          </div>

          {/* Official Price Presentation */}
          {item.isFreeOrTiered ? (
            <div className="rounded-xl p-3.5 bg-[var(--gold-bg)] border border-[var(--gold-border)] space-y-1.5">
              <div className="flex items-center justify-between gap-2">
                <span className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--gold-text-strong)]">
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.guildStoreFreeBadgeLabel}</span>
                </span>
                <span className="font-mono tabular-nums text-xs font-bold text-[var(--gold-text)]">
                  0 → 30K×2
                </span>
              </div>
              <p className="text-xs sm:text-[13px] font-semibold text-[var(--text-primary)] leading-relaxed">
                {isEn ? item.priceTierSummaryEn : item.priceTierSummaryAr}
              </p>
            </div>
          ) : (
            <div className="rounded-xl px-3.5 py-2.5 bg-[var(--bg-inset)] border border-[var(--border-gold-subtle)] flex items-baseline justify-between gap-3">
              <span className="text-xs font-semibold text-[var(--text-muted)]">
                {t.guildStoreOfficialPriceLabel}
              </span>
              <span className="font-mono tabular-nums text-lg sm:text-xl font-bold text-[var(--gold-text-strong)]">
                {isEn ? item.priceDisplayEn : item.priceDisplayAr}
              </span>
            </div>
          )}

          {/* Short Description */}
          <p className="text-xs sm:text-sm text-[var(--text-body)] leading-relaxed">
            {desc}
          </p>

          {/* Smart Notes Section (Shown ONLY for items that have explicit notes/conditions) */}
          {item.notes.length > 0 && (
            <div
              onClick={(e) => e.stopPropagation()}
              className={`rounded-xl p-3 border space-y-2 ${
                hasWarnings
                  ? 'bg-[var(--alert-error-bg)] border-[var(--alert-error-border)]'
                  : 'bg-[var(--bg-inset)] border-[var(--border-gold-subtle)]'
              }`}
            >
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 text-xs font-bold ${
                    hasWarnings
                      ? 'text-[var(--alert-error-text)]'
                      : 'text-[var(--text-primary)]'
                  }`}
                >
                  {hasWarnings ? (
                    <AlertTriangle className="w-3.5 h-3.5 text-[var(--alert-error-icon)] shrink-0" />
                  ) : (
                    <Info className="w-3.5 h-3.5 text-[var(--text-accent)] shrink-0" />
                  )}
                  <span>{t.guildStoreNotesHeading}</span>
                </span>

                {isLongNotes && (
                  <button
                    type="button"
                    onClick={() => toggleExpandedNotes(item.id)}
                    className={`inline-flex items-center gap-1 text-[11px] font-bold hover:underline cursor-pointer shrink-0 ${
                      hasWarnings
                        ? 'text-[var(--alert-error-text)]'
                        : 'text-[var(--text-accent)]'
                    }`}
                  >
                    <span>
                      {isExpanded ? t.guildStoreCollapseNotes : t.guildStoreExpandNotes}
                    </span>
                    {isExpanded ? (
                      <ChevronUp className="w-3.5 h-3.5" />
                    ) : (
                      <ChevronDown className="w-3.5 h-3.5" />
                    )}
                  </button>
                )}
              </div>

              <ul className="space-y-1.5">
                {visibleNotes.map((note, idx) => {
                  const text = isEn ? note.textEn : note.textAr;
                  const noteIsWarning = note.severity === 'warning';
                  return (
                    <li
                      key={idx}
                      className={`text-xs leading-relaxed flex items-start gap-2 ${
                        noteIsWarning
                          ? 'font-semibold text-[var(--alert-error-text)]'
                          : 'text-[var(--text-body)]'
                      }`}
                    >
                      <span
                        aria-hidden="true"
                        className="mt-1.5 w-1.5 h-1.5 rounded-full bg-current opacity-70 shrink-0"
                      />
                      <span className={isLongNotes && !isExpanded ? 'line-clamp-2' : ''}>
                        {text}
                      </span>
                    </li>
                  );
                })}
              </ul>
            </div>
          )}
        </div>

        {/* Clean Single Details Action Footer */}
        <div
          onClick={(e) => e.stopPropagation()}
          className="pt-3 border-t border-[var(--border-gold-subtle)]"
        >
          <button
            type="button"
            onClick={() => setActiveItem(item)}
            className="ui-btn ui-btn-gold w-full"
          >
            <Eye className="w-4 h-4 shrink-0" />
            <span>{t.guildStoreDetailsBtn}</span>
          </button>
        </div>
      </motion.article>
    );
  };

  return (
    <div className="w-full max-w-[1380px] mx-auto px-3 sm:px-6 lg:px-8 py-6 sm:py-9 space-y-7">
      {/* Store Royal Top Command Banner */}
      <section className="ui-surface rounded-2xl p-5 sm:p-7 bg-[var(--bg-surface-elevated)] space-y-5">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-4 min-w-0">
            <div className="w-14 h-14 rounded-2xl bg-[var(--gold-bg)] border border-[var(--gold-border)] flex items-center justify-center text-[var(--gold-text-strong)] shrink-0">
              <Store className="w-7 h-7" />
            </div>

            <div className="min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center gap-3 text-xs text-[var(--text-muted)]">
                <button
                  type="button"
                  onClick={onBackHome}
                  className="ui-btn ui-btn-sm ui-btn-secondary"
                >
                  <BackArrow className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.guildStoreBackHome}</span>
                </button>
                <span className="font-medium tabular-nums">
                  {t.guildStoreCountLabel}{' '}
                  <strong className="font-mono text-[var(--text-primary)]">
                    {totalCatalogCount}
                  </strong>{' '}
                  {t.guildStoreItemUnit}
                </span>
              </div>

              <h1 className="text-2xl sm:text-3xl font-bold text-[var(--text-primary)] [text-wrap:balance]">
                {t.guildStoreTitle}
              </h1>

              <p className="text-xs sm:text-sm text-[var(--text-body)] max-w-3xl leading-relaxed">
                {t.guildStoreSubtitle}
              </p>
            </div>
          </div>

          {/* Live Filtered Counter */}
          <div className="self-start lg:self-center rounded-xl px-4 py-2.5 bg-[var(--bg-inset)] border border-[var(--border-gold-subtle)] text-xs sm:text-sm text-[var(--text-muted)] whitespace-nowrap shrink-0 tabular-nums">
            {t.guildStoreShowingCount}{' '}
            <span className="font-mono font-bold text-[var(--text-accent)]">
              {filteredAndSortedItems.length}
            </span>{' '}
            {t.guildStoreOfTotal}{' '}
            <span className="font-mono font-bold text-[var(--text-primary)]">
              {totalCatalogCount}
            </span>
          </div>
        </div>

        {/* Search & Price Sort Controls */}
        <div className="grid grid-cols-1 md:grid-cols-12 gap-3 pt-1">
          <div className="md:col-span-8 lg:col-span-9 relative">
            <Search className="w-4 h-4 text-[var(--text-muted)] absolute top-1/2 -translate-y-1/2 start-3.5 pointer-events-none" />
            <input
              type="search"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder={t.guildStoreSearchPlaceholder}
              aria-label={t.guildStoreSearchPlaceholder}
              className="ui-input ps-10 pe-10 py-2.5 min-h-[44px] text-xs sm:text-sm"
            />
            {searchQuery.length > 0 && (
              <button
                type="button"
                onClick={() => setSearchQuery('')}
                aria-label={t.clearSearchAria}
                title={t.clearSearchAria}
                className="absolute top-1/2 -translate-y-1/2 end-2 w-8 h-8 rounded-lg flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] active:scale-95 transition-all cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="md:col-span-4 lg:col-span-3 flex items-center gap-2 rounded-xl border border-[var(--border-gold)] bg-[var(--bg-input)] px-3.5 min-h-[44px]">
            <ArrowUpDown className="w-4 h-4 text-[var(--text-accent)] shrink-0" />
            <label
              htmlFor="guild-store-sort"
              className="text-xs font-semibold text-[var(--text-muted)] whitespace-nowrap"
            >
              {t.guildStoreSortLabel}:
            </label>
            <select
              id="guild-store-sort"
              value={sortMode}
              onChange={(e) => setSortMode(e.target.value as StoreSortMode)}
              className="w-full bg-transparent text-xs sm:text-sm font-semibold text-[var(--text-primary)] focus:outline-none cursor-pointer"
            >
              <option value="default" className="bg-[var(--bg-surface)] text-[var(--text-primary)]">
                {t.guildStoreSortDefault}
              </option>
              <option value="price-asc" className="bg-[var(--bg-surface)] text-[var(--text-primary)]">
                {t.guildStoreSortPriceAsc}
              </option>
              <option value="price-desc" className="bg-[var(--bg-surface)] text-[var(--text-primary)]">
                {t.guildStoreSortPriceDesc}
              </option>
            </select>
          </div>
        </div>

        {/* Category Filter Bar */}
        <div
          role="tablist"
          aria-label={isEn ? 'Store categories' : 'تصنيفات المتجر'}
          className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1 md:flex-wrap"
        >
          <button
            type="button"
            role="tab"
            aria-selected={selectedCategory === 'all'}
            onClick={() => setSelectedCategory('all')}
            className={`ui-btn ui-btn-sm shrink-0 ${
              selectedCategory === 'all'
                ? 'ui-btn-primary border-transparent'
                : 'ui-btn-secondary text-[var(--text-muted)]'
            }`}
          >
            <span>{t.guildStoreAllCategories}</span>
            <span className="font-mono tabular-nums opacity-80">{totalCatalogCount}</span>
          </button>

          {GUILD_STORE_CATEGORIES.map((cat) => {
            const active = selectedCategory === cat.id;
            return (
              <button
                key={cat.id}
                type="button"
                role="tab"
                aria-selected={active}
                onClick={() => setSelectedCategory(cat.id)}
                className={`ui-btn ui-btn-sm shrink-0 ${
                  active
                    ? 'ui-btn-primary border-transparent'
                    : 'ui-btn-secondary text-[var(--text-muted)]'
                }`}
              >
                <GuildStoreIcon iconKey={cat.iconKey} className="w-3.5 h-3.5 shrink-0" />
                <span>{isEn ? cat.titleEn : cat.titleAr}</span>
                <span className="font-mono tabular-nums opacity-80">
                  {categoryCounts[cat.id]}
                </span>
              </button>
            );
          })}
        </div>
      </section>

      {/* Catalog Display */}
      {filteredAndSortedItems.length === 0 ? (
        <div className="ui-surface rounded-2xl py-14 px-5 text-center space-y-4">
          <p className="text-base sm:text-lg font-bold text-[var(--text-primary)]">
            {t.guildStoreEmptySearch}
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setSelectedCategory('all');
              setSortMode('default');
            }}
            className="ui-btn ui-btn-primary"
          >
            <RotateCcw className="w-4 h-4 shrink-0" />
            <span>{t.guildStoreResetFilters}</span>
          </button>
        </div>
      ) : showGroupedByCategory ? (
        <div className="space-y-9">
          {GUILD_STORE_CATEGORIES.map((cat) => {
            const catItems = filteredAndSortedItems.filter(
              (item) => item.categoryId === cat.id,
            );
            if (catItems.length === 0) return null;

            return (
              <section key={cat.id} className="space-y-4">
                <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-1.5 border-b border-[var(--border-gold-subtle)] pb-3">
                  <div className="flex items-center gap-2.5">
                    <div className="w-9 h-9 rounded-lg bg-[var(--bg-gold-soft)] border border-[var(--border-gold)] flex items-center justify-center text-[var(--text-accent)] shrink-0">
                      <GuildStoreIcon iconKey={cat.iconKey} className="w-4 h-4" />
                    </div>
                    <h2 className="text-lg sm:text-xl font-bold text-[var(--text-primary)]">
                      {isEn ? cat.titleEn : cat.titleAr}
                    </h2>
                  </div>

                  <p className="text-xs sm:text-sm text-[var(--text-muted)]">
                    {isEn ? cat.subtitleEn : cat.subtitleAr}
                  </p>
                </div>

                <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
                  {catItems.map((item) => renderProductCard(item))}
                </div>
              </section>
            );
          })}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-5">
          {filteredAndSortedItems.map((item) => renderProductCard(item))}
        </div>
      )}

      {/* Details Modal */}
      <GuildStoreItemModal item={activeItem} onClose={() => setActiveItem(null)} />
    </div>
  );
}
