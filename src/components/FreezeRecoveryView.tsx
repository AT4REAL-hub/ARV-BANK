import { useState } from 'react';
import { AlertCircle, Landmark, Lock, LogOut, Snowflake, Unlock } from 'lucide-react';
import type { AdminUser, FreezeState } from '../types';
import { useAppPreferences } from '../contexts/AppPreferencesContext';
import { formatFirestoreUiError } from '../firebase';

interface FreezeRecoveryViewProps {
  admin: AdminUser;
  freezeState: FreezeState;
  onDeactivateFreeze: () => Promise<void>;
  onVisitBanks: () => void;
  onLogout: () => void;
}

export function FreezeRecoveryView({
  admin,
  freezeState,
  onDeactivateFreeze,
  onVisitBanks,
  onLogout,
}: FreezeRecoveryViewProps) {
  const { t, language } = useAppPreferences();
  const [isDeactivating, setIsDeactivating] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleUnfreeze = async () => {
    setError(null);
    setIsDeactivating(true);
    try {
      await onDeactivateFreeze();
    } catch (err) {
      setError(formatFirestoreUiError(err, language));
    } finally {
      setIsDeactivating(false);
    }
  };

  return (
    <div className="w-full max-w-2xl mx-auto px-3 sm:px-6 py-10 sm:py-16">
      <div className="ui-modal-panel rounded-2xl p-6 sm:p-8 space-y-6">
        <div className="flex flex-col items-center text-center space-y-3.5">
          <div className="w-14 h-14 rounded-2xl ui-freeze-banner flex items-center justify-center">
            <Snowflake className="w-7 h-7 text-[var(--freeze-icon)]" />
          </div>

          <span className="inline-flex items-center gap-2 px-3.5 py-2 rounded-xl ui-freeze-banner text-xs font-bold leading-relaxed">
            <Lock className="w-3.5 h-3.5 text-[var(--freeze-icon)] shrink-0" />
            <span>{t.freezeNotEditableMsg}</span>
          </span>

          <h1 className="text-xl sm:text-2xl font-bold text-[var(--text-primary)]">
            {t.freezeRecoveryTitle}
          </h1>

          <p className="text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed max-w-lg">
            {t.freezeRecoverySubtitle}
          </p>
        </div>

        <div className="ui-surface-inset rounded-xl divide-y divide-[var(--border-gold-subtle)] text-xs sm:text-sm">
          <div className="p-4 flex flex-wrap items-center justify-between gap-2">
            <span className="text-[var(--text-muted)]">{t.adminActiveLabel}</span>
            <span dir="ltr" className="font-mono font-semibold text-[var(--text-primary)]">
              {admin.email}
            </span>
          </div>
          {freezeState.updatedByEmail && (
            <div className="p-4 flex flex-wrap items-center justify-between gap-2">
              <span className="text-[var(--text-muted)]">{t.freezeLastUpdatedBy}</span>
              <span dir="ltr" className="font-mono text-[var(--text-secondary)]">
                {freezeState.updatedByEmail}
              </span>
            </div>
          )}
        </div>

        {error && (
          <div
            role="alert"
            className="p-3.5 rounded-lg bg-[var(--alert-error-bg)] border border-[var(--alert-error-border)] text-[var(--alert-error-text)] text-xs sm:text-sm flex items-start gap-2.5"
          >
            <AlertCircle className="w-4 h-4 text-[var(--alert-error-icon)] shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        <div className="space-y-3 pt-1">
          <button
            type="button"
            disabled={isDeactivating}
            onClick={handleUnfreeze}
            className="ui-btn ui-btn-lg ui-btn-gold w-full"
          >
            <Unlock className="w-4 h-4 sm:w-5 sm:h-5 shrink-0" />
            <span>{isDeactivating ? t.deactivatingFreeze : t.deactivateFreezeBtn}</span>
          </button>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <button
              type="button"
              disabled={isDeactivating}
              onClick={onVisitBanks}
              className="ui-btn ui-btn-secondary w-full"
            >
              <Landmark className="w-4 h-4 text-[var(--text-accent)] shrink-0" />
              <span>{t.visitBanksFrozenCta}</span>
            </button>

            <button
              type="button"
              disabled={isDeactivating}
              onClick={onLogout}
              className="ui-btn ui-btn-danger w-full"
            >
              <LogOut className="w-4 h-4 shrink-0" />
              <span>{t.secureLogout}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
