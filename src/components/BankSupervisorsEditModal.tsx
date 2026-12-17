import { useEffect, useState, type FormEvent } from 'react';
import { AlertCircle, Users } from 'lucide-react';
import { api } from '../api';
import { formatFirestoreUiError } from '../firebase';
import { KINGDOM_IDS, getKingdomShortName, type KingdomId } from '../kingdoms';
import { useAppPreferences } from '../contexts/AppPreferencesContext';
import { ModalShell } from './ui/ModalShell';

interface BankSupervisorsEditModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function BankSupervisorsEditModal({ isOpen, onClose }: BankSupervisorsEditModalProps) {
  const { t, language, bankSupervisors, applyBankSupervisors } = useAppPreferences();
  const [values, setValues] = useState<Record<KingdomId, string>>({
    elite: '',
    yumir: '',
    south: '',
  });
  const [isSaving, setIsSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!isOpen) return;
    setValues({
      elite: bankSupervisors.elite,
      yumir: bankSupervisors.yumir,
      south: bankSupervisors.south,
    });
    setError(null);
  }, [isOpen, bankSupervisors]);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setIsSaving(true);
    try {
      const updated = await api.updateBankSupervisors({
        elite: values.elite.trim(),
        yumir: values.yumir.trim(),
        south: values.south.trim(),
      });
      applyBankSupervisors(updated);
      onClose();
    } catch (err) {
      setError(formatFirestoreUiError(err, language));
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={() => !isSaving && onClose()}
      title={t.editBankSupervisorsModalTitle}
      subtitle="ARIVANIA BANK"
      icon={<Users className="w-4 h-4" />}
      disableClose={isSaving}
    >
      {error && (
        <div className="p-3 rounded-lg bg-[var(--alert-error-bg)] border border-[var(--alert-error-border)] text-[var(--alert-error-text)] text-xs flex items-center gap-2">
          <AlertCircle className="w-4 h-4 text-[var(--alert-error-icon)] shrink-0" />
          <span>{error}</span>
        </div>
      )}

      <form onSubmit={handleSubmit} className="space-y-4">
        {KINGDOM_IDS.map((kId) => (
          <div key={kId}>
            <label
              htmlFor={`modal-sup-${kId}`}
              className="block text-xs sm:text-sm font-medium text-[var(--text-body)] mb-1.5"
            >
              {t.bankSupervisorPrefix} {getKingdomShortName(kId, language)}
            </label>
            <input
              id={`modal-sup-${kId}`}
              type="text"
              maxLength={80}
              value={values[kId]}
              onChange={(e) => setValues((prev) => ({ ...prev, [kId]: e.target.value }))}
              placeholder={t.supervisorInputPlaceholder}
              className="ui-input px-3.5 py-2.5 text-sm"
            />
          </div>
        ))}

        <div className="flex items-center gap-3 pt-3 border-t border-[var(--border-gold-subtle)]">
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
            onClick={onClose}
            className="ui-btn ui-btn-secondary"
          >
            {t.cancel}
          </button>
        </div>
      </form>
    </ModalShell>
  );
}
