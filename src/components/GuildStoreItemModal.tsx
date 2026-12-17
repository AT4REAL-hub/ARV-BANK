import { AlertTriangle, Info, Sparkles, X } from 'lucide-react';
import { getStoreCategoryById, type GuildStoreItem } from '../data/guild-store';
import { useAppPreferences } from '../contexts/AppPreferencesContext';
import { ModalShell } from './ui/ModalShell';
import { GuildStoreIcon } from './GuildStoreIcon';

interface GuildStoreItemModalProps {
  item: GuildStoreItem | null;
  onClose: () => void;
}

export function GuildStoreItemModal({ item, onClose }: GuildStoreItemModalProps) {
  const { t, language } = useAppPreferences();
  const isEn = language === 'en';

  if (!item) {
    return null;
  }

  const category = getStoreCategoryById(item.categoryId);
  const title = isEn ? item.titleEn : item.titleAr;
  const desc = isEn ? item.shortDescEn : item.shortDescAr;
  const catLabel = category ? (isEn ? category.titleEn : category.titleAr) : '';

  return (
    <ModalShell
      isOpen={Boolean(item)}
      onClose={onClose}
      title={title}
      subtitle={catLabel}
      icon={<GuildStoreIcon iconKey={item.iconKey} className="w-4 h-4" />}
      maxWidthClass="max-w-xl"
      labelledById="guild-store-item-modal-title"
    >
      <div className="space-y-5">
        {/* Official Price & Summary Block */}
        <div
          className={`rounded-xl p-4 sm:p-5 space-y-3 border ${
            item.isFreeOrTiered
              ? 'bg-[var(--gold-bg)] border-[var(--gold-border)]'
              : 'ui-surface-inset'
          }`}
        >
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="space-y-1.5 min-w-0">
              <p className="text-xs font-semibold text-[var(--text-muted)] flex items-center gap-1.5">
                {item.isFreeOrTiered && (
                  <Sparkles className="w-3.5 h-3.5 text-[var(--gold-text-strong)] shrink-0" />
                )}
                <span>{t.guildStoreOfficialPriceLabel}</span>
              </p>

              {item.isFreeOrTiered ? (
                <div className="space-y-1">
                  <p className="text-base sm:text-lg font-bold text-[var(--gold-text-strong)]">
                    {isEn ? item.priceDisplayEn : item.priceDisplayAr}
                  </p>
                  <p className="text-xs sm:text-sm text-[var(--text-body)] leading-relaxed">
                    {isEn ? item.priceTierSummaryEn : item.priceTierSummaryAr}
                  </p>
                </div>
              ) : (
                <p className="font-mono tabular-nums text-2xl sm:text-3xl font-bold text-[var(--gold-text-strong)]">
                  {isEn ? item.priceDisplayEn : item.priceDisplayAr}
                </p>
              )}
            </div>

            {item.isFreeOrTiered && (
              <span className="self-start sm:self-center text-xs font-bold text-[var(--gold-text-strong)] shrink-0">
                {t.guildStoreFreeBadgeLabel}
              </span>
            )}
          </div>

          <p className="text-xs sm:text-sm text-[var(--text-body)] leading-relaxed pt-3 border-t border-[var(--border-gold-subtle)]">
            {desc}
          </p>
        </div>

        {/* Notes & Conditions (Rendered ONLY when the item actually has conditions) */}
        {item.notes.length > 0 && (
          <div className="space-y-2.5">
            <div className="flex items-center gap-2 text-xs sm:text-sm font-bold text-[var(--text-primary)]">
              <Info className="w-4 h-4 text-[var(--text-accent)] shrink-0" />
              <span>{t.guildStoreNotesHeading}</span>
            </div>

            <div className="space-y-2">
              {item.notes.map((note, idx) => {
                const isWarning = note.severity === 'warning';
                return (
                  <div
                    key={idx}
                    className={`rounded-xl p-3.5 border text-xs sm:text-sm flex items-start gap-2.5 leading-relaxed ${
                      isWarning
                        ? 'bg-[var(--alert-error-bg)] border-[var(--alert-error-border)] text-[var(--alert-error-text)] font-semibold'
                        : 'ui-surface-inset text-[var(--text-body)]'
                    }`}
                  >
                    {isWarning ? (
                      <AlertTriangle className="w-4 h-4 text-[var(--alert-error-icon)] shrink-0 mt-0.5" />
                    ) : (
                      <Info className="w-4 h-4 text-[var(--text-accent)] shrink-0 mt-0.5" />
                    )}
                    <span>{isEn ? note.textEn : note.textAr}</span>
                  </div>
                );
              })}
            </div>
          </div>
        )}

        <div className="flex items-center justify-end pt-3 border-t border-[var(--border-gold-subtle)]">
          <button
            type="button"
            onClick={onClose}
            className="ui-btn ui-btn-secondary w-full sm:w-auto"
          >
            <X className="w-4 h-4 shrink-0" />
            <span>{t.closeModal}</span>
          </button>
        </div>
      </div>
    </ModalShell>
  );
}
