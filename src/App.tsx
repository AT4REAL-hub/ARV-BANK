import { useCallback, useEffect, useState } from 'react';
import { onAuthStateChanged } from 'firebase/auth';
import { CheckCircle2, Info, KeyRound, LogOut, X } from 'lucide-react';
import { api, subscribeFreezeStateChanges } from './api';
import { auth } from './firebase';
import {
  isSessionExpired,
  persistSubAdminSessionLocally,
  readPersistedSubAdminSession,
  resetSessionTracking,
  startInactivityMonitor,
} from './sessionManager';
import { GUILD_RANKS } from './ranks';
import {
  getKingdomDefinition,
  getKingdomLabel,
  MAIN_HERO_ADMIN_EMAIL,
  type KingdomId,
} from './kingdoms';
import type {
  AdminUser,
  FreezeState,
  SiteBrandingImages,
  SiteImageSlot,
  SubAdminSession,
} from './types';
import { TopBar } from './components/TopBar';
import { MobileBottomNav } from './components/MobileBottomNav';
import { QuickGuildSearchModal } from './components/QuickGuildSearchModal';
import { LawsModal } from './components/LawsModal';
import { GuildStoreView } from './components/GuildStoreView';
import { LandingView } from './components/LandingView';
import { VisitorGuildsView } from './components/VisitorGuildsView';
import { VisitorGuildBankView } from './components/VisitorGuildBankView';
import { AdminLoginModal } from './components/AdminLoginModal';
import { AdminDashboard } from './components/admin/AdminDashboard';
import { AdminGuildBankPanel } from './components/admin/AdminGuildBankPanel';
import { FreezeRecoveryView } from './components/FreezeRecoveryView';
import { ErrorBoundary } from './components/ErrorBoundary';
import { DEFAULT_LANDING_AVATAR_URL, WinterSnowfall } from './components/RoyalVisuals';
import { JellyAssistant, type ArivaUiSignal } from './components/JellyAssistant';
import { AppPreferencesProvider, useAppPreferences } from './contexts/AppPreferencesContext';

type AppView = 'landing' | 'visitor-guilds' | 'visitor-bank' | 'guild-store' | 'admin';

const DEFAULT_BRANDING_IMAGES: SiteBrandingImages = {
  landingImageUrl: DEFAULT_LANDING_AVATAR_URL,
  kingdomImages: {
    elite: getKingdomDefinition('elite').defaultBannerUrl,
    yumir: getKingdomDefinition('yumir').defaultBannerUrl,
    south: getKingdomDefinition('south').defaultBannerUrl,
  },
};

function SubAdminWorkspace({
  session,
  onLogout,
}: {
  session: SubAdminSession;
  onLogout: () => void;
}) {
  const { t, language } = useAppPreferences();

  return (
    <div className="w-full max-w-[1380px] mx-auto px-3 sm:px-6 lg:px-8 py-5 sm:py-8 space-y-6">
      <div className="ui-surface p-5 sm:p-6 rounded-2xl bg-[var(--bg-surface-elevated)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-3.5 min-w-0">
          <div className="w-12 h-12 rounded-xl bg-[var(--bg-gold-soft)] border border-[var(--border-gold)] flex items-center justify-center text-[var(--text-accent)] shrink-0">
            <KeyRound className="w-5 h-5" />
          </div>
          <div className="min-w-0 space-y-0.5">
            <p className="text-xs font-bold text-[var(--text-accent)]">
              {t.subAdminRoleBadge} · {getKingdomLabel(session.kingdomId, language)}
            </p>
            <p className="text-base sm:text-lg font-bold text-[var(--text-primary)] truncate">
              {session.guildName}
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

      <AdminGuildBankPanel
        guildId={session.guildId}
        guildRanks={GUILD_RANKS}
        subAdminSession={session}
        onBackToGuilds={() => {}}
      />
    </div>
  );
}

function AppShell() {
  const { t, applyKingdomSettings, applyBankSupervisors } = useAppPreferences();
  const [view, setView] = useState<AppView>('landing');
  const [selectedVisitorKingdom, setSelectedVisitorKingdom] = useState<KingdomId>('elite');
  const [selectedVisitorGuildId, setSelectedVisitorGuildId] = useState<string | null>(null);
  const [brandingImages, setBrandingImages] = useState<SiteBrandingImages>(DEFAULT_BRANDING_IMAGES);
  const [freezeState, setFreezeState] = useState<FreezeState>(() => api.getCachedFreezeStateSync());
  const [adminUser, setAdminUser] = useState<AdminUser | null>(null);
  const [subAdminSession, setSubAdminSession] = useState<SubAdminSession | null>(() => {
    const initialFreeze = api.getCachedFreezeStateSync();
    if (initialFreeze.frozen || isSessionExpired()) return null;
    return readPersistedSubAdminSession<SubAdminSession>();
  });
  const [isLoginModalOpen, setIsLoginModalOpen] = useState(false);
  const [isQuickSearchOpen, setIsQuickSearchOpen] = useState(false);
  const [isLawsModalOpen, setIsLawsModalOpen] = useState(false);
  const [requestedAdminSection, setRequestedAdminSection] = useState<{
    key: 'laws';
    nonce: number;
  } | null>(null);
  const [appNotice, setAppNotice] = useState<{
    type: 'info' | 'success' | 'warning';
    text: string;
  } | null>(null);
  const [arivaSignal, setArivaSignal] = useState<ArivaUiSignal | null>(null);

  useEffect(() => {
    if (isQuickSearchOpen) {
      setArivaSignal({ type: 'quick-search-open', nonce: Date.now() });
    }
  }, [isQuickSearchOpen]);

  useEffect(() => {
    if (isLawsModalOpen) {
      setArivaSignal({ type: 'laws-open', nonce: Date.now() });
    }
  }, [isLawsModalOpen]);

  useEffect(() => {
    if (!appNotice) return;
    setArivaSignal({
      type: appNotice.type === 'success' ? 'notice-success' : 'notice-warning',
      nonce: Date.now(),
    });
  }, [appNotice]);

  // Subscribe to Freeze Mode updates
  useEffect(() => {
    const unsubFreeze = subscribeFreezeStateChanges((nextFreeze) => {
      setFreezeState(nextFreeze);
    });
    return () => {
      unsubFreeze();
    };
  }, []);

  // Load cached/public site settings + freeze state cleanly in a single mount pass
  useEffect(() => {
    let active = true;
    Promise.all([
      api.getSiteBrandingImages(),
      api.getKingdomSettings(),
      api.getBankSupervisors(),
      api.getFreezeState(),
    ])
      .then(([imgs, kingdomMap, supervisors, freeze]) => {
        if (!active) return;
        setBrandingImages(imgs);
        applyKingdomSettings(kingdomMap);
        applyBankSupervisors(supervisors);
        setFreezeState(freeze);
        if (freeze.frozen) {
          persistSubAdminSessionLocally(null);
          setSubAdminSession(null);
        }
      })
      .catch(() => {
        // fallback defaults / stale cache already active
      });
    return () => {
      active = false;
    };
  }, [applyKingdomSettings, applyBankSupervisors]);

  const handleLogout = useCallback(async () => {
    try {
      await api.logout();
    } catch {
      resetSessionTracking();
      persistSubAdminSessionLocally(null);
    }
    setAdminUser(null);
    setSubAdminSession(null);
    setView('landing');
  }, []);

  const handleSessionTimeout = useCallback(() => {
    void api.logout().catch(() => {
      resetSessionTracking();
      persistSubAdminSessionLocally(null);
    });
    setAdminUser(null);
    setSubAdminSession(null);
    setIsLoginModalOpen(false);
    setView('landing');
    setAppNotice({ type: 'warning', text: t.sessionExpiredNotice });
  }, [t.sessionExpiredNotice]);

  // Auth listener with 5-min expiration check & single deduplicated resolution
  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, async (firebaseUser) => {
      if (!firebaseUser) {
        setAdminUser(null);
        return;
      }

      if (isSessionExpired()) {
        await api.logout().catch(() => {
          resetSessionTracking();
          persistSubAdminSessionLocally(null);
        });
        setAdminUser(null);
        setSubAdminSession(null);
        setView('landing');
        setAppNotice({ type: 'warning', text: t.sessionExpiredNotice });
        return;
      }

      try {
        const resolved = await api.resolveAdminFromFirebaseUser(firebaseUser, {
          syncProfile: false,
        });
        if (!resolved.requiresVaultUnlock) {
          setAdminUser(resolved.admin);
          setSubAdminSession(null);
        }
      } catch (err) {
        setAdminUser(null);
        if (err instanceof Error && err.message) {
          setAppNotice({ type: 'warning', text: err.message });
        }
      }
    });
    return () => unsubscribe();
  }, [t.sessionExpiredNotice]);

  // Enforce 5-minute inactivity auto-logout for both Admin and Sub-Admin sessions (zero Firestore ops)
  const isAuthenticated = adminUser !== null || subAdminSession !== null;
  useEffect(() => {
    if (!isAuthenticated) return;
    return startInactivityMonitor(handleSessionTimeout);
  }, [isAuthenticated, handleSessionTimeout]);

  // Enforce Freeze Mode restrictions on any active non-global admin or sub-admin session
  useEffect(() => {
    if (!freezeState.frozen) return;

    if (subAdminSession) {
      persistSubAdminSessionLocally(null);
      resetSessionTracking();
      setSubAdminSession(null);
      setView('landing');
      setAppNotice({ type: 'warning', text: t.freezeNotEditableMsg });
    }

    if (adminUser && adminUser.role !== 'global') {
      void handleLogout();
      setAppNotice({ type: 'warning', text: t.freezeNotEditableMsg });
    }
  }, [freezeState.frozen, adminUser, subAdminSession, handleLogout, t.freezeNotEditableMsg]);

  const handleUpdateBrandingImage = async (slot: SiteImageSlot, imageDataUrl: string | null) => {
    const { imageUrl } = await api.updateSiteBrandingImage(slot, imageDataUrl);
    setBrandingImages((prev) => {
      if (slot === 'landing') {
        return { ...prev, landingImageUrl: imageUrl };
      }
      const kId: KingdomId =
        slot === 'kingdom_elite' ? 'elite' : slot === 'kingdom_yumir' ? 'yumir' : 'south';
      return {
        ...prev,
        kingdomImages: {
          ...prev.kingdomImages,
          [kId]: imageUrl,
        },
      };
    });
    return imageUrl;
  };

  const handleAdminLoginSuccess = (admin: AdminUser) => {
    setAppNotice(null);
    setSubAdminSession(null);
    setAdminUser(admin);
    setIsLoginModalOpen(false);
    setView('admin');
  };

  const handleSubAdminLoginSuccess = (session: SubAdminSession) => {
    setAppNotice(null);
    setAdminUser(null);
    setSubAdminSession(session);
    setIsLoginModalOpen(false);
    setView('admin');
  };

  const handleDeactivateFreezeFromRecovery = async () => {
    const nextFreeze = await api.setBankFreezeMode(false);
    setFreezeState(nextFreeze);
    setAppNotice({ type: 'success', text: t.freezeDeactivatedSuccess });
  };

  const handleFreezeStateChangedFromDashboard = (nextFreeze: FreezeState) => {
    setFreezeState(nextFreeze);
    if (nextFreeze.frozen) {
      setAppNotice({ type: 'success', text: t.freezeActivatedSuccess });
    } else {
      setAppNotice({ type: 'success', text: t.freezeDeactivatedSuccess });
    }
  };

  const isGlobalAdmin = adminUser?.role === 'global';
  const canManageKingdomLaws =
    Boolean(
      adminUser &&
        !freezeState.frozen &&
        (adminUser.canManageKingdomLaws ||
          adminUser.email?.trim().toLowerCase() === MAIN_HERO_ADMIN_EMAIL),
    );

  return (
    <div className="relative min-h-dvh w-full max-w-full overflow-x-clip bg-[var(--bg-canvas)] text-[var(--text-secondary)] flex flex-col transition-colors duration-200">
      <WinterSnowfall />

      <div className="relative z-10 flex-1 flex flex-col w-full pb-20 md:pb-0">
        <TopBar
          currentView={view}
          isAdminAuthenticated={isAuthenticated}
          isFrozen={freezeState.frozen}
          isGlobalAdmin={isGlobalAdmin}
          isLawsOpen={isLawsModalOpen}
          onNavigateHome={() => setView('landing')}
          onNavigateVisitorGuilds={() => setView('visitor-guilds')}
          onNavigateGuildStore={() => setView('guild-store')}
          onOpenLaws={() => setIsLawsModalOpen(true)}
          onOpenQuickSearch={() => setIsQuickSearchOpen(true)}
          onOpenAdminLogin={() => setIsLoginModalOpen(true)}
          onNavigateAdmin={() => {
            if (isAuthenticated) setView('admin');
            else setIsLoginModalOpen(true);
          }}
        />

        {/* Transient Session / Freeze Status Notice */}
        {appNotice && (
          <div className="w-full max-w-[1380px] mx-auto px-3 sm:px-6 lg:px-8 pt-3">
            <div
              role="status"
              className={`p-3.5 rounded-xl border text-xs sm:text-sm font-medium flex items-center justify-between gap-3 ${
                appNotice.type === 'success'
                  ? 'bg-[var(--alert-success-bg)] border-[var(--alert-success-border)] text-[var(--alert-success-text)]'
                  : 'ui-freeze-banner'
              }`}
            >
              <div className="flex items-center gap-2.5 min-w-0">
                {appNotice.type === 'success' ? (
                  <CheckCircle2 className="w-4 h-4 text-[var(--alert-success-icon)] shrink-0" />
                ) : (
                  <Info className="w-4 h-4 text-[var(--freeze-icon)] shrink-0" />
                )}
                <span>{appNotice.text}</span>
              </div>
              <button
                type="button"
                onClick={() => setAppNotice(null)}
                aria-label={t.closeModal}
                className="p-1.5 rounded-md hover:bg-[var(--bg-hover)] cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        )}

        <div className="flex-1 w-full min-w-0">
          {view === 'landing' && (
            <LandingView
              brandingImages={brandingImages}
              canEditBrandingImages={
                Boolean(adminUser?.canEditLandingAndKingdomImages) && !freezeState.frozen
              }
              canEditKingdomMetadata={adminUser?.role === 'global' && !freezeState.frozen}
              isFrozen={freezeState.frozen}
              isGlobalAdmin={isGlobalAdmin}
              onUpdateBrandingImage={handleUpdateBrandingImage}
              onSelectKingdom={(kingdomId) => {
                setSelectedVisitorKingdom(kingdomId);
                setView('visitor-guilds');
              }}
              onOpenAdminLogin={() => setIsLoginModalOpen(true)}
              onEnterVisitor={() => setView('visitor-guilds')}
              onOpenGuildStore={() => setView('guild-store')}
              onOpenLaws={() => setIsLawsModalOpen(true)}
              isAdminAuthenticated={isAuthenticated}
              onGoToAdminPanel={() => setView('admin')}
            />
          )}

          {view === 'visitor-guilds' && (
            <VisitorGuildsView
              selectedKingdom={selectedVisitorKingdom}
              onSelectKingdom={setSelectedVisitorKingdom}
              brandingImages={brandingImages}
              onSelectGuild={(guildId) => {
                setSelectedVisitorGuildId(guildId);
                setView('visitor-bank');
              }}
              onOpenQuickSearch={() => setIsQuickSearchOpen(true)}
              onBackHome={() => setView('landing')}
            />
          )}

          {view === 'visitor-bank' && selectedVisitorGuildId !== null && (
            <VisitorGuildBankView
              guildId={selectedVisitorGuildId}
              onBackToGuilds={() => setView('visitor-guilds')}
            />
          )}

          {view === 'guild-store' && (
            <GuildStoreView onBackHome={() => setView('landing')} />
          )}

          {view === 'admin' && adminUser && freezeState.frozen && adminUser.role === 'global' && (
            <FreezeRecoveryView
              admin={adminUser}
              freezeState={freezeState}
              onDeactivateFreeze={handleDeactivateFreezeFromRecovery}
              onVisitBanks={() => setView('visitor-guilds')}
              onLogout={handleLogout}
            />
          )}

          {view === 'admin' && adminUser && !freezeState.frozen && (
            <AdminDashboard
              admin={adminUser}
              brandingImages={brandingImages}
              freezeState={freezeState}
              requestedSection={requestedAdminSection}
              onFreezeStateChanged={handleFreezeStateChangedFromDashboard}
              onUpdateBrandingImage={handleUpdateBrandingImage}
              onAdminUpdated={(updated) => setAdminUser(updated)}
              onLogout={handleLogout}
            />
          )}

          {view === 'admin' && !adminUser && subAdminSession && !freezeState.frozen && (
            <SubAdminWorkspace session={subAdminSession} onLogout={handleLogout} />
          )}
        </div>
      </div>

      <MobileBottomNav
        currentView={view}
        isQuickSearchOpen={isQuickSearchOpen}
        isLawsOpen={isLawsModalOpen}
        isAdminAuthenticated={isAuthenticated}
        onNavigateHome={() => {
          setIsQuickSearchOpen(false);
          setIsLawsModalOpen(false);
          setView('landing');
        }}
        onOpenQuickSearch={() => {
          setIsLawsModalOpen(false);
          setIsQuickSearchOpen(true);
        }}
        onNavigateGuilds={() => {
          setIsQuickSearchOpen(false);
          setIsLawsModalOpen(false);
          setView('visitor-guilds');
        }}
        onNavigateGuildStore={() => {
          setIsQuickSearchOpen(false);
          setIsLawsModalOpen(false);
          setView('guild-store');
        }}
        onOpenLaws={() => {
          setIsQuickSearchOpen(false);
          setIsLawsModalOpen(true);
        }}
        onNavigateProfile={() => {
          setIsQuickSearchOpen(false);
          setIsLawsModalOpen(false);
          if (isAuthenticated && (!freezeState.frozen || isGlobalAdmin)) {
            setView('admin');
          } else {
            setIsLoginModalOpen(true);
          }
        }}
      />

      <LawsModal
        isOpen={isLawsModalOpen}
        canManageLaws={canManageKingdomLaws}
        onClose={() => setIsLawsModalOpen(false)}
        onOpenLawsEditor={() => {
          setRequestedAdminSection({ key: 'laws', nonce: Date.now() });
          setView('admin');
        }}
      />

      <QuickGuildSearchModal
        isOpen={isQuickSearchOpen}
        initialKingdom={selectedVisitorKingdom}
        onClose={() => setIsQuickSearchOpen(false)}
        onSelectGuild={(kingdomId, guildId) => {
          setSelectedVisitorKingdom(kingdomId);
          setSelectedVisitorGuildId(guildId);
          setView('visitor-bank');
        }}
      />

      <AdminLoginModal
        isOpen={isLoginModalOpen}
        isFrozen={freezeState.frozen}
        onClose={() => setIsLoginModalOpen(false)}
        onSuccess={handleAdminLoginSuccess}
        onSubAdminSuccess={handleSubAdminLoginSuccess}
      />

      <JellyAssistant
        currentView={view}
        activeGuildId={selectedVisitorGuildId}
        selectedKingdom={selectedVisitorKingdom}
        uiSignal={arivaSignal}
        isAuthenticated={isAuthenticated}
        adminRole={
          adminUser
            ? adminUser.role === 'global'
              ? 'global'
              : 'kingdom'
            : subAdminSession
            ? 'subadmin'
            : null
        }
        isFrozen={freezeState.frozen}
        isGlobalAdmin={isGlobalAdmin}
        hasOpenModal={isLoginModalOpen || isQuickSearchOpen || isLawsModalOpen}
      />
    </div>
  );
}

export default function App() {
  return (
    <AppPreferencesProvider>
      <ErrorBoundary>
        <AppShell />
      </ErrorBoundary>
    </AppPreferencesProvider>
  );
}
