import { useEffect, useRef, useState, type ChangeEvent, type FormEvent } from 'react';
import {
  KeyRound,
  UserCog,
  CheckCircle2,
  AlertCircle,
  LogOut,
  Eye,
  EyeOff,
  ShieldCheck,
  Unlock,
  Sun,
  Moon,
  Globe,
  Image as ImageIcon,
  RotateCcw,
  Users,
  Download,
  Upload,
} from 'lucide-react';
import { api } from '../../api';
import { formatFirestoreUiError } from '../../firebase';
import {
  KINGDOMS,
  KINGDOM_IDS,
  MAIN_HERO_ADMIN_EMAIL,
  getKingdomLabel,
  getKingdomShortName,
  type KingdomId,
} from '../../kingdoms';
import type { AdminUser, SiteBrandingImages, SiteImageSlot } from '../../types';
import { ImagePickerField } from '../ImagePickerField';
import { useAppPreferences } from '../../contexts/AppPreferencesContext';
import { AdminEmailsPanel } from './AdminEmailsPanel';

interface AdminAccountSettingsProps {
  admin: AdminUser;
  brandingImages?: SiteBrandingImages;
  onUpdateBrandingImage?: (slot: SiteImageSlot, imageDataUrl: string | null) => Promise<string>;
  onAdminUpdated: (admin: AdminUser) => void;
  onLogout: () => void;
}

export function AdminAccountSettings({
  admin,
  brandingImages,
  onUpdateBrandingImage,
  onAdminUpdated,
  onLogout,
}: AdminAccountSettingsProps) {
  const {
    theme,
    setTheme,
    language,
    setLanguage,
    t,
    bankSupervisors,
    applyBankSupervisors,
  } = useAppPreferences();

  // Vault password state
  const [currentPasswordForPw, setCurrentPasswordForPw] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [confirmPassword, setConfirmPassword] = useState('');
  const [showCurrentPw, setShowCurrentPw] = useState(false);
  const [showNewPw, setShowNewPw] = useState(false);
  const [showConfirmPw, setShowConfirmPw] = useState(false);
  const [isSavingPassword, setIsSavingPassword] = useState(false);
  const [pwError, setPwError] = useState<string | null>(null);
  const [pwSuccess, setPwSuccess] = useState<string | null>(null);

  // Manager display title state
  const [managerTitle, setManagerTitle] = useState(admin.username);
  const [isSavingTitle, setIsSavingTitle] = useState(false);
  const [titleError, setTitleError] = useState<string | null>(null);
  const [titleSuccess, setTitleSuccess] = useState<string | null>(null);

  // Exclusive Main Bank & Kingdom Images State (bankadmin4real@gmail.com only)
  const [pendingSlotImages, setPendingSlotImages] = useState<Partial<Record<SiteImageSlot, string>>>(
    {},
  );
  const [savingSlot, setSavingSlot] = useState<SiteImageSlot | null>(null);
  const [brandImageError, setBrandImageError] = useState<string | null>(null);
  const [brandImageSuccess, setBrandImageSuccess] = useState<string | null>(null);

  // Exclusive Kingdom Bank Supervisors State (bankadmin4real@gmail.com only)
  const [supervisorInputs, setSupervisorInputs] = useState<Record<KingdomId, string>>({
    elite: bankSupervisors.elite,
    yumir: bankSupervisors.yumir,
    south: bankSupervisors.south,
  });
  const [isSavingSupervisors, setIsSavingSupervisors] = useState(false);
  const [supervisorsError, setSupervisorsError] = useState<string | null>(null);
  const [supervisorsSuccess, setSupervisorsSuccess] = useState<string | null>(null);

  useEffect(() => {
    setSupervisorInputs({
      elite: bankSupervisors.elite,
      yumir: bankSupervisors.yumir,
      south: bankSupervisors.south,
    });
  }, [bankSupervisors]);

  // JSON Backup export & restore state
  const [isExporting, setIsExporting] = useState(false);
  const [exportError, setExportError] = useState<string | null>(null);
  const [exportSuccess, setExportSuccess] = useState<string | null>(null);
  const [pendingRestorePayload, setPendingRestorePayload] = useState<{
    fileName: string;
    data: unknown;
  } | null>(null);
  const [isRestoring, setIsRestoring] = useState(false);
  const restoreInputRef = useRef<HTMLInputElement | null>(null);

  const handleSelectRestoreFile = async (e: ChangeEvent<HTMLInputElement>) => {
    setExportError(null);
    setExportSuccess(null);
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    try {
      const text = await file.text();
      const parsed = JSON.parse(text);
      if (!parsed || typeof parsed !== 'object') {
        throw new Error('ملف النسخة الاحتياطية غير صالح.');
      }
      setPendingRestorePayload({ fileName: file.name, data: parsed });
    } catch {
      setExportError('تعذر قراءة ملف النسخة الاحتياطية. تأكد من أنه ملف JSON صحيح.');
    }
  };

  const handleConfirmRestoreBackup = async () => {
    if (!pendingRestorePayload) return;
    setExportError(null);
    setExportSuccess(null);
    setIsRestoring(true);
    try {
      const stats = await api.restoreBackupJson(pendingRestorePayload.data);
      setPendingRestorePayload(null);
      setExportSuccess(
        `تمت الاستعادة بنجاح: ${stats.restoredGuilds} نقابة، ${stats.restoredRoyals} أعضاء ملكيين، ${stats.restoredMembers} عضو نقابة.`,
      );
      setTimeout(() => window.location.reload(), 900);
    } catch (err) {
      setExportError(formatFirestoreUiError(err, language));
    } finally {
      setIsRestoring(false);
    }
  };

  const handleExportJsonBackup = async () => {
    setExportError(null);
    setExportSuccess(null);
    setIsExporting(true);
    try {
      const [
        eliteGuilds,
        yumirGuilds,
        southGuilds,
        royalRes,
        branding,
        supervisors,
        kingdomSettings,
        freezeState,
      ] = await Promise.all([
        api.getGuilds('elite', { forceRefresh: true }),
        api.getGuilds('yumir', { forceRefresh: true }),
        api.getGuilds('south', { forceRefresh: true }),
        api.getRoyalMembers(undefined, { forceRefresh: true }),
        api.getSiteBrandingImages({ forceRefresh: true }),
        api.getBankSupervisors({ forceRefresh: true }),
        api.getKingdomSettings({ forceRefresh: true }),
        api.getFreezeState({ forceServer: true }),
      ]);

      const allGuilds = [...eliteGuilds.guilds, ...yumirGuilds.guilds, ...southGuilds.guilds];
      const guildDetails = await Promise.all(
        allGuilds.map(async (g) => {
          try {
            const detail = await api.getGuildDetail(g.id, { forceRefresh: true });
            return {
              guild: detail.guild,
              members: detail.guildMembers,
            };
          } catch {
            return { guild: g, members: [] };
          }
        }),
      );

      const backupPayload = {
        app: 'ARIVANIA BANK',
        version: '2.0',
        exportedAt: new Date().toISOString(),
        exportedBy: admin.email,
        freezeState,
        siteSettings: {
          brandingImages: branding,
          bankSupervisors: supervisors,
        },
        kingdomSettings,
        royalMembers: royalRes.royalMembers,
        guildsData: guildDetails,
      };

      const jsonStr = JSON.stringify(backupPayload, null, 2);
      const blob = new Blob([jsonStr], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `arivania_bank_backup_${new Date().toISOString().replace(/[:.]/g, '-')}.json`;
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);

      setExportSuccess('تم تحميل نسخة احتياطية بصيغة JSON للبنك بنجاح.');
    } catch (err) {
      setExportError(formatFirestoreUiError(err, language));
    } finally {
      setIsExporting(false);
    }
  };

  const handleSaveSupervisors = async (e: FormEvent) => {
    e.preventDefault();
    if (!admin.canEditLandingAndKingdomImages) return;
    setSupervisorsError(null);
    setSupervisorsSuccess(null);
    setIsSavingSupervisors(true);
    try {
      const updated = await api.updateBankSupervisors({
        elite: supervisorInputs.elite.trim(),
        yumir: supervisorInputs.yumir.trim(),
        south: supervisorInputs.south.trim(),
      });
      applyBankSupervisors(updated);
      setSupervisorsSuccess(t.bankSupervisorsSavedNote);
    } catch (err) {
      setSupervisorsError(formatFirestoreUiError(err, language));
    } finally {
      setIsSavingSupervisors(false);
    }
  };

  const handleSaveSlotImage = async (slot: SiteImageSlot, imageDataUrl: string | null) => {
    if (!onUpdateBrandingImage || !admin.canEditLandingAndKingdomImages) return;
    setBrandImageError(null);
    setBrandImageSuccess(null);
    setSavingSlot(slot);
    try {
      await onUpdateBrandingImage(slot, imageDataUrl);
      setPendingSlotImages((prev) => {
        const next = { ...prev };
        delete next[slot];
        return next;
      });
      setBrandImageSuccess(t.brandImageSavedNote);
    } catch (err) {
      setBrandImageError(formatFirestoreUiError(err, language));
    } finally {
      setSavingSlot(null);
    }
  };

  const handlePasswordSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setPwError(null);
    setPwSuccess(null);

    if (admin.vaultLockEnabled && !currentPasswordForPw) {
      setPwError(t.pwCurrentRequired);
      return;
    }
    if (newPassword.length < 8) {
      setPwError(t.pwMinLength);
      return;
    }
    if (newPassword !== confirmPassword) {
      setPwError(t.pwMismatch);
      return;
    }

    setIsSavingPassword(true);
    try {
      const updated = await api.updateVaultPassword({
        currentPassword: currentPasswordForPw,
        newPassword,
        confirmPassword,
      });
      onAdminUpdated(updated);
      setCurrentPasswordForPw('');
      setNewPassword('');
      setConfirmPassword('');
      setPwSuccess(t.pwSavedSuccess);
    } catch (err) {
      setPwError(formatFirestoreUiError(err, language));
    } finally {
      setIsSavingPassword(false);
    }
  };

  const handleDisableVaultLock = async () => {
    setPwError(null);
    setPwSuccess(null);
    if (!currentPasswordForPw) {
      setPwError(t.pwDisableRequired);
      return;
    }

    setIsSavingPassword(true);
    try {
      const updated = await api.disableVaultPassword(currentPasswordForPw);
      onAdminUpdated(updated);
      setCurrentPasswordForPw('');
      setNewPassword('');
      setConfirmPassword('');
      setPwSuccess(t.pwDisabledSuccess);
    } catch (err) {
      setPwError(formatFirestoreUiError(err, language));
    } finally {
      setIsSavingPassword(false);
    }
  };

  const handleTitleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setTitleError(null);
    setTitleSuccess(null);

    if (managerTitle.trim().length < 2) {
      setTitleError(t.managerTitleMinError);
      return;
    }

    setIsSavingTitle(true);
    try {
      const updated = await api.updateManagerTitle(managerTitle);
      onAdminUpdated(updated);
      setTitleSuccess(t.managerTitleSuccess);
    } catch (err) {
      setTitleError(formatFirestoreUiError(err, language));
    } finally {
      setIsSavingTitle(false);
    }
  };

  const brandSlots: Array<{
    slot: SiteImageSlot;
    label: string;
    currentUrl: string;
    fallbackType: 'royal' | 'guild';
  }> = brandingImages
    ? [
        {
          slot: 'landing',
          label: t.brandImagesLandingLabel,
          currentUrl: brandingImages.landingImageUrl,
          fallbackType: 'royal',
        },
        ...KINGDOMS.map((k) => ({
          slot: `kingdom_${k.id}` as SiteImageSlot,
          label: getKingdomLabel(k.id, language),
          currentUrl: brandingImages.kingdomImages[k.id] || k.defaultBannerUrl,
          fallbackType: 'guild' as const,
        })),
      ]
    : [];

  const canBackupRestore =
    admin.role === 'global' ||
    admin.email?.trim().toLowerCase() === 'bankadmin4real@gmail.com' ||
    admin.email?.trim().toLowerCase() === 'm962hj@gmail.com';

  const isExclusiveEmailOwner =
    admin.email?.trim().toLowerCase() === MAIN_HERO_ADMIN_EMAIL;

  return (
    <div className="w-full space-y-6">
      {/* Control Center Header */}
      <div className="ui-surface rounded-2xl p-5 sm:p-6 bg-[var(--bg-surface-elevated)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-xl bg-[var(--bg-gold-soft)] border border-[var(--border-gold)] flex items-center justify-center text-[var(--text-accent)] shrink-0">
            <ShieldCheck className="w-6 h-6" />
          </div>
          <div className="min-w-0 space-y-0.5">
            <h2 className="text-lg sm:text-xl font-bold text-[var(--text-primary)] truncate">
              {t.accountSettingsTitle}
            </h2>
            <p className="text-xs font-mono text-[var(--text-subtle)] truncate" dir="ltr">
              {admin.email}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={onLogout}
          className="ui-btn ui-btn-danger shrink-0 w-full sm:w-auto"
        >
          <LogOut className="w-4 h-4 shrink-0" />
          <span>{t.secureLogout}</span>
        </button>
      </div>

      {/* Exclusive Admin Emails Management (bankadmin4real@gmail.com ONLY) */}
      {isExclusiveEmailOwner && <AdminEmailsPanel />}

      {/* Top Grid: Appearance & Display Name */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-5 items-stretch">
        {/* Appearance & Language Controls */}
        <section className="ui-surface rounded-2xl p-5 sm:p-6 flex flex-col justify-between space-y-5">
          <div className="border-b border-[var(--border-gold-subtle)] pb-3 flex items-center gap-2">
            <Globe className="w-4 h-4 text-[var(--text-accent)] shrink-0" />
            <h3 className="text-base font-bold text-[var(--text-primary)]">
              {t.appearancePrefsTitle}
            </h3>
          </div>

          <div className="space-y-4">
            <div className="space-y-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-body)]">
                {theme === 'dark' ? (
                  <Moon className="w-3.5 h-3.5 text-[var(--text-accent)]" />
                ) : (
                  <Sun className="w-3.5 h-3.5 text-[var(--text-accent)]" />
                )}
                <span>{t.themeLabel}</span>
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setTheme('dark')}
                  className={`flex items-center justify-center gap-1.5 min-h-[42px] py-2.5 px-3 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                    theme === 'dark'
                      ? 'bg-[var(--btn-gold-bg)] border-transparent text-[var(--btn-gold-text)]'
                      : 'bg-[var(--bg-input)] border-[var(--border-gold)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Moon className="w-3.5 h-3.5" />
                  <span>{t.themeDark}</span>
                </button>
                <button
                  type="button"
                  onClick={() => setTheme('light')}
                  className={`flex items-center justify-center gap-1.5 min-h-[42px] py-2.5 px-3 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                    theme === 'light'
                      ? 'bg-[var(--btn-gold-bg)] border-transparent text-[var(--btn-gold-text)]'
                      : 'bg-[var(--bg-input)] border-[var(--border-gold)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  <Sun className="w-3.5 h-3.5" />
                  <span>{t.themeLight}</span>
                </button>
              </div>
            </div>

            <div className="space-y-2">
              <span className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-body)]">
                <Globe className="w-3.5 h-3.5 text-[var(--text-accent)]" />
                <span>{t.languageLabel}</span>
              </span>
              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => setLanguage('ar')}
                  className={`min-h-[42px] py-2.5 px-3 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                    language === 'ar'
                      ? 'bg-[var(--btn-gold-bg)] border-transparent text-[var(--btn-gold-text)]'
                      : 'bg-[var(--bg-input)] border-[var(--border-gold)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {t.langArabic}
                </button>
                <button
                  type="button"
                  onClick={() => setLanguage('en')}
                  className={`min-h-[42px] py-2.5 px-3 rounded-lg border text-xs font-semibold transition-colors cursor-pointer ${
                    language === 'en'
                      ? 'bg-[var(--btn-gold-bg)] border-transparent text-[var(--btn-gold-text)]'
                      : 'bg-[var(--bg-input)] border-[var(--border-gold)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                  }`}
                >
                  {t.langEnglish}
                </button>
              </div>
            </div>
          </div>
        </section>

        {/* Manager Display Title */}
        <form
          onSubmit={handleTitleSubmit}
          className="ui-surface rounded-2xl p-5 sm:p-6 flex flex-col justify-between space-y-4"
        >
          <div className="space-y-4">
            <div className="flex items-center gap-2 border-b border-[var(--border-gold-subtle)] pb-3">
              <UserCog className="w-4 h-4 text-[var(--text-accent)]" />
              <h3 className="text-base font-bold text-[var(--text-primary)]">
                {t.managerTitleHeading}
              </h3>
            </div>

            {titleError && (
              <div
                role="alert"
                className="p-3 rounded-lg bg-[var(--alert-error-bg)] border border-[var(--alert-error-border)] text-[var(--alert-error-text)] text-xs flex items-start gap-2"
              >
                <AlertCircle className="w-4 h-4 text-[var(--alert-error-icon)] shrink-0 mt-0.5" />
                <span>{titleError}</span>
              </div>
            )}

            {titleSuccess && (
              <div
                role="status"
                className="p-3 rounded-lg bg-[var(--alert-success-bg)] border border-[var(--alert-success-border)] text-[var(--alert-success-text)] text-xs flex items-start gap-2"
              >
                <CheckCircle2 className="w-4 h-4 text-[var(--alert-success-icon)] shrink-0 mt-0.5" />
                <span>{titleSuccess}</span>
              </div>
            )}

            <div>
              <label
                htmlFor="settings-title"
                className="block text-xs font-semibold text-[var(--text-body)] mb-1.5"
              >
                {t.managerTitleLabel}
              </label>
              <input
                id="settings-title"
                type="text"
                value={managerTitle}
                onChange={(e) => setManagerTitle(e.target.value)}
                className="ui-input px-3.5 py-2.5 text-sm"
              />
            </div>
          </div>

          <button
            type="submit"
            disabled={isSavingTitle}
            className="ui-btn ui-btn-gold w-full sm:w-auto self-start"
          >
            <UserCog className="w-4 h-4 shrink-0" />
            <span>{isSavingTitle ? t.updatingLabel : t.saveNameBtn}</span>
          </button>
        </form>
      </div>

      {/* JSON Snapshot Backup & Restore */}
      {canBackupRestore && (
        <section className="ui-surface rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <div className="w-10 h-10 rounded-lg bg-[var(--gold-bg)] border border-[var(--gold-border)] flex items-center justify-center text-[var(--gold-text-strong)] shrink-0">
                <Download className="w-5 h-5" />
              </div>
              <div className="min-w-0">
                <p className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
                  {t.verifiedAdminCardTitle}
                </p>
                <p className="text-xs text-[var(--text-subtle)] truncate font-mono" dir="ltr">
                  {admin.email}
                </p>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-2.5 shrink-0">
              <input
                ref={restoreInputRef}
                type="file"
                accept=".json,application/json"
                onChange={(e) => void handleSelectRestoreFile(e)}
                className="hidden"
              />
              <button
                type="button"
                disabled={isExporting || isRestoring}
                onClick={() => void handleExportJsonBackup()}
                className="ui-btn ui-btn-gold"
              >
                <Download className="w-4 h-4 shrink-0" />
                <span>
                  {isExporting
                    ? language === 'en'
                      ? 'Exporting...'
                      : 'جاري تصدير النسخة...'
                    : language === 'en'
                      ? 'Download JSON Backup'
                      : 'تحميل نسخة احتياطية JSON'}
                </span>
              </button>
              <button
                type="button"
                disabled={isExporting || isRestoring}
                onClick={() => restoreInputRef.current?.click()}
                className="ui-btn ui-btn-secondary"
              >
                <Upload className="w-4 h-4 shrink-0 text-[var(--text-accent)]" />
                <span>
                  {isRestoring
                    ? language === 'en'
                      ? 'Restoring...'
                      : 'جاري الاستعادة...'
                    : language === 'en'
                      ? 'Restore Backup'
                      : 'استعادة نسخة احتياطية'}
                </span>
              </button>
            </div>
          </div>

          {exportError && (
            <div className="p-3 rounded-lg bg-[var(--alert-error-bg)] border border-[var(--alert-error-border)] text-[var(--alert-error-text)] text-xs flex items-center gap-2">
              <AlertCircle className="w-4 h-4 text-[var(--alert-error-icon)] shrink-0" />
              <span>{exportError}</span>
            </div>
          )}

          {exportSuccess && (
            <div className="p-3 rounded-lg bg-[var(--alert-success-bg)] border border-[var(--alert-success-border)] text-[var(--alert-success-text)] text-xs flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-[var(--alert-success-icon)] shrink-0" />
              <span>{exportSuccess}</span>
            </div>
          )}

          {pendingRestorePayload && (
            <div className="p-3.5 rounded-lg border border-[var(--alert-error-border)] bg-[var(--alert-error-bg)] flex flex-wrap items-center justify-between gap-3 text-xs">
              <span className="text-[var(--alert-error-text)] font-medium">
                {language === 'en'
                  ? `Current data will be replaced with: ${pendingRestorePayload.fileName}`
                  : `سيتم استبدال البيانات الحالية بمحتوى: ${pendingRestorePayload.fileName}`}
              </span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={isRestoring}
                  onClick={() => void handleConfirmRestoreBackup()}
                  className="ui-btn ui-btn-sm ui-btn-gold"
                >
                  {language === 'en' ? 'Confirm Restore' : 'تأكيد الاستعادة'}
                </button>
                <button
                  type="button"
                  disabled={isRestoring}
                  onClick={() => setPendingRestorePayload(null)}
                  className="ui-btn ui-btn-sm ui-btn-secondary"
                >
                  {t.cancel}
                </button>
              </div>
            </div>
          )}
        </section>
      )}

      {/* Vault Password Security */}
      <form onSubmit={handlePasswordSubmit} className="ui-surface rounded-2xl p-5 sm:p-6 space-y-5">
        <div className="flex items-center justify-between gap-2 border-b border-[var(--border-gold-subtle)] pb-3">
          <div className="flex items-center gap-2.5">
            <KeyRound className="w-5 h-5 text-[var(--text-accent)]" />
            <h3 className="text-base sm:text-lg font-bold text-[var(--text-primary)]">
              {admin.vaultLockEnabled ? t.changeVaultPwTitle : t.setVaultPwTitle}
            </h3>
          </div>
          <span className="text-xs font-semibold text-[var(--text-subtle)]">
            {admin.vaultLockEnabled ? t.enabledLabel : t.optionalLabel}
          </span>
        </div>

        {pwError && (
          <div
            role="alert"
            className="p-3.5 rounded-lg bg-[var(--alert-error-bg)] border border-[var(--alert-error-border)] text-[var(--alert-error-text)] text-sm flex items-start gap-2.5"
          >
            <AlertCircle className="w-4 h-4 text-[var(--alert-error-icon)] shrink-0 mt-0.5" />
            <span>{pwError}</span>
          </div>
        )}

        {pwSuccess && (
          <div
            role="status"
            className="p-3.5 rounded-lg bg-[var(--alert-success-bg)] border border-[var(--alert-success-border)] text-[var(--alert-success-text)] text-sm flex items-start gap-2.5"
          >
            <CheckCircle2 className="w-4 h-4 text-[var(--alert-success-icon)] shrink-0 mt-0.5" />
            <span>{pwSuccess}</span>
          </div>
        )}

        {admin.vaultLockEnabled && (
          <div>
            <label htmlFor="pw-current" className="block text-sm font-medium text-[var(--text-body)] mb-1.5">
              {t.currentPwLabel}
            </label>
            <div className="relative">
              <input
                id="pw-current"
                type={showCurrentPw ? 'text' : 'password'}
                autoComplete="current-password"
                value={currentPasswordForPw}
                onChange={(e) => setCurrentPasswordForPw(e.target.value)}
                placeholder={t.currentPwPlaceholder}
                className="ui-input px-3.5 py-2.5 pl-11 text-sm"
                dir="ltr"
              />
              <button
                type="button"
                onClick={() => setShowCurrentPw((v) => !v)}
                aria-label={showCurrentPw ? t.hidePassword : t.showPassword}
                className="absolute inset-y-0 left-0 px-3 flex items-center text-[var(--text-subtle)] hover:text-[var(--text-accent)] cursor-pointer"
              >
                {showCurrentPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label htmlFor="pw-new" className="block text-sm font-medium text-[var(--text-body)] mb-1.5">
              {t.newPwLabel}
            </label>
            <div className="relative">
              <input
                id="pw-new"
                type={showNewPw ? 'text' : 'password'}
                autoComplete="new-password"
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                placeholder={t.newPwPlaceholder}
                className="ui-input px-3.5 py-2.5 pl-11 text-sm"
                dir="ltr"
              />
              <button
                type="button"
                onClick={() => setShowNewPw((v) => !v)}
                aria-label={showNewPw ? t.hidePassword : t.showPassword}
                className="absolute inset-y-0 left-0 px-3 flex items-center text-[var(--text-subtle)] hover:text-[var(--text-accent)] cursor-pointer"
              >
                {showNewPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>

          <div>
            <label htmlFor="pw-confirm" className="block text-sm font-medium text-[var(--text-body)] mb-1.5">
              {t.confirmPwLabel}
            </label>
            <div className="relative">
              <input
                id="pw-confirm"
                type={showConfirmPw ? 'text' : 'password'}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder={t.confirmPwPlaceholder}
                className="ui-input px-3.5 py-2.5 pl-11 text-sm"
                dir="ltr"
              />
              <button
                type="button"
                onClick={() => setShowConfirmPw((v) => !v)}
                aria-label={showConfirmPw ? t.hidePassword : t.showPassword}
                className="absolute inset-y-0 left-0 px-3 flex items-center text-[var(--text-subtle)] hover:text-[var(--text-accent)] cursor-pointer"
              >
                {showConfirmPw ? <EyeOff className="w-4 h-4" /> : <Eye className="w-4 h-4" />}
              </button>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <button
            type="submit"
            disabled={isSavingPassword}
            className="ui-btn ui-btn-gold"
          >
            <KeyRound className="w-4 h-4 shrink-0" />
            <span>
              {isSavingPassword
                ? t.saving
                : admin.vaultLockEnabled
                  ? t.changePwBtn
                  : t.saveEnablePwBtn}
            </span>
          </button>

          {admin.vaultLockEnabled && (
            <button
              type="button"
              disabled={isSavingPassword}
              onClick={handleDisableVaultLock}
              className="ui-btn ui-btn-secondary"
            >
              <Unlock className="w-4 h-4 shrink-0" />
              <span>{t.disableVaultBtn}</span>
            </button>
          )}
        </div>
      </form>

      {/* Exclusive Main Bank & 3 Kingdoms Image Manager (Single-Elevation Hairline Grid) */}
      {admin.canEditLandingAndKingdomImages && brandingImages && onUpdateBrandingImage && (
        <section className="ui-surface rounded-2xl overflow-hidden">
          <div className="p-5 sm:p-6 border-b border-[var(--border-gold-subtle)] flex items-center gap-2.5 bg-[var(--bg-surface-elevated)]">
            <ImageIcon className="w-5 h-5 text-[var(--text-accent)]" />
            <h3 className="text-base sm:text-lg font-bold text-[var(--text-primary)]">
              {t.brandImagesPanelTitle}
            </h3>
          </div>

          {(brandImageError || brandImageSuccess) && (
            <div className="px-5 pt-4 sm:px-6 space-y-2">
              {brandImageError && (
                <div
                  role="alert"
                  className="p-3.5 rounded-lg bg-[var(--alert-error-bg)] border border-[var(--alert-error-border)] text-[var(--alert-error-text)] text-sm flex items-start gap-2.5"
                >
                  <AlertCircle className="w-4 h-4 text-[var(--alert-error-icon)] shrink-0 mt-0.5" />
                  <span>{brandImageError}</span>
                </div>
              )}

              {brandImageSuccess && (
                <div
                  role="status"
                  className="p-3.5 rounded-lg bg-[var(--alert-success-bg)] border border-[var(--alert-success-border)] text-[var(--alert-success-text)] text-sm flex items-start gap-2.5"
                >
                  <CheckCircle2 className="w-4 h-4 text-[var(--alert-success-icon)] shrink-0 mt-0.5" />
                  <span>{brandImageSuccess}</span>
                </div>
              )}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 divide-y md:divide-x md:rtl:divide-x-reverse divide-[var(--border-gold-subtle)]">
            {brandSlots.map((item) => {
              const pending = pendingSlotImages[item.slot] ?? '';
              const isBusy = savingSlot === item.slot;
              return (
                <div key={item.slot} className="p-5 sm:p-6 space-y-3">
                  <ImagePickerField
                    label={item.label}
                    currentImageUrl={item.currentUrl}
                    pendingDataUrl={pending}
                    removeRequested={false}
                    onSelectDataUrl={(url) =>
                      setPendingSlotImages((prev) => ({ ...prev, [item.slot]: url }))
                    }
                    onRequestRemove={() => void handleSaveSlotImage(item.slot, null)}
                    fallbackType={item.fallbackType}
                  />

                  <div className="flex flex-wrap items-center gap-2">
                    {pending && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => void handleSaveSlotImage(item.slot, pending)}
                        className="ui-btn ui-btn-sm ui-btn-gold flex-1"
                      >
                        {isBusy ? t.saving : t.saveChanges}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => void handleSaveSlotImage(item.slot, null)}
                      className="ui-btn ui-btn-sm ui-btn-secondary"
                    >
                      <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                      <span>{t.resetDefaultImageBtn}</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Exclusive Kingdom Bank Supervisors Editor */}
      {admin.canEditLandingAndKingdomImages && (
        <form onSubmit={handleSaveSupervisors} className="ui-surface rounded-2xl p-5 sm:p-6 space-y-5">
          <div className="flex items-center gap-2.5 border-b border-[var(--border-gold-subtle)] pb-3">
            <Users className="w-5 h-5 text-[var(--text-accent)]" />
            <h3 className="text-base sm:text-lg font-bold text-[var(--text-primary)]">
              {t.bankSupervisorsHeading}
            </h3>
          </div>

          {supervisorsError && (
            <div
              role="alert"
              className="p-3.5 rounded-lg bg-[var(--alert-error-bg)] border border-[var(--alert-error-border)] text-[var(--alert-error-text)] text-sm flex items-start gap-2.5"
            >
              <AlertCircle className="w-4 h-4 text-[var(--alert-error-icon)] shrink-0 mt-0.5" />
              <span>{supervisorsError}</span>
            </div>
          )}

          {supervisorsSuccess && (
            <div
              role="status"
              className="p-3.5 rounded-lg bg-[var(--alert-success-bg)] border border-[var(--alert-success-border)] text-[var(--alert-success-text)] text-sm flex items-start gap-2.5"
            >
              <CheckCircle2 className="w-4 h-4 text-[var(--alert-success-icon)] shrink-0 mt-0.5" />
              <span>{supervisorsSuccess}</span>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
            {KINGDOM_IDS.map((kId) => (
              <div key={kId}>
                <label
                  htmlFor={`settings-sup-${kId}`}
                  className="block text-sm font-medium text-[var(--text-body)] mb-1.5"
                >
                  {t.bankSupervisorPrefix} {getKingdomShortName(kId, language)}
                </label>
                <input
                  id={`settings-sup-${kId}`}
                  type="text"
                  maxLength={80}
                  value={supervisorInputs[kId]}
                  onChange={(e) =>
                    setSupervisorInputs((prev) => ({ ...prev, [kId]: e.target.value }))
                  }
                  placeholder={t.supervisorInputPlaceholder}
                  className="ui-input px-3.5 py-2.5 text-sm"
                />
              </div>
            ))}
          </div>

          <button
            type="submit"
            disabled={isSavingSupervisors}
            className="ui-btn ui-btn-gold"
          >
            <Users className="w-4 h-4 shrink-0" />
            <span>{isSavingSupervisors ? t.saving : t.saveChanges}</span>
          </button>
        </form>
      )}
    </div>
  );
}
