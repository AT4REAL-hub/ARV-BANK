import { Languages, LogIn, Moon, Search, ShieldCheck, Sun } from 'lucide-react';
import { RoyalWordmark } from './RoyalVisuals';
import { useAppPreferences } from '../contexts/AppPreferencesContext';

interface TopBarProps {
  currentView: 'landing' | 'visitor-guilds' | 'visitor-bank' | 'guild-store' | 'admin';
  isAdminAuthenticated: boolean;
  isFrozen?: boolean;
  isGlobalAdmin?: boolean;
  isLawsOpen?: boolean;
  onNavigateHome: () => void;
  onNavigateVisitorGuilds: () => void;
  onNavigateGuildStore: () => void;
  onOpenLaws: () => void;
  onOpenQuickSearch: () => void;
  onOpenAdminLogin: () => void;
  onNavigateAdmin: () => void;
}

export function TopBar({
  currentView,
  isAdminAuthenticated,
  isFrozen = false,
  isGlobalAdmin = false,
  isLawsOpen = false,
  onNavigateHome,
  onNavigateVisitorGuilds,
  onNavigateGuildStore,
  onOpenLaws,
  onOpenQuickSearch,
  onOpenAdminLogin,
  onNavigateAdmin,
}: TopBarProps) {
  const { t, theme, toggleTheme, language, setLanguage } = useAppPreferences();

  const canAccessAdminPanel = isAdminAuthenticated && (!isFrozen || isGlobalAdmin);
  const adminCtaLabel = canAccessAdminPanel ? t.navAdminCta : t.heroLoginBtn;
  const isGuildView = currentView === 'visitor-guilds' || currentView === 'visitor-bank';
  const isLightTheme = theme === 'light';

  return (
    <header className="sticky top-0 z-40 w-full border-b border-[var(--border-gold-subtle)] bg-[var(--bg-topbar)] backdrop-blur-md">
      <div className="w-full max-w-[1380px] mx-auto px-2.5 sm:px-6 lg:px-8 h-14 sm:h-16 flex items-center justify-between gap-2 sm:gap-5">
        {/* Zone 1: Brand Wordmark */}
        <button
          type="button"
          onClick={onNavigateHome}
          className="text-[10.5px] sm:text-base lg:text-lg font-bold cursor-pointer whitespace-nowrap shrink-0 py-1.5 hover:opacity-90 active:scale-[0.99] transition-all min-w-0"
        >
          <RoyalWordmark className="tracking-[0.04em] sm:tracking-[0.09em]" />
        </button>

        {/* Zone 2: Desktop Navigation Tabs */}
        <nav className="hidden md:flex items-center h-full gap-5 lg:gap-7 text-sm font-semibold">
          <button
            type="button"
            onClick={onNavigateHome}
            className={`relative h-full px-1.5 inline-flex items-center transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
              currentView === 'landing' && !isLawsOpen
                ? 'text-[var(--text-primary)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <span>{t.navHome}</span>
            {currentView === 'landing' && !isLawsOpen && (
              <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[var(--text-accent)]" />
            )}
          </button>

          <button
            type="button"
            onClick={onNavigateVisitorGuilds}
            className={`relative h-full px-1.5 inline-flex items-center transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
              isGuildView && !isLawsOpen
                ? 'text-[var(--text-primary)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <span>{t.navGuildBanks}</span>
            {isGuildView && !isLawsOpen && (
              <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[var(--text-accent)]" />
            )}
          </button>

          <button
            type="button"
            onClick={onNavigateGuildStore}
            className={`relative h-full px-1.5 inline-flex items-center transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
              currentView === 'guild-store' && !isLawsOpen
                ? 'text-[var(--text-primary)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <span>{t.guildStoreBtn}</span>
            {currentView === 'guild-store' && !isLawsOpen && (
              <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[var(--text-accent)]" />
            )}
          </button>

          <button
            type="button"
            onClick={onOpenLaws}
            className={`relative h-full px-1.5 inline-flex items-center transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
              isLawsOpen
                ? 'text-[var(--text-primary)]'
                : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
            }`}
          >
            <span>{t.lawsBtn}</span>
            {isLawsOpen && (
              <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[var(--text-accent)]" />
            )}
          </button>

          {canAccessAdminPanel && (
            <button
              type="button"
              onClick={onNavigateAdmin}
              className={`relative h-full px-1.5 inline-flex items-center transition-colors duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
                currentView === 'admin' && !isLawsOpen
                  ? 'text-[var(--text-primary)]'
                  : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
              }`}
            >
              <span>{t.navAdminPanel}</span>
              {currentView === 'admin' && !isLawsOpen && (
                <span className="absolute inset-x-0 bottom-0 h-0.5 bg-[var(--text-accent)]" />
              )}
            </button>
          )}
        </nav>

        {/* Zone 3: Quick Search (Desktop Only) + Theme Lever + Translate Button + Primary CTA */}
        <div className="flex items-center gap-1.5 sm:gap-2.5 shrink-0">
          <div className="hidden md:flex items-center">
            <button
              type="button"
              onClick={onOpenQuickSearch}
              aria-label={t.quickSearchBtn}
              title={t.quickSearchBtn}
              className="ui-btn ui-btn-sm ui-btn-secondary"
            >
              <Search className="w-3.5 h-3.5 text-[var(--text-accent)] shrink-0" />
              <span>{t.quickSearchBtn}</span>
            </button>
          </div>

          {/* Standalone Theme Toggle Switch (Lever) — Zero DB Calls */}
          <button
            type="button"
            role="switch"
            dir="ltr"
            aria-checked={isLightTheme}
            aria-label={isLightTheme ? t.themeSwitchToDark : t.themeSwitchToLight}
            title={isLightTheme ? t.themeSwitchToDark : t.themeSwitchToLight}
            onClick={toggleTheme}
            className={`group relative inline-flex items-center w-12 sm:w-[60px] h-7 sm:h-9 p-1 rounded-full border transition-colors duration-200 ease-out active:scale-95 cursor-pointer shrink-0 select-none ${
              isLightTheme
                ? 'bg-[var(--bg-gold-soft)] border-[var(--border-gold-strong)] hover:border-[var(--text-accent)]'
                : 'bg-[var(--bg-surface)] border-[var(--border-gold-strong)] hover:border-[var(--text-accent)]'
            }`}
          >
            <span
              aria-hidden="true"
              className="w-full flex items-center justify-between px-1 sm:px-1.5 pointer-events-none"
            >
              <Moon
                className={`w-3 h-3 sm:w-3.5 sm:h-3.5 transition-opacity duration-200 ${
                  isLightTheme ? 'opacity-45 text-[var(--text-muted)]' : 'opacity-0'
                }`}
              />
              <Sun
                className={`w-3 h-3 sm:w-3.5 sm:h-3.5 transition-opacity duration-200 ${
                  isLightTheme ? 'opacity-0' : 'opacity-55 text-[var(--gold-text)]'
                }`}
              />
            </span>
            <span
              aria-hidden="true"
              className={`absolute top-[3px] left-[3px] w-5 h-5 sm:w-7 sm:h-7 rounded-full bg-[var(--btn-gold-bg)] text-[var(--btn-gold-text)] shadow-sm flex items-center justify-center transition-transform duration-200 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                isLightTheme ? 'translate-x-5 sm:translate-x-6' : 'translate-x-0'
              }`}
            >
              {isLightTheme ? (
                <Sun className="w-3 h-3 sm:w-4 sm:h-4 transition-transform duration-200 group-hover:rotate-12" />
              ) : (
                <Moon className="w-3 h-3 sm:w-4 sm:h-4 transition-transform duration-200 group-hover:-rotate-12" />
              )}
            </span>
          </button>

          {/* Standalone Language Translate Button — Zero DB Calls */}
          <button
            type="button"
            onClick={() => setLanguage(language === 'ar' ? 'en' : 'ar')}
            aria-label={t.languageSwitchAria}
            title={t.languageSwitchTitle}
            className="group ui-btn ui-btn-sm ui-btn-secondary px-2 sm:px-3"
          >
            <Languages className="w-3.5 h-3.5 sm:w-4 sm:h-4 text-[var(--text-accent)] transition-transform duration-200 group-hover:scale-110 shrink-0" />
            <span className="font-mono text-[11px] font-bold sm:hidden">
              {language === 'ar' ? 'EN' : 'AR'}
            </span>
            <span className="hidden sm:inline text-xs font-bold">
              {language === 'ar' ? 'English' : 'العربية'}
            </span>
          </button>

          {/* Primary Admin / Login CTA */}
          {canAccessAdminPanel ? (
            <button
              type="button"
              onClick={onNavigateAdmin}
              className="ui-btn ui-btn-sm ui-btn-primary px-2.5 sm:px-4 max-w-[120px] sm:max-w-none truncate"
            >
              <ShieldCheck className="w-3.5 h-3.5 shrink-0 hidden sm:inline" />
              <span className="truncate">{adminCtaLabel}</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={onOpenAdminLogin}
              className="ui-btn ui-btn-sm ui-btn-primary px-2.5 sm:px-4"
            >
              <LogIn className="w-3.5 h-3.5 shrink-0 hidden sm:inline" />
              <span>{adminCtaLabel}</span>
            </button>
          )}
        </div>
      </div>
    </header>
  );
}
