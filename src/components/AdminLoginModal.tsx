import { useState, type FormEvent } from 'react';
import { Eye, EyeOff, Lock, AlertCircle, ShieldCheck, KeyRound, Snowflake } from 'lucide-react';
import { api } from '../api';
import { formatFirestoreUiError } from '../firebase';
import type { AdminUser, SubAdminSession } from '../types';
import { RoyalWordmark } from './RoyalVisuals';
import { ModalShell } from './ui/ModalShell';
import { useAppPreferences } from '../contexts/AppPreferencesContext';

interface AdminLoginModalProps {
  isOpen: boolean;
  isFrozen?: boolean;
  onClose: () => void;
  onSuccess: (admin: AdminUser) => void;
  onSubAdminSuccess: (session: SubAdminSession) => void;
}

const MAX_CODE_ATTEMPTS = 5;
const COOLDOWN_MS = 30_000;

export function AdminLoginModal({
  isOpen,
  isFrozen = false,
  onClose,
  onSuccess,
  onSubAdminSuccess,
}: AdminLoginModalProps) {
  const { t, language } = useAppPreferences();
  const [loginMode, setLoginMode] = useState<'super' | 'subadmin'>('super');
  const [pendingAdmin, setPendingAdmin] = useState<AdminUser | null>(null);
  const [vaultPassword, setVaultPassword] = useState('');
  const [showPassword, setShowPassword] = useState(false);

  const [subAdminCode, setSubAdminCode] = useState('');
  const [failedAttempts, setFailedAttempts] = useState(0);
  const [lockedUntil, setLockedUntil] = useState<number>(0);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const effectiveMode = isFrozen ? 'super' : loginMode;

  const handleGoogleLogin = async () => {
    setError(null);
    setIsSubmitting(true);
    try {
      const result = await api.signInAdminWithGoogle();
      if (result.requiresVaultUnlock) {
        setPendingAdmin(result.admin);
        setVaultPassword('');
      } else {
        setPendingAdmin(null);
        onSuccess(result.admin);
      }
    } catch (err) {
      const msg = formatFirestoreUiError(err, language);
      if (msg.toLowerCase().includes('popup-closed-by-user')) {
        setError(t.loginPopupClosed);
      } else {
        setError(msg);
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleVaultUnlock = async (e: FormEvent) => {
    e.preventDefault();
    if (!pendingAdmin) return;
    setError(null);

    if (!vaultPassword) {
      setError(t.vaultPasswordRequired);
      return;
    }

    setIsSubmitting(true);
    try {
      const ok = await api.verifySecondaryVaultPassword(vaultPassword);
      if (!ok) {
        setError(t.vaultPasswordInvalid);
        return;
      }
      const unlockedAdmin = pendingAdmin;
      setPendingAdmin(null);
      setVaultPassword('');
      onSuccess(unlockedAdmin);
    } catch (err) {
      setError(formatFirestoreUiError(err, language));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleSubAdminSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (isFrozen) {
      setError(t.freezeNotEditableMsg);
      return;
    }
    setError(null);

    const now = Date.now();
    if (lockedUntil > now) {
      setError(t.subAdminRateLimitError);
      return;
    }

    const cleaned = subAdminCode.replace(/\D/g, '').slice(0, 4);
    if (!/^\d{4}$/.test(cleaned)) {
      setError(
        language === 'en'
          ? 'Please enter a valid 4-digit numeric code.'
          : 'يرجى إدخال كود مكون من 4 أرقام صحيحة.',
      );
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await api.signInSubAdminWithCode(cleaned);
      setFailedAttempts(0);
      setLockedUntil(0);
      setSubAdminCode('');
      onSubAdminSuccess(res.session);
    } catch (err) {
      const nextFailures = failedAttempts + 1;
      if (nextFailures >= MAX_CODE_ATTEMPTS) {
        setFailedAttempts(0);
        setLockedUntil(Date.now() + COOLDOWN_MS);
        setError(t.subAdminRateLimitError);
      } else {
        setFailedAttempts(nextFailures);
        setError(formatFirestoreUiError(err, language));
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleClose = () => {
    if (isSubmitting) return;
    setPendingAdmin(null);
    setVaultPassword('');
    setSubAdminCode('');
    setError(null);
    onClose();
  };

  const modalTitle = pendingAdmin
    ? t.loginVaultTitle
    : isFrozen
      ? t.freezeGlobalRecoveryLogin
      : t.loginTitle;

  const modalIcon = isFrozen ? (
    <Snowflake className="w-4 h-4" />
  ) : pendingAdmin ? (
    <ShieldCheck className="w-4 h-4" />
  ) : effectiveMode === 'subadmin' ? (
    <KeyRound className="w-4 h-4" />
  ) : (
    <Lock className="w-4 h-4" />
  );

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={handleClose}
      title={modalTitle}
      subtitle={t.loginSubtitle}
      icon={modalIcon}
      disableClose={isSubmitting}
      labelledById="admin-login-title"
    >
      <div className="space-y-4">
        <div className="text-center pb-1">
          <RoyalWordmark className="text-xs" />
        </div>

        {isFrozen && (
          <div className="p-3.5 rounded-xl ui-freeze-banner text-xs sm:text-sm flex items-start gap-2.5">
            <Snowflake className="w-4 h-4 text-[var(--freeze-icon)] shrink-0 mt-0.5" />
            <span>{t.freezeBlockedSubAdminNotice}</span>
          </div>
        )}

        {!pendingAdmin && !isFrozen && (
          <div className="grid grid-cols-2 gap-1.5 p-1 rounded-xl bg-[var(--bg-input)] border border-[var(--border-gold)]">
            <button
              type="button"
              onClick={() => {
                setLoginMode('super');
                setError(null);
              }}
              className={`min-h-[40px] py-2 px-3 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                effectiveMode === 'super'
                  ? 'bg-[var(--btn-gold-bg)] text-[var(--btn-gold-text)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {t.loginModeSuper}
            </button>
            <button
              type="button"
              onClick={() => {
                setLoginMode('subadmin');
                setError(null);
              }}
              className={`min-h-[40px] py-2 px-3 text-xs font-bold rounded-lg transition-colors cursor-pointer ${
                effectiveMode === 'subadmin'
                  ? 'bg-[var(--btn-gold-bg)] text-[var(--btn-gold-text)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {t.loginModeSubAdmin}
            </button>
          </div>
        )}

        {error && (
          <div
            role="alert"
            className="p-3.5 rounded-lg bg-[var(--alert-error-bg)] border border-[var(--alert-error-border)] text-[var(--alert-error-text)] text-xs sm:text-sm flex items-start gap-2.5"
          >
            <AlertCircle className="w-4 h-4 text-[var(--alert-error-icon)] shrink-0 mt-0.5" />
            <span>{error}</span>
          </div>
        )}

        {!pendingAdmin ? (
          effectiveMode === 'super' ? (
            <div className="space-y-3 pt-1">
              <button
                type="button"
                onClick={handleGoogleLogin}
                disabled={isSubmitting}
                className="ui-btn ui-btn-lg ui-btn-gold w-full"
              >
                <ShieldCheck className="w-4 h-4 shrink-0" />
                <span>{isSubmitting ? t.verifyingGoogle : t.loginWithGoogle}</span>
              </button>

              <button
                type="button"
                onClick={handleClose}
                className="ui-btn ui-btn-secondary w-full"
              >
                {t.cancel}
              </button>
            </div>
          ) : (
            <form onSubmit={handleSubAdminSubmit} className="space-y-4">
              <div>
                <label
                  htmlFor="subadmin-code"
                  className="block text-sm font-medium text-[var(--text-body)] mb-1.5"
                >
                  {t.subAdminCodeLabel}
                </label>
                <input
                  id="subadmin-code"
                  type="text"
                  inputMode="numeric"
                  autoComplete="one-time-code"
                  maxLength={4}
                  value={subAdminCode}
                  onChange={(e) => {
                    const digits = e.target.value.replace(/\D/g, '').slice(0, 4);
                    setSubAdminCode(digits);
                  }}
                  placeholder={t.subAdminCodePlaceholder}
                  className="ui-input px-4 py-3 text-center text-2xl font-mono font-bold tracking-[0.5em] text-[var(--text-primary)]"
                  dir="ltr"
                />
              </div>

              <div className="pt-1 flex flex-col gap-2.5">
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="ui-btn ui-btn-lg ui-btn-gold w-full"
                >
                  <KeyRound className="w-4 h-4 shrink-0" />
                  <span>{isSubmitting ? t.subAdminVerifying : t.subAdminLoginBtn}</span>
                </button>

                <button
                  type="button"
                  onClick={handleClose}
                  className="ui-btn ui-btn-secondary w-full"
                >
                  {t.cancel}
                </button>
              </div>
            </form>
          )
        ) : (
          <form onSubmit={handleVaultUnlock} className="space-y-4">
            <div
              className="p-3 rounded-lg bg-[var(--bg-input)] border border-[var(--border-gold)] text-xs font-mono text-[var(--text-muted)] text-center"
              dir="ltr"
            >
              {pendingAdmin.email}
            </div>

            <div>
              <label
                htmlFor="vault-password"
                className="block text-sm font-medium text-[var(--text-body)] mb-1.5"
              >
                {t.vaultPasswordLabel}
              </label>
              <div className="relative">
                <input
                  id="vault-password"
                  type={showPassword ? 'text' : 'password'}
                  autoComplete="current-password"
                  value={vaultPassword}
                  onChange={(e) => setVaultPassword(e.target.value)}
                  placeholder={t.vaultPasswordPlaceholder}
                  className="ui-input px-3.5 py-2.5 pl-11 text-sm"
                  dir="ltr"
                />
                <button
                  type="button"
                  onClick={() => setShowPassword((prev) => !prev)}
                  aria-label={showPassword ? t.hidePassword : t.showPassword}
                  className="absolute inset-y-0 left-0 px-3 flex items-center text-[var(--text-subtle)] hover:text-[var(--text-accent)] transition-colors cursor-pointer"
                >
                  {showPassword ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
                </button>
              </div>
            </div>

            <div className="pt-2 flex items-center gap-3 border-t border-[var(--border-gold-subtle)]">
              <button
                type="submit"
                disabled={isSubmitting}
                className="ui-btn ui-btn-gold flex-1"
              >
                {isSubmitting ? t.unlocking : t.unlockDashboard}
              </button>
              <button
                type="button"
                onClick={async () => {
                  await api.logout();
                  handleClose();
                }}
                className="ui-btn ui-btn-secondary"
              >
                {t.switchAccount}
              </button>
            </div>
          </form>
        )}
      </div>
    </ModalShell>
  );
}
