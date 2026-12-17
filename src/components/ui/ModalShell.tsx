import { useEffect, type ReactNode } from 'react';
import { X } from 'lucide-react';
import { useAppPreferences } from '../../contexts/AppPreferencesContext';

interface ModalShellProps {
  isOpen: boolean;
  onClose: () => void;
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  maxWidthClass?: string;
  dangerBorder?: boolean;
  disableClose?: boolean;
  labelledById?: string;
  children: ReactNode;
}

export function ModalShell({
  isOpen,
  onClose,
  title,
  subtitle,
  icon,
  maxWidthClass = 'max-w-md',
  dangerBorder = false,
  disableClose = false,
  labelledById,
  children,
}: ModalShellProps) {
  const { t } = useAppPreferences();

  useEffect(() => {
    if (!isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !disableClose) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, disableClose, onClose]);

  if (!isOpen) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-4"
      role="dialog"
      aria-modal="true"
      aria-labelledby={labelledById}
    >
      <div
        className="fixed inset-0 bg-black/70 backdrop-blur-[3px]"
        onClick={() => {
          if (!disableClose) onClose();
        }}
      />

      <div
        className={`relative w-full ${maxWidthClass} max-h-[90dvh] overflow-y-auto rounded-2xl bg-[var(--bg-surface)] p-5 sm:p-7 space-y-5 ${
          dangerBorder
            ? 'border border-[var(--alert-error-border)] shadow-[var(--modal-shadow)]'
            : 'ui-modal-panel'
        }`}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-gold-subtle)] pb-4">
          <div className="flex items-start gap-3 min-w-0">
            {icon && (
              <div className="w-10 h-10 rounded-xl bg-[var(--bg-gold-soft)] border border-[var(--border-gold)] flex items-center justify-center text-[var(--text-accent)] shrink-0 mt-0.5">
                {icon}
              </div>
            )}
            <div className="min-w-0">
              {subtitle && (
                <p className="text-[11px] font-semibold text-[var(--text-accent)] tracking-wide truncate">
                  {subtitle}
                </p>
              )}
              <h2
                id={labelledById}
                className="text-base sm:text-xl font-bold text-[var(--text-primary)] leading-snug"
              >
                {title}
              </h2>
            </div>
          </div>

          <button
            type="button"
            disabled={disableClose}
            onClick={onClose}
            title={t.closeModal}
            aria-label={t.closeModal}
            className="w-9 h-9 rounded-xl border border-[var(--border-gold-subtle)] bg-[var(--bg-input)] flex items-center justify-center text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--border-gold-strong)] hover:bg-[var(--bg-hover)] active:scale-95 transition-all cursor-pointer shrink-0 disabled:opacity-40"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {children}
      </div>
    </div>
  );
}
