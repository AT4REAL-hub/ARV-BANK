import { useState, type FormEvent } from 'react';
import { motion } from 'motion/react';
import {
  ShieldCheck,
  ArrowLeft,
  ArrowRight,
  Crown,
  Shield,
  KeyRound,
  Camera,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  AlertCircle,
  Snowflake,
  Pencil,
  Landmark,
  Scale,
  Store,
} from 'lucide-react';
import {
  ROYAL_VAULT_HERO_URL,
  RoyalWordmark,
  SafeImage,
} from './RoyalVisuals';
import { ImagePickerField } from './ImagePickerField';
import { KingdomEditModal } from './KingdomEditModal';
import { BankSupervisorsEditModal } from './BankSupervisorsEditModal';
import { ModalShell } from './ui/ModalShell';
import {
  KINGDOM_IDS,
  getKingdomLabel,
  getKingdomShortName,
  type KingdomId,
} from '../kingdoms';
import type { SiteBrandingImages, SiteImageSlot } from '../types';
import { useAppPreferences } from '../contexts/AppPreferencesContext';
import { formatFirestoreUiError } from '../firebase';

interface LandingViewProps {
  brandingImages: SiteBrandingImages;
  canEditBrandingImages: boolean;
  canEditKingdomMetadata: boolean;
  isFrozen?: boolean;
  isGlobalAdmin?: boolean;
  onUpdateBrandingImage: (slot: SiteImageSlot, imageDataUrl: string | null) => Promise<string>;
  onSelectKingdom: (kingdomId: KingdomId) => void;
  onOpenAdminLogin: () => void;
  onEnterVisitor: () => void;
  onOpenGuildStore: () => void;
  onOpenLaws: () => void;
  isAdminAuthenticated: boolean;
  onGoToAdminPanel: () => void;
}

export function LandingView({
  brandingImages,
  canEditBrandingImages,
  canEditKingdomMetadata,
  isFrozen = false,
  isGlobalAdmin = false,
  onUpdateBrandingImage,
  onSelectKingdom,
  onOpenAdminLogin,
  onEnterVisitor,
  onOpenGuildStore,
  onOpenLaws,
  isAdminAuthenticated,
  onGoToAdminPanel,
}: LandingViewProps) {
  const { t, dir, theme, language, kingdomMetadata, bankSupervisors } = useAppPreferences();
  const VisitorArrow = dir === 'rtl' ? ArrowLeft : ArrowRight;
  const CardChevron = dir === 'rtl' ? ChevronLeft : ChevronRight;
  const [editingKingdomId, setEditingKingdomId] = useState<KingdomId | null>(null);
  const [isSupervisorsModalOpen, setIsSupervisorsModalOpen] = useState(false);

  const allowBrandingEdits = canEditBrandingImages && !isFrozen;
  const allowKingdomEdits = canEditKingdomMetadata && !isFrozen;

  const [editingSlot, setEditingSlot] = useState<{
    slot: SiteImageSlot;
    title: string;
    currentUrl: string;
  } | null>(null);
  const [pendingDataUrl, setPendingDataUrl] = useState('');
  const [removeRequested, setRemoveRequested] = useState(false);
  const [isSavingImage, setIsSavingImage] = useState(false);
  const [imageError, setImageError] = useState<string | null>(null);

  const openImageEditor = (slot: SiteImageSlot, title: string, currentUrl: string) => {
    if (!allowBrandingEdits) return;
    setEditingSlot({ slot, title, currentUrl });
    setPendingDataUrl('');
    setRemoveRequested(false);
    setImageError(null);
  };

  const handleSaveBrandingImage = async (e: FormEvent) => {
    e.preventDefault();
    if (!editingSlot || !allowBrandingEdits) return;
    setImageError(null);
    setIsSavingImage(true);
    try {
      if (removeRequested) {
        await onUpdateBrandingImage(editingSlot.slot, null);
      } else if (pendingDataUrl) {
        await onUpdateBrandingImage(editingSlot.slot, pendingDataUrl);
      }
      setEditingSlot(null);
    } catch (err) {
      setImageError(formatFirestoreUiError(err, language));
    } finally {
      setIsSavingImage(false);
    }
  };

  const handleResetBrandingImage = async () => {
    if (!editingSlot || !allowBrandingEdits) return;
    setImageError(null);
    setIsSavingImage(true);
    try {
      await onUpdateBrandingImage(editingSlot.slot, null);
      setEditingSlot(null);
    } catch (err) {
      setImageError(formatFirestoreUiError(err, language));
    } finally {
      setIsSavingImage(false);
    }
  };

  const architecturePillars = [
    {
      index: '01',
      icon: Crown,
      title: t.feature1Title,
      desc: t.feature1Desc,
    },
    {
      index: '02',
      icon: Shield,
      title: t.feature2Title,
      desc: t.feature2Desc,
    },
    {
      index: '03',
      icon: KeyRound,
      title: t.feature3Title,
      desc: t.feature3Desc,
    },
  ];

  return (
    <div className="min-h-[calc(100dvh-3.5rem)] sm:min-h-[calc(100dvh-4rem)] w-full flex flex-col">
      {/* Institutional Hero Section */}
      <section className="relative isolate overflow-hidden border-b border-[var(--border-gold-subtle)]">
        <div className="absolute inset-0 -z-10">
          <img
            src={ROYAL_VAULT_HERO_URL}
            alt="ARIVANIA BANK Winter Royal Vault"
            referrerPolicy="no-referrer"
            className={`w-full h-full object-cover object-center ${
              theme === 'dark' ? 'opacity-30' : 'opacity-10'
            }`}
          />
          <div
            className="absolute inset-0"
            style={{
              background: `linear-gradient(to bottom, var(--hero-overlay-top), var(--hero-overlay-mid), var(--bg-canvas))`,
            }}
          />
        </div>

        <div className="w-full max-w-[1380px] mx-auto px-3 sm:px-6 lg:px-8 py-9 sm:py-14 lg:py-16">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 lg:gap-12 items-center">
            {/* Editorial Title & Primary Actions */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-7 flex flex-col items-center text-center lg:items-start lg:text-start space-y-6"
            >
              <div className="space-y-3">
                <p
                  dir="ltr"
                  className="font-royal text-xs sm:text-sm font-bold tracking-[0.22em] text-[var(--text-accent)]"
                >
                  {t.winterTagline}
                </p>

                <h1 className="text-3xl sm:text-4xl lg:text-5xl xl:text-[52px] font-bold leading-[1.15] text-[var(--text-primary)] [text-wrap:balance]">
                  <RoyalWordmark className="text-3xl sm:text-4xl lg:text-5xl xl:text-[52px]" />
                </h1>

                <p className="text-sm sm:text-base lg:text-lg text-[var(--text-body)] max-w-2xl leading-relaxed">
                  {t.heroEyebrow}
                </p>
              </div>

              {/* Hero Actions Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:flex lg:flex-wrap items-stretch sm:items-center gap-3 w-full max-w-md sm:max-w-xl lg:max-w-none pt-1">
                <button
                  type="button"
                  onClick={onEnterVisitor}
                  className="ui-btn ui-btn-lg ui-btn-primary"
                >
                  <Landmark className="w-4 h-4 shrink-0" />
                  <span>{t.heroVisitBanksBtn}</span>
                  <VisitorArrow className="w-4 h-4 shrink-0" />
                </button>

                <button
                  type="button"
                  onClick={onOpenGuildStore}
                  className="ui-btn ui-btn-lg ui-btn-gold"
                >
                  <Store className="w-4 h-4 shrink-0" />
                  <span>{t.guildStoreBtn}</span>
                </button>

                <button
                  type="button"
                  onClick={onOpenLaws}
                  className="ui-btn ui-btn-lg ui-btn-secondary"
                >
                  <Scale className="w-4 h-4 text-[var(--text-accent)] shrink-0" />
                  <span>{t.lawsBtn}</span>
                </button>

                <button
                  type="button"
                  onClick={() => {
                    if (isAdminAuthenticated && (!isFrozen || isGlobalAdmin)) {
                      onGoToAdminPanel();
                    } else {
                      onOpenAdminLogin();
                    }
                  }}
                  className="ui-btn ui-btn-lg ui-btn-secondary"
                >
                  <ShieldCheck className="w-4 h-4 text-[var(--text-accent)] shrink-0" />
                  <span>
                    {isAdminAuthenticated && (!isFrozen || isGlobalAdmin)
                      ? t.navAdminCta
                      : t.heroLoginBtn}
                  </span>
                </button>
              </div>
            </motion.div>

            {/* Right Column: Official Emblem & Supervisors Ledger */}
            <motion.div
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.3, delay: 0.06, ease: [0.16, 1, 0.3, 1] }}
              className="lg:col-span-5 w-full"
            >
              <div className="ui-surface rounded-xl overflow-hidden">
                {/* Emblem Header Strip */}
                <div className="p-5 flex items-center gap-4 border-b border-[var(--border-gold-subtle)] bg-[var(--bg-surface-elevated)]">
                  <div className="relative shrink-0">
                    <div className="w-20 h-20 sm:w-24 sm:h-24 rounded-full p-0.5 bg-[var(--border-gold-strong)] overflow-hidden">
                      <div className="w-full h-full rounded-full overflow-hidden bg-[var(--bg-canvas)]">
                        <SafeImage
                          src={brandingImages.landingImageUrl}
                          alt="ARIVANIA BANK"
                          fallbackType="royal"
                          loading="eager"
                          className="w-full h-full object-cover object-center"
                        />
                      </div>
                    </div>

                    {allowBrandingEdits && (
                      <button
                        type="button"
                        onClick={() =>
                          openImageEditor(
                            'landing',
                            t.changeMainBankImageBtn,
                            brandingImages.landingImageUrl,
                          )
                        }
                        title={t.changeMainBankImageBtn}
                        aria-label={t.changeMainBankImageBtn}
                        className="absolute -bottom-1 end-0 w-8 h-8 rounded-full bg-[var(--btn-gold-bg)] text-[var(--btn-gold-text)] border-2 border-[var(--bg-surface)] flex items-center justify-center hover:bg-[var(--btn-gold-hover)] transition-colors cursor-pointer"
                      >
                        <Camera className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <div className="min-w-0 flex-1 space-y-1">
                    <p className="text-xs font-bold text-[var(--gold-text)]">
                      {t.supervisorAttribution}
                    </p>
                    <p className="text-sm font-bold text-[var(--text-primary)]">
                      {t.bankSupervisorsHeading}
                    </p>
                    {allowBrandingEdits && (
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() => setIsSupervisorsModalOpen(true)}
                          className="ui-btn ui-btn-sm ui-btn-secondary"
                        >
                          <Pencil className="w-3.5 h-3.5 text-[var(--text-accent)] shrink-0" />
                          <span>{t.editBankSupervisorsBtn}</span>
                        </button>
                      </div>
                    )}
                  </div>
                </div>

                {/* Kingdom Supervisors Hairline Directory */}
                <div className="divide-y divide-[var(--border-gold-subtle)]">
                  {KINGDOM_IDS.map((kId) => {
                    const kingdomName = getKingdomShortName(kId, language);
                    const supervisorName = bankSupervisors[kId]?.trim();
                    return (
                      <div
                        key={kId}
                        className="px-5 py-3 flex items-center justify-between gap-3 text-xs sm:text-sm"
                      >
                        <span className="text-[var(--text-muted)] font-medium">
                          {t.bankSupervisorPrefix} {kingdomName}
                        </span>
                        <span
                          className={
                            supervisorName
                              ? 'px-2.5 py-0.5 rounded-md ui-balance-box text-xs font-bold'
                              : 'text-[var(--text-subtle)] text-xs'
                          }
                        >
                          {supervisorName || t.supervisorNotAssigned}
                        </span>
                      </div>
                    );
                  })}
                </div>
              </div>
            </motion.div>
          </div>
        </div>
      </section>

      {/* Main Content Container */}
      <div className="w-full max-w-[1380px] mx-auto px-3 sm:px-6 lg:px-8 py-9 sm:py-12 space-y-12 flex-1">
        {/* Three Kingdoms Directory */}
        <section className="space-y-4">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-1.5 border-b border-[var(--border-gold-subtle)] pb-3">
            <div className="flex items-center gap-2">
              <Snowflake className="w-4 h-4 text-[var(--text-accent)] shrink-0" />
              <h2 className="text-lg sm:text-xl font-bold text-[var(--text-primary)]">
                {t.kingdomsSectionTitle}
              </h2>
            </div>
            <p className="text-xs sm:text-sm text-[var(--text-muted)]">
              {t.kingdomsSectionSubtitle}
            </p>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-8 pt-2">
            {KINGDOM_IDS.map((kId) => {
              const kingdom = kingdomMetadata[kId];
              const slot: SiteImageSlot = `kingdom_${kingdom.id}` as SiteImageSlot;
              const imgUrl = brandingImages.kingdomImages[kingdom.id] || kingdom.defaultBannerUrl;
              const label = getKingdomLabel(kingdom.id, language);

              return (
                <div
                  key={kingdom.id}
                  className="group relative flex flex-col items-center text-center"
                >
                  {/* Circular Kingdom Emblem */}
                  <div className="relative mb-4">
                    <button
                      type="button"
                      onClick={() => onSelectKingdom(kingdom.id)}
                      aria-label={`${t.visitKingdomBtn} · ${label}`}
                      className="block rounded-full p-1.5 border-2 border-[var(--gold-border)] group-hover:border-[var(--text-accent)] bg-[var(--bg-surface)] transition-colors duration-200 cursor-pointer"
                    >
                      <div className="w-36 h-36 sm:w-40 sm:h-40 lg:w-44 lg:h-44 rounded-full overflow-hidden bg-[var(--bg-surface-alt)]">
                        <SafeImage
                          src={imgUrl}
                          alt={label}
                          fallbackType="guild"
                          className="w-full h-full object-cover object-center group-hover:scale-105 transition-transform duration-200"
                        />
                      </div>
                    </button>

                    {allowKingdomEdits && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setEditingKingdomId(kingdom.id);
                        }}
                        title={t.editKingdomBtn}
                        aria-label={`${t.editKingdomBtn} ${label}`}
                        className="absolute bottom-1 start-1 z-20 w-9 h-9 rounded-full bg-[var(--bg-surface)] border border-[var(--border-gold-strong)] text-[var(--text-primary)] hover:bg-[var(--btn-gold-bg)] hover:text-[var(--btn-gold-text)] flex items-center justify-center transition-colors cursor-pointer shadow-sm"
                      >
                        <Pencil className="w-4 h-4 shrink-0" />
                      </button>
                    )}

                    {allowBrandingEdits && (
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          openImageEditor(slot, `${t.changeKingdomImageBtn} · ${label}`, imgUrl);
                        }}
                        title={t.changeKingdomImageBtn}
                        aria-label={`${t.changeKingdomImageBtn} ${label}`}
                        className="absolute bottom-1 end-1 z-20 w-9 h-9 rounded-full bg-[var(--btn-gold-bg)] text-[var(--btn-gold-text)] border-2 border-[var(--bg-canvas)] hover:bg-[var(--btn-gold-hover)] flex items-center justify-center transition-colors cursor-pointer shadow-sm"
                      >
                        <Camera className="w-4 h-4 shrink-0" />
                      </button>
                    )}
                  </div>

                  {/* Kingdom Identity & Enter Trigger */}
                  <button
                    type="button"
                    onClick={() => onSelectKingdom(kingdom.id)}
                    className="flex flex-col items-center text-center gap-1.5 max-w-xs cursor-pointer"
                  >
                    <div className="flex flex-wrap items-baseline justify-center gap-x-2 gap-y-0.5">
                      <span className="font-royal text-lg sm:text-xl font-bold tracking-[0.14em] text-[var(--text-primary)] group-hover:text-[var(--text-accent)] transition-colors">
                        {kingdom.displayName}
                      </span>
                      {language === 'ar' && (
                        <span className="text-xs font-bold text-[var(--gold-text)]">
                          {kingdom.nameAr}
                        </span>
                      )}
                    </div>

                    <p className="text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed line-clamp-2">
                      {language === 'en' ? kingdom.taglineEn : kingdom.taglineAr}
                    </p>

                    <span className="mt-1.5 ui-btn ui-btn-sm ui-btn-secondary group-hover:border-[var(--text-accent)] group-hover:bg-[var(--bg-gold-soft)] text-[var(--text-accent)]">
                      <span>{t.visitKingdomBtn}</span>
                      <CardChevron className="w-4 h-4 shrink-0" />
                    </span>
                  </button>
                </div>
              );
            })}
          </div>
        </section>

        {/* Platform Architecture Specification Ledger (Hairline 3-column index) */}
        <section>
          <div className="ui-surface rounded-xl overflow-hidden grid grid-cols-1 md:grid-cols-3 divide-y md:divide-y-0 md:divide-x md:rtl:divide-x-reverse divide-[var(--border-gold-subtle)]">
            {architecturePillars.map((pillar) => {
              const Icon = pillar.icon;
              return (
                <div key={pillar.index} className="p-5 sm:p-6 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono text-xs font-semibold text-[var(--text-accent)] tabular-nums">
                      {pillar.index}
                    </span>
                    <Icon className="w-4 h-4 text-[var(--text-muted)] shrink-0" />
                  </div>
                  <h3 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
                    {pillar.title}
                  </h3>
                  <p className="text-xs sm:text-sm text-[var(--text-muted)] leading-relaxed">
                    {pillar.desc}
                  </p>
                </div>
              );
            })}
          </div>
        </section>
      </div>

      {/* Institutional Footer */}
      <footer className="mt-auto border-t border-[var(--border-gold-subtle)] py-4 px-3 sm:px-6 text-center text-[11px] sm:text-xs text-[var(--text-subtle)] flex flex-wrap items-center justify-center gap-x-2 gap-y-1">
        <span>{t.footerRights}</span>
        <span dir="ltr" className="font-royal tracking-wider text-[var(--text-gold)] font-semibold">
          ARIVANIA BANK
        </span>
        <span>{t.footerKingdom}</span>
        <span className="opacity-40" aria-hidden="true">
          ·
        </span>
        <span className="text-[var(--text-gold)] font-medium">{t.footerSupervisorAttribution}</span>
      </footer>

      {/* Exclusive Branding Image Editor Modal */}
      <ModalShell
        isOpen={Boolean(editingSlot && allowBrandingEdits)}
        onClose={() => !isSavingImage && setEditingSlot(null)}
        title={editingSlot?.title || ''}
        subtitle={t.editBrandImageModalTitle}
        icon={<Camera className="w-4 h-4" />}
        disableClose={isSavingImage}
      >
        {editingSlot && (
          <>
            {imageError && (
              <div className="p-3 rounded-lg bg-[var(--alert-error-bg)] border border-[var(--alert-error-border)] text-[var(--alert-error-text)] text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-[var(--alert-error-icon)] shrink-0" />
                <span>{imageError}</span>
              </div>
            )}

            <form onSubmit={handleSaveBrandingImage} className="space-y-4">
              <ImagePickerField
                label={editingSlot.title}
                currentImageUrl={editingSlot.currentUrl}
                pendingDataUrl={pendingDataUrl}
                removeRequested={removeRequested}
                onSelectDataUrl={(url) => {
                  setPendingDataUrl(url);
                  setRemoveRequested(false);
                }}
                onRequestRemove={() => {
                  setPendingDataUrl('');
                  setRemoveRequested(true);
                }}
                fallbackType={editingSlot.slot === 'landing' ? 'royal' : 'guild'}
              />

              <div className="flex flex-wrap items-center gap-2.5 pt-3 border-t border-[var(--border-gold-subtle)]">
                <button
                  type="submit"
                  disabled={isSavingImage || (!pendingDataUrl && !removeRequested)}
                  className="ui-btn ui-btn-primary flex-1"
                >
                  {isSavingImage ? t.saving : t.saveChanges}
                </button>
                <button
                  type="button"
                  disabled={isSavingImage}
                  onClick={handleResetBrandingImage}
                  className="ui-btn ui-btn-secondary"
                >
                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                  <span>{t.resetDefaultImageBtn}</span>
                </button>
              </div>
            </form>
          </>
        )}
      </ModalShell>

      {allowKingdomEdits && (
        <KingdomEditModal
          kingdomId={editingKingdomId}
          isOpen={editingKingdomId !== null}
          onClose={() => setEditingKingdomId(null)}
        />
      )}

      {allowBrandingEdits && (
        <BankSupervisorsEditModal
          isOpen={isSupervisorsModalOpen}
          onClose={() => setIsSupervisorsModalOpen(false)}
        />
      )}
    </div>
  );
}
