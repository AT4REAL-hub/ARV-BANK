import { Globe, Moon, Settings, Sun } from 'lucide-react';
import { useAppPreferences } from '../contexts/AppPreferencesContext';
import { ModalShell } from './ui/ModalShell';

interface SettingsModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export function SettingsModal({ isOpen, onClose }: SettingsModalProps) {
  const { theme, setTheme, language, setLanguage, t } = useAppPreferences();

  return (
    <ModalShell
      isOpen={isOpen}
      onClose={onClose}
      title={t.settingsTitle}
      subtitle={t.settingsSubtitle}
      icon={<Settings className="w-4 h-4" />}
      labelledById="platform-settings-title"
    >
      <div className="space-y-5">
        {/* Theme Mode Selector */}
        <div className="space-y-2.5">
          <label className="flex items-center gap-2 text-sm font-semibold text-[var(--text-body)]">
            {theme === 'dark' ? (
              <Moon className="w-4 h-4 text-[var(--text-accent)]" />
            ) : (
              <Sun className="w-4 h-4 text-[var(--text-accent)]" />
            )}
            <span>{t.themeLabel}</span>
          </label>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setTheme('dark')}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border text-sm font-semibold transition-colors cursor-pointer ${
                theme === 'dark'
                  ? 'bg-[var(--btn-gold-bg)] border-transparent text-[var(--btn-gold-text)]'
                  : 'bg-[var(--bg-input)] border-[var(--border-gold)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Moon className="w-4 h-4" />
              <span>{t.themeDark}</span>
            </button>

            <button
              type="button"
              onClick={() => setTheme('light')}
              className={`flex items-center justify-center gap-2 py-2.5 px-3 rounded-lg border text-sm font-semibold transition-colors cursor-pointer ${
                theme === 'light'
                  ? 'bg-[var(--btn-gold-bg)] border-transparent text-[var(--btn-gold-text)]'
                  : 'bg-[var(--bg-input)] border-[var(--border-gold)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <Sun className="w-4 h-4" />
              <span>{t.themeLight}</span>
            </button>
          </div>
        </div>

        {/* Language Selector */}
        <div className="space-y-2.5">
          <label className="flex items-center gap-2 text-sm font-semibold text-[var(--text-body)]">
            <Globe className="w-4 h-4 text-[var(--text-accent)]" />
            <span>{t.languageLabel}</span>
          </label>

          <div className="grid grid-cols-2 gap-2.5">
            <button
              type="button"
              onClick={() => setLanguage('ar')}
              className={`py-2.5 px-3 rounded-lg border text-sm font-semibold transition-colors cursor-pointer ${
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
              className={`py-2.5 px-3 rounded-lg border text-sm font-semibold transition-colors cursor-pointer ${
                language === 'en'
                  ? 'bg-[var(--btn-gold-bg)] border-transparent text-[var(--btn-gold-text)]'
                  : 'bg-[var(--bg-input)] border-[var(--border-gold)] text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              {t.langEnglish}
            </button>
          </div>
        </div>

        <div className="pt-3 border-t border-[var(--border-gold-subtle)]">
          <button
            type="button"
            onClick={onClose}
            className="ui-btn ui-btn-secondary w-full"
          >
            {t.closeModal}
          </button>
        </div>
      </div>
    </ModalShell>
  );
}
