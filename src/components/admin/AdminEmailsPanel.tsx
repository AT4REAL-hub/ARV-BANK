import { useCallback, useEffect, useState, type FormEvent } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  Crown,
  Landmark,
  Lock,
  MailPlus,
  Pencil,
  Plus,
  RefreshCw,
  ShieldCheck,
  Trash2,
  X,
} from 'lucide-react';
import { api } from '../../api';
import { formatFirestoreUiError } from '../../firebase';
import { KINGDOM_IDS, getKingdomLabel, type KingdomId } from '../../kingdoms';
import type { ManagedAdminRecord } from '../../types';
import { useAppPreferences } from '../../contexts/AppPreferencesContext';

export function AdminEmailsPanel() {
  const { t, language } = useAppPreferences();

  const [legacyAdmins, setLegacyAdmins] = useState<ManagedAdminRecord[]>([]);
  const [managedAdmins, setManagedAdmins] = useState<ManagedAdminRecord[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);

  // Add form state
  const [newEmail, setNewEmail] = useState('');
  const [newRole, setNewRole] = useState<'global' | 'kingdom'>('kingdom');
  const [newKingdom, setNewKingdom] = useState<KingdomId>('elite');
  const [newNote, setNewNote] = useState('');

  // Inline edit state
  const [editingTargetEmail, setEditingTargetEmail] = useState<string | null>(null);
  const [editEmail, setEditEmail] = useState('');
  const [editRole, setEditRole] = useState<'global' | 'kingdom'>('kingdom');
  const [editKingdom, setEditKingdom] = useState<KingdomId>('elite');
  const [editNote, setEditNote] = useState('');

  // Delete confirmation inline state
  const [confirmDeleteEmail, setConfirmDeleteEmail] = useState<string | null>(null);

  const loadDirectory = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const res = await api.getManagedAdmins();
      setLegacyAdmins(res.legacyAdmins);
      setManagedAdmins(res.managedAdmins);
    } catch (err) {
      setError(formatFirestoreUiError(err, language));
    } finally {
      setIsLoading(false);
    }
  }, [language]);

  useEffect(() => {
    void loadDirectory();
  }, [loadDirectory]);

  const handleAddAdmin = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setSuccess(null);

    const cleanedEmail = newEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanedEmail)) {
      setError(t.adminEmailInvalidError);
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await api.addManagedAdmin({
        email: cleanedEmail,
        role: newRole,
        assignedKingdom: newRole === 'kingdom' ? newKingdom : null,
        note: newNote.trim(),
      });
      setLegacyAdmins(res.legacyAdmins);
      setManagedAdmins(res.managedAdmins);
      setNewEmail('');
      setNewNote('');
      setSuccess(t.adminEmailSavedSuccess);
    } catch (err) {
      setError(formatFirestoreUiError(err, language));
    } finally {
      setIsSubmitting(false);
    }
  };

  const beginEdit = (entry: ManagedAdminRecord) => {
    setError(null);
    setSuccess(null);
    setConfirmDeleteEmail(null);
    setEditingTargetEmail(entry.email);
    setEditEmail(entry.email);
    setEditRole(entry.role);
    setEditKingdom(entry.assignedKingdom || 'elite');
    setEditNote(entry.note || '');
  };

  const handleSaveEdit = async (entry: ManagedAdminRecord) => {
    setError(null);
    setSuccess(null);

    const cleanedEmail = editEmail.trim().toLowerCase();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(cleanedEmail)) {
      setError(t.adminEmailInvalidError);
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await api.updateManagedAdmin({
        targetEmail: entry.email,
        email: cleanedEmail,
        role: editRole,
        assignedKingdom: editRole === 'kingdom' ? editKingdom : null,
        note: editNote.trim(),
        active: entry.active,
      });
      setLegacyAdmins(res.legacyAdmins);
      setManagedAdmins(res.managedAdmins);
      setEditingTargetEmail(null);
      setSuccess(t.adminEmailSavedSuccess);
    } catch (err) {
      setError(formatFirestoreUiError(err, language));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleToggleActive = async (entry: ManagedAdminRecord) => {
    setError(null);
    setSuccess(null);
    setIsSubmitting(true);
    try {
      const res = await api.updateManagedAdmin({
        targetEmail: entry.email,
        role: entry.role,
        assignedKingdom: entry.role === 'kingdom' ? entry.assignedKingdom : null,
        note: entry.note,
        active: !entry.active,
      });
      setLegacyAdmins(res.legacyAdmins);
      setManagedAdmins(res.managedAdmins);
      setSuccess(t.adminEmailSavedSuccess);
    } catch (err) {
      setError(formatFirestoreUiError(err, language));
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleDeleteAdmin = async (email: string) => {
    setError(null);
    setSuccess(null);
    setIsSubmitting(true);
    try {
      const res = await api.deleteManagedAdmin(email);
      setLegacyAdmins(res.legacyAdmins);
      setManagedAdmins(res.managedAdmins);
      setConfirmDeleteEmail(null);
      if (editingTargetEmail === email) {
        setEditingTargetEmail(null);
      }
      setSuccess(t.adminEmailSavedSuccess);
    } catch (err) {
      setError(formatFirestoreUiError(err, language));
    } finally {
      setIsSubmitting(false);
    }
  };

  const formatRoleSummary = (record: ManagedAdminRecord) => {
    if (record.role === 'global') {
      return t.adminRoleGlobalOption;
    }
    return `${t.adminRoleKingdomOption} · ${getKingdomLabel(record.assignedKingdom || 'elite', language)}`;
  };

  return (
    <section className="ui-surface rounded-2xl overflow-hidden">
      {/* Header */}
      <div className="p-5 sm:p-6 border-b border-[var(--border-gold-subtle)] bg-[var(--bg-surface-elevated)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[var(--gold-bg)] border border-[var(--gold-border)] flex items-center justify-center text-[var(--gold-text-strong)] shrink-0">
            <MailPlus className="w-5 h-5" />
          </div>
          <div className="min-w-0 space-y-0.5">
            <h3 className="text-base sm:text-lg font-bold text-[var(--text-primary)]">
              {t.adminEmailsTitle}
            </h3>
            <p className="text-xs text-[var(--text-muted)] leading-relaxed">
              {t.adminEmailsSubtitle}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void loadDirectory()}
          disabled={isLoading || isSubmitting}
          className="ui-btn ui-btn-sm ui-btn-secondary shrink-0 self-start sm:self-center"
        >
          <RefreshCw className={`w-3.5 h-3.5 shrink-0 ${isLoading ? 'animate-spin' : ''}`} />
          <span>{t.refreshDataBtn}</span>
        </button>
      </div>

      {/* Feedback */}
      {(error || success) && (
        <div className="px-5 pt-4 sm:px-6 space-y-2">
          {error && (
            <div
              role="alert"
              className="p-3.5 rounded-lg bg-[var(--alert-error-bg)] border border-[var(--alert-error-border)] text-[var(--alert-error-text)] text-xs sm:text-sm flex items-start gap-2"
            >
              <AlertCircle className="w-4 h-4 text-[var(--alert-error-icon)] shrink-0 mt-0.5" />
              <span>{error}</span>
            </div>
          )}
          {success && (
            <div
              role="status"
              className="p-3.5 rounded-lg bg-[var(--alert-success-bg)] border border-[var(--alert-success-border)] text-[var(--alert-success-text)] text-xs sm:text-sm flex items-start gap-2"
            >
              <CheckCircle2 className="w-4 h-4 text-[var(--alert-success-icon)] shrink-0 mt-0.5" />
              <span>{success}</span>
            </div>
          )}
        </div>
      )}

      {/* Add New Admin Email Form */}
      <form
        onSubmit={handleAddAdmin}
        className="p-5 sm:p-6 border-b border-[var(--border-gold-subtle)] space-y-4"
      >
        <h4 className="text-sm font-bold text-[var(--text-primary)] flex items-center gap-2">
          <Plus className="w-4 h-4 text-[var(--text-accent)]" />
          <span>{t.adminEmailsAddTitle}</span>
        </h4>

        <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3.5">
          <div>
            <label
              htmlFor="new-admin-email"
              className="block text-xs font-semibold text-[var(--text-body)] mb-1.5"
            >
              {t.adminEmailLabel}
            </label>
            <input
              id="new-admin-email"
              type="email"
              dir="ltr"
              required
              maxLength={160}
              value={newEmail}
              onChange={(e) => setNewEmail(e.target.value)}
              placeholder={t.adminEmailPlaceholder}
              className="ui-input min-h-[42px] px-3.5 py-2 text-sm font-mono"
            />
          </div>

          <div>
            <label
              htmlFor="new-admin-role"
              className="block text-xs font-semibold text-[var(--text-body)] mb-1.5"
            >
              {t.adminRoleSelectLabel}
            </label>
            <select
              id="new-admin-role"
              value={newRole}
              onChange={(e) => setNewRole(e.target.value === 'global' ? 'global' : 'kingdom')}
              className="ui-input min-h-[42px] px-3 py-2 text-sm"
            >
              <option value="global">{t.adminRoleGlobalOption}</option>
              <option value="kingdom">{t.adminRoleKingdomOption}</option>
            </select>
          </div>

          {newRole === 'kingdom' ? (
            <div>
              <label
                htmlFor="new-admin-kingdom"
                className="block text-xs font-semibold text-[var(--text-body)] mb-1.5"
              >
                {t.adminKingdomSelectLabel}
              </label>
              <select
                id="new-admin-kingdom"
                value={newKingdom}
                onChange={(e) => setNewKingdom(e.target.value as KingdomId)}
                className="ui-input min-h-[42px] px-3 py-2 text-sm"
              >
                {KINGDOM_IDS.map((kId) => (
                  <option key={kId} value={kId}>
                    {getKingdomLabel(kId, language)}
                  </option>
                ))}
              </select>
            </div>
          ) : (
            <div>
              <label
                htmlFor="new-admin-note"
                className="block text-xs font-semibold text-[var(--text-body)] mb-1.5"
              >
                {t.adminNoteLabel}
              </label>
              <input
                id="new-admin-note"
                type="text"
                maxLength={120}
                value={newNote}
                onChange={(e) => setNewNote(e.target.value)}
                placeholder={t.adminNotePlaceholder}
                className="ui-input min-h-[42px] px-3.5 py-2 text-sm"
              />
            </div>
          )}

          {newRole === 'kingdom' && (
            <div>
              <label
                htmlFor="new-admin-note-kingdom"
                className="block text-xs font-semibold text-[var(--text-body)] mb-1.5"
              >
                {t.adminNoteLabel}
              </label>
              <input
                id="new-admin-note-kingdom"
                type="text"
                maxLength={120}
                value={newNote}
                onChange={(e) => setNewNote(e.target.value)}
                placeholder={t.adminNotePlaceholder}
                className="ui-input min-h-[42px] px-3.5 py-2 text-sm"
              />
            </div>
          )}
        </div>

        <button
          type="submit"
          disabled={isSubmitting || isLoading}
          className="ui-btn ui-btn-gold"
        >
          <Plus className="w-4 h-4 shrink-0" />
          <span>{isSubmitting ? t.saving : t.adminEmailAddBtn}</span>
        </button>
      </form>

      {/* Managed Admin Emails Ledger */}
      <div className="border-b border-[var(--border-gold-subtle)]">
        <div className="px-5 sm:px-6 py-3 bg-[var(--bg-surface-alt)] border-b border-[var(--border-gold-subtle)] flex items-center justify-between gap-2">
          <h4 className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">
            {t.adminEmailsManagedTitle}
          </h4>
          <span className="font-mono text-xs tabular-nums text-[var(--text-subtle)]">
            {managedAdmins.length}
          </span>
        </div>

        {isLoading ? (
          <div className="p-6 space-y-2">
            <div className="h-12 rounded-lg bg-[var(--bg-input)] animate-pulse" />
            <div className="h-12 rounded-lg bg-[var(--bg-input)] animate-pulse" />
          </div>
        ) : managedAdmins.length === 0 ? (
          <p className="p-5 sm:p-6 text-xs sm:text-sm text-[var(--text-subtle)]">
            {t.adminEmailsEmpty}
          </p>
        ) : (
          <div className="divide-y divide-[var(--border-gold-subtle)]">
            {managedAdmins.map((entry) => {
              const isEditing = editingTargetEmail === entry.email;
              const isConfirmingDelete = confirmDeleteEmail === entry.email;

              return (
                <div key={entry.email} className="p-4 sm:px-6 space-y-3">
                  {isEditing ? (
                    <div className="space-y-3">
                      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-4 gap-3">
                        <input
                          type="email"
                          dir="ltr"
                          maxLength={160}
                          value={editEmail}
                          onChange={(e) => setEditEmail(e.target.value)}
                          className="ui-input min-h-[40px] px-3 py-2 text-sm font-mono"
                        />
                        <select
                          value={editRole}
                          onChange={(e) =>
                            setEditRole(e.target.value === 'global' ? 'global' : 'kingdom')
                          }
                          className="ui-input min-h-[40px] px-3 py-2 text-sm"
                        >
                          <option value="global">{t.adminRoleGlobalOption}</option>
                          <option value="kingdom">{t.adminRoleKingdomOption}</option>
                        </select>
                        {editRole === 'kingdom' && (
                          <select
                            value={editKingdom}
                            onChange={(e) => setEditKingdom(e.target.value as KingdomId)}
                            className="ui-input min-h-[40px] px-3 py-2 text-sm"
                          >
                            {KINGDOM_IDS.map((kId) => (
                              <option key={kId} value={kId}>
                                {getKingdomLabel(kId, language)}
                              </option>
                            ))}
                          </select>
                        )}
                        <input
                          type="text"
                          maxLength={120}
                          value={editNote}
                          onChange={(e) => setEditNote(e.target.value)}
                          placeholder={t.adminNotePlaceholder}
                          className="ui-input min-h-[40px] px-3 py-2 text-sm"
                        />
                      </div>

                      <div className="flex flex-wrap items-center gap-2">
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => void handleSaveEdit(entry)}
                          className="ui-btn ui-btn-sm ui-btn-gold"
                        >
                          <Check className="w-3.5 h-3.5 shrink-0" />
                          <span>{isSubmitting ? t.saving : t.saveChanges}</span>
                        </button>
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => setEditingTargetEmail(null)}
                          className="ui-btn ui-btn-sm ui-btn-secondary"
                        >
                          <X className="w-3.5 h-3.5 shrink-0" />
                          <span>{t.cancel}</span>
                        </button>
                      </div>
                    </div>
                  ) : (
                    <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
                      <div className="flex items-start gap-3 min-w-0">
                        <div className="w-9 h-9 rounded-lg bg-[var(--bg-input)] border border-[var(--border-gold)] flex items-center justify-center shrink-0 mt-0.5">
                          {entry.role === 'global' ? (
                            <Crown className="w-4 h-4 text-[var(--gold-text)]" />
                          ) : (
                            <Landmark className="w-4 h-4 text-[var(--text-accent)]" />
                          )}
                        </div>
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
                            <span
                              dir="ltr"
                              className="font-mono text-sm font-bold text-[var(--text-primary)] break-all"
                            >
                              {entry.email}
                            </span>
                            <span className="text-[var(--text-subtle)]" aria-hidden="true">
                              ·
                            </span>
                            <span
                              className={`text-xs font-semibold ${
                                entry.active
                                  ? 'text-[var(--alert-success-icon)]'
                                  : 'text-[var(--text-negative)]'
                              }`}
                            >
                              {entry.active ? t.adminEmailActiveLabel : t.adminEmailPausedLabel}
                            </span>
                          </div>
                          <p className="text-xs text-[var(--text-muted)]">
                            {formatRoleSummary(entry)}
                            {entry.note ? ` · ${entry.note}` : ''}
                          </p>
                        </div>
                      </div>

                      <div className="flex flex-wrap items-center gap-2 shrink-0">
                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => void handleToggleActive(entry)}
                          className="ui-btn ui-btn-sm ui-btn-secondary"
                        >
                          {entry.active ? t.adminEmailPauseBtn : t.adminEmailEnableBtn}
                        </button>

                        <button
                          type="button"
                          disabled={isSubmitting}
                          onClick={() => beginEdit(entry)}
                          className="ui-btn ui-btn-sm ui-btn-secondary"
                        >
                          <Pencil className="w-3.5 h-3.5 shrink-0" />
                          <span>{t.editDataBtn}</span>
                        </button>

                        {isConfirmingDelete ? (
                          <>
                            <button
                              type="button"
                              disabled={isSubmitting}
                              onClick={() => void handleDeleteAdmin(entry.email)}
                              className="ui-btn ui-btn-sm ui-btn-danger-solid"
                            >
                              <Trash2 className="w-3.5 h-3.5 shrink-0" />
                              <span>{t.adminEmailDeleteConfirm}</span>
                            </button>
                            <button
                              type="button"
                              disabled={isSubmitting}
                              onClick={() => setConfirmDeleteEmail(null)}
                              className="ui-btn ui-btn-sm ui-btn-secondary"
                            >
                              {t.cancel}
                            </button>
                          </>
                        ) : (
                          <button
                            type="button"
                            disabled={isSubmitting}
                            onClick={() => setConfirmDeleteEmail(entry.email)}
                            className="ui-btn ui-btn-sm ui-btn-danger"
                          >
                            <Trash2 className="w-3.5 h-3.5 shrink-0" />
                            <span>{t.delete}</span>
                          </button>
                        )}
                      </div>
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Protected Legacy / Built-In Accounts (Immutable Read-Only Ledger) */}
      <div>
        <div className="px-5 sm:px-6 py-3 bg-[var(--bg-surface-alt)] border-b border-[var(--border-gold-subtle)] flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Lock className="w-3.5 h-3.5 text-[var(--gold-text)] shrink-0" />
            <h4 className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">
              {t.adminEmailsProtectedTitle}
            </h4>
          </div>
          <span className="font-mono text-xs tabular-nums text-[var(--text-subtle)]">
            {legacyAdmins.length}
          </span>
        </div>

        <div className="divide-y divide-[var(--border-gold-subtle)]">
          {legacyAdmins.map((entry) => (
            <div
              key={entry.email}
              className="px-4 sm:px-6 py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
            >
              <div className="flex items-center gap-3 min-w-0">
                <div className="w-8 h-8 rounded-lg bg-[var(--bg-input)] border border-[var(--border-gold-subtle)] flex items-center justify-center shrink-0">
                  {entry.canManageAdminEmails ? (
                    <ShieldCheck className="w-4 h-4 text-[var(--gold-text-strong)]" />
                  ) : entry.role === 'global' ? (
                    <Crown className="w-4 h-4 text-[var(--gold-text)]" />
                  ) : (
                    <Landmark className="w-4 h-4 text-[var(--text-accent)]" />
                  )}
                </div>
                <div className="min-w-0">
                  <p
                    dir="ltr"
                    className="font-mono text-xs sm:text-sm font-semibold text-[var(--text-primary)] truncate"
                  >
                    {entry.email}
                  </p>
                  <p className="text-xs text-[var(--text-muted)]">{formatRoleSummary(entry)}</p>
                </div>
              </div>

              <span className="text-xs font-semibold text-[var(--text-subtle)] shrink-0">
                {entry.canManageAdminEmails
                  ? t.adminEmailsOwnerBadge
                  : t.adminEmailsProtectedBadge}
              </span>
            </div>
          ))}
        </div>
      </div>
    </section>
  );
}
