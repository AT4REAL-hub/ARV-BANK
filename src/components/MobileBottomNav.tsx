import { Home, Landmark, Scale, Search, ShieldCheck, Store, User } from 'lucide-react';
import { useAppPreferences } from '../contexts/AppPreferencesContext';

interface MobileBottomNavProps {
  currentView: 'landing' | 'visitor-guilds' | 'visitor-bank' | 'guild-store' | 'admin';
  isQuickSearchOpen: boolean;
  isLawsOpen?: boolean;
  isAdminAuthenticated: boolean;
  onNavigateHome: () => void;
  onOpenQuickSearch: () => void;
  onNavigateGuilds: () => void;
  onNavigateGuildStore: () => void;
  onOpenLaws: () => void;
  onNavigateProfile: () => void;
}

export function MobileBottomNav({
  currentView,
  isQuickSearchOpen,
  isLawsOpen = false,
  isAdminAuthenticated,
  onNavigateHome,
  onOpenQuickSearch,
  onNavigateGuilds,
  onNavigateGuildStore,
  onOpenLaws,
  onNavigateProfile,
}: MobileBottomNavProps) {
  const { t } = useAppPreferences();

  const isHomeActive = !isQuickSearchOpen && !isLawsOpen && currentView === 'landing';
  const isSearchActive = isQuickSearchOpen;
  const isGuildsActive =
    !isQuickSearchOpen &&
    !isLawsOpen &&
    (currentView === 'visitor-guilds' || currentView === 'visitor-bank');
  const isStoreActive = !isQuickSearchOpen && !isLawsOpen && currentView === 'guild-store';
  const isLawsActive = !isQuickSearchOpen && isLawsOpen;
  const isProfileActive = !isQuickSearchOpen && !isLawsOpen && currentView === 'admin';

  const navItemClass = (active: boolean) =>
    `relative flex flex-col items-center justify-center gap-1 min-h-[44px] w-full px-0.5 text-[10px] font-bold transition-colors cursor-pointer whitespace-nowrap select-none ${
      active
        ? 'text-[var(--text-accent)]'
        : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
    }`;

  return (
    <nav
      aria-label="Mobile Navigation"
      className="md:hidden fixed bottom-0 inset-x-0 z-40 border-t border-[var(--border-gold-subtle)] bg-[var(--bg-topbar)] backdrop-blur-md pb-safe"
    >
      <div className="grid grid-cols-6 h-16 max-w-lg mx-auto px-0.5">
        <button
          type="button"
          onClick={onNavigateHome}
          aria-current={isHomeActive ? 'page' : undefined}
          className={navItemClass(isHomeActive)}
        >
          {isHomeActive && (
            <span className="absolute top-0 w-7 h-0.5 rounded-full bg-[var(--text-accent)]" />
          )}
          <Home className="w-[18px] h-[18px] shrink-0" />
          <span className="truncate max-w-full">{t.bottomNavHome}</span>
        </button>

        <button
          type="button"
          onClick={onOpenQuickSearch}
          aria-expanded={isSearchActive}
          className={navItemClass(isSearchActive)}
        >
          {isSearchActive && (
            <span className="absolute top-0 w-7 h-0.5 rounded-full bg-[var(--text-accent)]" />
          )}
          <Search className="w-[18px] h-[18px] shrink-0" />
          <span className="truncate max-w-full">{t.bottomNavSearch}</span>
        </button>

        <button
          type="button"
          onClick={onNavigateGuilds}
          aria-current={isGuildsActive ? 'page' : undefined}
          className={navItemClass(isGuildsActive)}
        >
          {isGuildsActive && (
            <span className="absolute top-0 w-7 h-0.5 rounded-full bg-[var(--text-accent)]" />
          )}
          <Landmark className="w-[18px] h-[18px] shrink-0" />
          <span className="truncate max-w-full">{t.bottomNavGuilds}</span>
        </button>

        <button
          type="button"
          onClick={onNavigateGuildStore}
          aria-current={isStoreActive ? 'page' : undefined}
          className={navItemClass(isStoreActive)}
        >
          {isStoreActive && (
            <span className="absolute top-0 w-7 h-0.5 rounded-full bg-[var(--text-accent)]" />
          )}
          <Store className="w-[18px] h-[18px] shrink-0" />
          <span className="truncate max-w-full">{t.guildStoreNavBtn}</span>
        </button>

        <button
          type="button"
          onClick={onOpenLaws}
          aria-expanded={isLawsActive}
          className={navItemClass(isLawsActive)}
        >
          {isLawsActive && (
            <span className="absolute top-0 w-7 h-0.5 rounded-full bg-[var(--text-accent)]" />
          )}
          <Scale className="w-[18px] h-[18px] shrink-0" />
          <span className="truncate max-w-full">{t.lawsBtn}</span>
        </button>

        <button
          type="button"
          onClick={onNavigateProfile}
          aria-current={isProfileActive ? 'page' : undefined}
          className={navItemClass(isProfileActive)}
        >
          {isProfileActive && (
            <span className="absolute top-0 w-7 h-0.5 rounded-full bg-[var(--text-accent)]" />
          )}
          {isAdminAuthenticated ? (
            <ShieldCheck className="w-[18px] h-[18px] shrink-0" />
          ) : (
            <User className="w-[18px] h-[18px] shrink-0" />
          )}
          <span className="truncate max-w-full">{t.bottomNavProfile}</span>
        </button>
      </div>
    </nav>
  );
}
