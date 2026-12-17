import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, Pencil, RotateCcw } from 'lucide-react';
import { api } from '../api';
import { formatFirestoreUiError } from '../firebase';
import type { KingdomId } from '../kingdoms';
import { useAppPreferences } from '../contexts/AppPreferencesContext';
import { ModalShell } from './ui/ModalShell';

interface KingdomEditModalProps {
  kingdomId: KingdomId | null;
  isOpen: boolean;
  onClose: () => void;
}

export function KingdomEditModal({ kingdomId, isOpen, onClose }: KingdomEditModalProps) {
  const { t, language, kingdomMetadata, applyKingdomSettings } = useAppPreferences();
  const [nameAr, setNameAr] = useState('');
  const [nameEn, setNameEn] = useState('');
  const [taglineAr, setTaglineAr] = useState('');
  const [taglineEn, setTaglineEn] = useState('');
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen || !kingdomId) return;
    const current = kingdomMetadata[kingdomId];
    setNameAr(current.nameAr);
    setNameEn(current.nameEn);
    setTaglineAr(current.taglineAr);
    setTaglineEn(current.taglineEn);
    setError(null);
  }, [isOpen, kingdomId, kingdomMetadata]);

  const current = kingdomId ? kingdomMetadata[kingdomId] : null;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!kingdomId) return;
    setError(null);

    const trimmedAr = nameAr.trim();
    const trimmedEn = nameEn.trim();
    if (trimmedAr.length < 2 || trimmedEn.length < 2) {
      setError(t.kingdomNameMinError);
      return;
    }

    setIsSaving(true);
    try {
      const updated = await api.updateKingdomSettings(kingdomId, {
        nameAr: trimmedAr,
        nameEn: trimmedEn,
        taglineAr: taglineAr.trim(),
        taglineEn: taglineEn.trim(),
      });
      applyKingdomSettings(updated);
      onClose();
    } catch (err) {
      setError(formatFirestoreUiError(err, language));
    } finally {
      setIsSaving(false);
    }
  };

  const handleReset = async () => {
    if (!kingdomId) return;
    setError(null);
    setIsSaving(true);
    try {
      const updated = await api.resetKingdomSettings(kingdomId);
      applyKingdomSettings(updated);
      onClose();
    } catch (err) {
      setError(formatFirestoreUiError(err, language));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <ModalShell
      isOpen={Boolean(isOpen && current)}
      onClose={() => !isSaving && onClose()}
      title={
        current
          ? language === 'en'
            ? current.nameEn
            : `${current.nameAr} (${current.nameEn})`
          : ''
      }
      subtitle={t.editKingdomModalTitle}
      icon={<Pencil className="w-4 h-4" />}
      maxWidthClass="max-w-lg"
      disableClose={isSaving}
    >
      {error && (
        <div className="p-3 rounded-lg bg-[var(--alert-error-bg)] border border-[var(--alert-error-border)] text-[var(--alert-error-text)] text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-[var(--alert-error-icon)] shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          <div>
            <label className="block text-xs sm:text-sm font-medium text-[var(--text-body)] mb-1.5">
              {t.kingdomNameArLabel}
            </label>
            <input
              type="text"
              maxLength={80}
              value={nameAr}
              onChange={(e) => setNameAr(e.target.value)}
              dir="rtl"
              className="ui-input px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-xs sm:text-sm font-medium text-[var(--text-body)] mb-1.5">
              {t.kingdomNameEnLabel}
            </label>
            <input
              type="text"
              maxLength={80}
              value={nameEn}
              onChange={(e) => setNameEn(e.target.value)}
              dir="ltr"
              className="ui-input px-3.5 py-2.5 text-sm"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs sm:text-sm font-medium text-[var(--text-body)] mb-1.5">
            {t.kingdomDescArLabel}
          </label>
          <textarea
            rows={2}
            maxLength={300}
            value={taglineAr}
            onChange={(e) => setTaglineAr(e.target.value)}
            dir="rtl"
            className="ui-input px-3.5 py-2.5 text-sm"
          />
        </div>

        <div>
          <label className="block text-xs sm:text-sm font-medium text-[var(--text-body)] mb-1.5">
            {t.kingdomDescEnLabel}
          </label>
          <textarea
            rows={2}
            maxLength={300}
            value={taglineEn}
            onChange={(e) => setTaglineEn(e.target.value)}
            dir="ltr"
            className="ui-input px-3.5 py-2.5 text-sm"
          />
        </div>

        <div className="flex flex-wrap items-center gap-2.5 pt-3 border-t border-[var(--border-gold-subtle)]">
          <button
            type="submit"
            disabled={isSaving}
            className="ui-btn ui-btn-gold flex-1"
          >
            {isSaving ? t.saving : t.saveChanges}
          </button>

          <button
            type="button"
            disabled={isSaving}
            onClick={handleReset}
            className="ui-btn ui-btn-sm ui-btn-secondary"
          >
            <RotateCcw className="w-3.5 h-3.5 shrink-0" />
            <span>{t.resetDefaultKingdomBtn}</span>
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
