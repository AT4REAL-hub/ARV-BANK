import { useCallback, useEffect, useState } from 'react';
import { AlertCircle, Pencil, RefreshCw, Scale } from 'lucide-react';
import { api } from '../api';
import { formatFirestoreUiError } from '../firebase';
import { useAppPreferences } from '../contexts/AppPreferencesContext';
import type { KingdomLaws } from '../types';
import { ModalShell } from './ui/ModalShell';
import { SafeLawsContent } from './SafeLawsContent';
import { extractLawsPlainText } from '../lib/laws-sanitizer';

interface LawsModalProps {
  isOpen: boolean;
  canManageLaws?: boolean;
  onClose: () => void;
  onOpenLawsEditor?: () => void;
}

export function LawsModal({
  isOpen,
  canManageLaws = false,
  onClose,
  onOpenLawsEditor,
}: LawsModalProps) {
  const { t, language } = useAppPreferences();
  const [laws, setLaws] = useState<KingdomLaws>({ content: '', updatedAt: null });
  const [isLoading, setIsLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const loadLaws = useCallback(
    async (forceRefresh = false) => {
      setIsLoading(true);
      setError(null);
      try {
        const res = await api.getKingdomLaws({ forceRefresh });
        setLaws(res);
      } catch (err) {
        setError(formatFirestoreUiError(err, language));
      } finally {
        setIsLoading(false);
      }
    },
    [language],
  );

  useEffect(() => {
    if (isOpen) {
      void loadLaws(false);
    }
  }, [isOpen, loadLaws]);

  const hasContent = Boolean(
    laws.content && extractLawsPlainText(laws.content).trim().length > 0,
  );

  const formattedUpdatedDate = (() => {
    if (!laws.updatedAt) return null;
    try {
      const date = new Date(laws.updatedAt);
      if (Number.isNaN(date.getTime())) return null;
      return date.toLocaleString(language === 'en' ? 'en-US' : 'ar-SA', {
        year: 'numeric',
        month: 'short',
        day: 'numeric',
        hour: '2-digit',
        minute: '2-digit',
      });
    } catch {
      return null;
    }
  })();

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      title={t.lawsModalTitle}
      icon={<Scale className="w-4 h-4" />}
      maxWidthClass="max-w-3xl lg:max-w-4xl"
      labelledById="kingdom-laws-modal-title"
    >
      <div className="space-y-4">
        {isLoading ? (
          <div className="py-10 space-y-3" aria-live="polite" aria-label={t.lawsLoading}>
            <div className="h-4 w-3/4 rounded bg-[var(--bg-surface-alt)] animate-pulse" />
            <div className="h-4 w-full rounded bg-[var(--bg-surface-alt)] animate-pulse" />
            <div className="h-4 w-5/6 rounded bg-[var(--bg-surface-alt)] animate-pulse" />
            <div className="h-4 w-2/3 rounded bg-[var(--bg-surface-alt)] animate-pulse" />
          </div>
        ) : error ? (
          <div className="p-4 rounded-xl bg-[var(--alert-error-bg)] border border-[var(--alert-error-border)] text-[var(--alert-error-text)] text-xs sm:text-sm flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <AlertCircle className="w-4 h-4 text-[var(--alert-error-icon)] shrink-0" />
              <span>{error}</span>
            </div>
            <button
              type="button"
              onClick={() => void loadLaws(true)}
              className="ui-btn ui-btn-sm ui-btn-danger shrink-0"
            >
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{t.retry}</span>
            </button>
          </div>
        ) : !hasContent ? (
          <div className="ui-surface-inset rounded-xl py-12 px-5 text-center space-y-2.5">
            <div className="w-11 h-11 mx-auto rounded-xl bg-[var(--bg-gold-soft)] border border-[var(--border-gold)] flex items-center justify-center text-[var(--text-accent)]">
              <Scale className="w-5 h-5" />
            </div>
            <p className="text-base sm:text-lg font-bold text-[var(--text-primary)]">
              {t.noPublishedLaws}
            </p>
            <p className="text-xs sm:text-sm text-[var(--text-muted)] max-w-md mx-auto">
              {t.noPublishedLawsSub}
            </p>
          </div>
        ) : (
          <div className="space-y-3">
            {formattedUpdatedDate && (
              <p className="text-xs text-[var(--text-subtle)]">
                {t.lawsLastUpdated} <span className="font-mono tabular-nums">{formattedUpdatedDate}</span>
              </p>
            )}
            <div className="ui-surface-inset rounded-xl p-4 sm:p-6 max-h-[58dvh] overflow-y-auto overscroll-contain">
              <SafeLawsContent content={laws.content} />
            </div>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2.5 pt-3 border-t border-[var(--border-gold-subtle)]">
          {canManageLaws && onOpenLawsEditor ? (
            <button
              type="button"
              onClick={() => {
                onClose();
                onOpenLawsEditor();
              }}
              className="ui-btn ui-btn-primary"
            >
              <Pencil className="w-4 h-4 shrink-0" />
              <span>{t.lawsEditBtn}</span>
            </button>
          ) : (
            <span />
          )}

          <button
            type="button"
            onClick={onClose}
            className="ui-btn ui-btn-secondary"
          >
            <span>{t.closeModal}</span>
          </button>
        </div>
      </div>
    </ModalShell>
  );
}
