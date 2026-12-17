import { useEffect, useState, type FormEvent } from 'react';
import { Crown, Pencil, Trash2, UserPlus, AlertCircle, Lock, Shield } from 'lucide-react';
import { api } from '../../api';
import { formatFirestoreUiError } from '../../firebase';
import { getLocalizedKingdomRankTitle, getRoyalRankTier, type RoyalRankTier } from '../../ranks';
import { getKingdomLabel, type KingdomId } from '../../kingdoms';
import type { KingdomRank, RoyalMember } from '../../types';
import { SafeImage } from '../RoyalVisuals';
import { ImagePickerField } from '../ImagePickerField';
import { ModalShell } from '../ui/ModalShell';
import { useAppPreferences } from '../../contexts/AppPreferencesContext';

interface AdminRoyalMembersPanelProps {
  kingdomId: KingdomId;
  canManageImperial: boolean;
}

export function AdminRoyalMembersPanel({
  kingdomId,
  canManageImperial,
}: AdminRoyalMembersPanelProps) {
  const { t, language } = useAppPreferences();
  const [members, setMembers] = useState<RoyalMember[]>([]);
  const [kingdomRanks, setKingdomRanks] = useState<KingdomRank[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [modalMode, setModalMode] = useState<'create' | 'edit' | null>(null);
  const [editingMember, setEditingMember] = useState<RoyalMember | null>(null);
  const [selectedRankOrder, setSelectedRankOrder] = useState<number>(canManageImperial ? 1 : 4);

  const [displayName, setDisplayName] = useState('');
  const [notes, setNotes] = useState('');
  const [imageDataUrl, setImageDataUrl] = useState('');
  const [removeImage, setRemoveImage] = useState(false);
  const [isSaving, setIsSaving] = useState(false);
  const [modalError, setModalError] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<RoyalMember | null>(null);
  const [isDeleting, setIsDeleting] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const loadRoyalMembers = async (targetKingdom: KingdomId) => {
    setIsLoading(true);
    setError(null);
    try {
      const data = await api.getAdminRoyalMembers(targetKingdom);
      setMembers(data.royalMembers);
      setKingdomRanks(data.kingdomRanks);
    } catch (err) {
      setError(formatFirestoreUiError(err, language));
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    setModalMode(null);
    setDeleteTarget(null);
    void loadRoyalMembers(kingdomId);
  }, [kingdomId]);

  const canEditMember = (member: RoyalMember) => {
    if (getRoyalRankTier(member.rankOrder) === 'imperial_supreme') {
      return canManageImperial;
    }
    return true;
  };

  const openCreateModal = (rankOrder?: number) => {
    const defaultRank = canManageImperial ? 1 : 4;
    const requested = rankOrder ?? defaultRank;
    if (!canManageImperial && requested <= 3) return;
    setModalMode('create');
    setEditingMember(null);
    setSelectedRankOrder(requested);
    setDisplayName('');
    setNotes('');
    setImageDataUrl('');
    setRemoveImage(false);
    setModalError(null);
  };

  const openEditModal = (member: RoyalMember) => {
    if (!canEditMember(member)) return;
    setModalMode('edit');
    setEditingMember(member);
    setSelectedRankOrder(member.rankOrder);
    setDisplayName(member.displayName);
    setNotes(member.notes);
    setImageDataUrl('');
    setRemoveImage(false);
    setModalError(null);
  };

  const closeModal = () => {
    setModalMode(null);
    setEditingMember(null);
    setModalError(null);
  };

  const handleSave = async (e: FormEvent) => {
    e.preventDefault();

    if (!displayName.trim() || displayName.trim().length < 2) {
      setModalError(t.royalNameError);
      return;
    }

    setIsSaving(true);
    setModalError(null);
    try {
      if (modalMode === 'create') {
        const result = await api.createRoyalMember({
          kingdomId,
          rankOrder: selectedRankOrder,
          displayName: displayName.trim(),
          notes: notes.trim(),
          imageDataUrl: imageDataUrl || undefined,
        });
        setMembers((prev) =>
          [...prev, result.royalMember].sort(
            (a, b) => a.rankOrder - b.rankOrder || a.id.localeCompare(b.id),
          ),
        );
      } else if (modalMode === 'edit' && editingMember) {
        const result = await api.updateRoyalMember(editingMember.id, {
          displayName: displayName.trim(),
          notes: notes.trim(),
          imageDataUrl: imageDataUrl || undefined,
          removeImage,
        });
        setMembers((prev) =>
          prev.map((m) => (m.id === result.royalMember.id ? result.royalMember : m)),
        );
      }
      closeModal();
    } catch (err) {
      setModalError(formatFirestoreUiError(err, language));
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setIsDeleting(true);
    setDeleteError(null);
    try {
      await api.deleteRoyalMember(deleteTarget.id);
      setMembers((prev) => prev.filter((m) => m.id !== deleteTarget.id));
      setDeleteTarget(null);
    } catch (err) {
      setDeleteError(formatFirestoreUiError(err, language));
    } finally {
      setIsDeleting(false);
    }
  };

  const countByRankOrder = (rankOrder: number) =>
    members.filter((m) => m.rankOrder === rankOrder).length;

  const imperialCount = members.filter(
    (m) => getRoyalRankTier(m.rankOrder) === 'imperial_supreme',
  ).length;
  const supremeCount = members.filter((m) => getRoyalRankTier(m.rankOrder) === 'supreme').length;

  const tierSections: Array<{
    tier: RoyalRankTier;
    title: string;
    desc: string;
  }> = [
    {
      tier: 'imperial_supreme',
      title: t.tierImperialSupreme,
      desc: t.tierImperialSupremeDesc,
    },
    {
      tier: 'supreme',
      title: `${t.tierSupreme} · ${getKingdomLabel(kingdomId, language)}`,
      desc: t.tierSupremeDesc,
    },
  ];

  const renderMemberCard = (member: RoyalMember) => {
    const editable = canEditMember(member);
    const isImperial = getRoyalRankTier(member.rankOrder) === 'imperial_supreme';
    return (
      <article
        key={member.id}
        className={`ui-surface rounded-2xl overflow-hidden flex flex-col justify-between ${
          isImperial ? 'border-[var(--gold-border)]' : ''
        }`}
      >
        <div className="p-4 sm:p-5 flex items-center justify-between gap-3.5">
          <div className="flex items-center gap-3.5 min-w-0 flex-1">
            <div
              className={`w-13 h-13 rounded-full p-0.5 shrink-0 border-2 ${
                isImperial ? 'border-[var(--gold-border)]' : 'border-[var(--border-gold-strong)]'
              } bg-[var(--bg-canvas)] overflow-hidden`}
            >
              <div className="w-full h-full rounded-full overflow-hidden">
                <SafeImage
                  src={member.imageUrl}
                  alt={member.displayName}
                  fallbackType="royal"
                  className="w-full h-full object-cover object-center"
                />
              </div>
            </div>

            <div className="min-w-0 space-y-1">
              <div
                className={`flex items-center gap-1.5 text-xs font-bold ${
                  isImperial ? 'text-[var(--gold-text-strong)]' : 'text-[var(--text-accent)]'
                }`}
              >
                {isImperial ? (
                  <Crown className="w-3.5 h-3.5 shrink-0" />
                ) : (
                  <Shield className="w-3.5 h-3.5 shrink-0" />
                )}
                <span className="font-mono tabular-nums">
                  {String(member.rankOrder).padStart(2, '0')}
                </span>
                <span aria-hidden="true">·</span>
                <span className="truncate">
                  {getLocalizedKingdomRankTitle(member.rankOrder, member.rankTitle, language, kingdomId)}
                </span>
              </div>

              <h4 className="text-base font-bold text-[var(--text-primary)] truncate">
                {member.displayName}
              </h4>

              {member.notes && (
                <p className="text-xs text-[var(--text-subtle)] truncate">{member.notes}</p>
              )}
            </div>
          </div>

          <span className="ui-balance-box rounded-lg px-3 py-1.5 font-mono font-bold text-sm sm:text-base tabular-nums shrink-0">
            {t.infiniteSymbol}
          </span>
        </div>

        <div className="px-4 sm:px-5 py-2.5 bg-[var(--bg-surface-alt)] border-t border-[var(--border-gold-subtle)] flex items-center justify-between gap-2">
          <span className="text-[11px] font-medium text-[var(--text-subtle)]">
            {isImperial ? t.tierImperialSupreme : t.tierSupreme}
          </span>

          {editable ? (
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => openEditModal(member)}
                aria-label={t.editDataBtn}
                className="ui-btn ui-btn-sm ui-btn-secondary"
              >
                <Pencil className="w-3.5 h-3.5 shrink-0" />
                <span>{t.editDataBtn}</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setDeleteError(null);
                  setDeleteTarget(member);
                }}
                aria-label={t.delete}
                className="ui-btn ui-btn-sm ui-btn-danger"
              >
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
                <span>{t.delete}</span>
              </button>
            </div>
          ) : (
            <span
              className="inline-flex items-center gap-1 text-xs text-[var(--text-subtle)]"
              title={t.imperialGlobalOnlyNote}
            >
              <Lock className="w-3.5 h-3.5" />
              <span>{t.imperialGlobalOnlyNote.split(' ')[0]}</span>
            </span>
          )}
        </div>
      </article>
    );
  };

  return (
    <div className="space-y-6">
      {/* Executive Sovereign Registry Header */}
      <section className="ui-surface rounded-2xl overflow-hidden">
        <div className="p-5 sm:p-6 bg-[var(--bg-surface-elevated)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-xl bg-[var(--gold-bg)] border border-[var(--gold-border)] flex items-center justify-center text-[var(--gold-text-strong)] shrink-0">
              <Crown className="w-6 h-6" />
            </div>
            <div className="min-w-0 space-y-1">
              <h2 className="text-lg sm:text-xl font-bold text-[var(--text-primary)] truncate">
                {t.royalPanelHeading} — {getKingdomLabel(kingdomId, language)}
              </h2>
              <p className="text-xs text-[var(--text-muted)]">
                {canManageImperial ? t.registeredRoyalHint : t.imperialGlobalOnlyNote}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={() => openCreateModal()}
            className="ui-btn ui-btn-gold w-full sm:w-auto shrink-0"
          >
            <UserPlus className="w-4 h-4 shrink-0" />
            <span>{t.addRoyalMemberBtn}</span>
          </button>
        </div>

        {/* Hairline Royal Tier KPI Bar */}
        <div className="border-t border-[var(--border-gold-subtle)] grid grid-cols-3 divide-x rtl:divide-x-reverse divide-[var(--border-gold-subtle)] bg-[var(--bg-surface)]">
          <div className="px-4 py-3 sm:px-5">
            <p className="text-[11px] font-medium text-[var(--text-subtle)] truncate">
              {t.royalRegisteredCount}
            </p>
            <p className="text-base sm:text-lg font-bold font-mono tabular-nums text-[var(--text-primary)] mt-0.5">
              {isLoading ? '—' : members.length}
            </p>
          </div>
          <div className="px-4 py-3 sm:px-5">
            <p className="text-[11px] font-medium text-[var(--text-subtle)] truncate">
              {t.tierImperialSupreme}
            </p>
            <p className="text-base sm:text-lg font-bold font-mono tabular-nums text-[var(--gold-text)] mt-0.5">
              {isLoading ? '—' : imperialCount}
            </p>
          </div>
          <div className="px-4 py-3 sm:px-5">
            <p className="text-[11px] font-medium text-[var(--text-subtle)] truncate">
              {t.tierSupreme}
            </p>
            <p className="text-base sm:text-lg font-bold font-mono tabular-nums text-[var(--text-accent)] mt-0.5">
              {isLoading ? '—' : supremeCount}
            </p>
          </div>
        </div>
      </section>

      {isLoading ? (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-28 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-gold-subtle)] animate-pulse"
            />
          ))}
        </div>
      ) : error ? (
        <div className="ui-surface p-6 rounded-2xl border-[var(--alert-error-border)] text-center space-y-3">
          <p className="text-sm text-[var(--alert-error-text)]">{error}</p>
          <button
            type="button"
            onClick={() => loadRoyalMembers(kingdomId)}
            className="ui-btn ui-btn-gold"
          >
            {t.retry}
          </button>
        </div>
      ) : (
        <>
          {/* Section 1: Registered Sovereign Directory */}
          <section className="space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-gold-subtle)] pb-2.5">
              <h3 className="text-base sm:text-lg font-bold text-[var(--text-primary)]">
                {t.registeredRoyalHeading} ({members.length})
              </h3>
              <span className="text-xs text-[var(--text-subtle)]">{t.registeredRoyalHint}</span>
            </div>

            {members.length === 0 ? (
              <div className="ui-surface p-10 rounded-2xl text-center space-y-2">
                <p className="text-sm font-bold text-[var(--text-primary)]">
                  {t.noRoyalAdminTitle}
                </p>
                <p className="text-xs text-[var(--text-subtle)]">{t.noRoyalAdminDesc}</p>
              </div>
            ) : (
              <div className="space-y-6">
                {tierSections.map((sec) => {
                  const tierMembers = members.filter(
                    (m) => getRoyalRankTier(m.rankOrder) === sec.tier,
                  );
                  if (tierMembers.length === 0) return null;
                  return (
                    <div key={sec.tier} className="space-y-3">
                      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-1.5">
                        <div className="flex items-center gap-2">
                          <Crown
                            className={`w-4 h-4 shrink-0 ${
                              sec.tier === 'imperial_supreme'
                                ? 'text-[var(--gold-text)]'
                                : 'text-[var(--text-accent)]'
                            }`}
                          />
                          <h4 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
                            {sec.title} ({tierMembers.length})
                          </h4>
                        </div>
                        <span className="text-xs text-[var(--text-subtle)]">{sec.desc}</span>
                      </div>
                      <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
                        {tierMembers.map(renderMemberCard)}
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </section>

          {/* Section 2: Royal Rank Allocation Matrix */}
          <section className="space-y-5 pt-2">
            <div className="flex flex-wrap items-center justify-between gap-2 border-b border-[var(--border-gold-subtle)] pb-2.5">
              <h3 className="text-base sm:text-lg font-bold text-[var(--text-primary)]">
                {t.allRoyalRanksHeading} ({kingdomRanks.length})
              </h3>
              <span className="text-xs text-[var(--text-subtle)]">{t.multiMemberAllowedHint}</span>
            </div>

            {tierSections.map((sec) => {
              const ranksInTier = kingdomRanks.filter(
                (r) => getRoyalRankTier(r.rankOrder) === sec.tier,
              );
              const isImperialTier = sec.tier === 'imperial_supreme';
              const canCreateInTier = !isImperialTier || canManageImperial;

              return (
                <div key={sec.tier} className="space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Crown
                        className={`w-4 h-4 shrink-0 ${
                          isImperialTier ? 'text-[var(--gold-text)]' : 'text-[var(--text-accent)]'
                        }`}
                      />
                      <h4 className="text-sm sm:text-base font-bold text-[var(--text-primary)]">
                        {sec.title} ({ranksInTier.length})
                      </h4>
                    </div>
                    <span className="text-xs text-[var(--text-subtle)]">{sec.desc}</span>
                  </div>

                  <div className="ui-surface rounded-2xl overflow-hidden divide-y divide-[var(--border-gold-subtle)]">
                    {ranksInTier.map((rank) => {
                      const count = countByRankOrder(rank.rankOrder);
                      return (
                        <div
                          key={rank.rankOrder}
                          className="px-4 sm:px-5 py-3.5 flex items-center justify-between gap-4 hover:bg-[var(--bg-hover)] transition-colors"
                        >
                          <div className="flex items-center gap-3.5 min-w-0">
                            <span
                              className={`w-9 h-9 rounded-lg flex items-center justify-center font-mono text-xs font-bold tabular-nums shrink-0 ${
                                isImperialTier
                                  ? 'bg-[var(--gold-bg)] border border-[var(--gold-border)] text-[var(--gold-text-strong)]'
                                  : 'bg-[var(--bg-input)] border border-[var(--border-gold)] text-[var(--text-accent)]'
                              }`}
                            >
                              {String(rank.rankOrder).padStart(2, '0')}
                            </span>

                            <div className="min-w-0 space-y-0.5">
                              <div className="text-sm font-bold text-[var(--text-primary)] truncate">
                                {getLocalizedKingdomRankTitle(
                                  rank.rankOrder,
                                  rank.rankTitle,
                                  language,
                                  kingdomId,
                                )}
                              </div>
                              <div className="text-xs text-[var(--text-subtle)] tabular-nums">
                                {t.currentlyRegistered}{' '}
                                <strong className="font-mono text-[var(--text-secondary)]">
                                  {count}
                                </strong>{' '}
                                · {t.permanentBalance}{' '}
                                <span className="font-mono text-[var(--gold-text)]">
                                  {t.infiniteSymbol}
                                </span>
                              </div>
                            </div>
                          </div>

                          {canCreateInTier ? (
                            <button
                              type="button"
                              onClick={() => openCreateModal(rank.rankOrder)}
                              className="ui-btn ui-btn-sm ui-btn-primary shrink-0"
                            >
                              <UserPlus className="w-3.5 h-3.5 shrink-0" />
                              <span>{t.addToRankBtn}</span>
                            </button>
                          ) : (
                            <span
                              className="inline-flex items-center gap-1 text-xs text-[var(--text-subtle)] shrink-0 px-2"
                              title={t.imperialGlobalOnlyNote}
                            >
                              <Lock className="w-3.5 h-3.5" />
                            </span>
                          )}
                        </div>
                      );
                    })}
                  </div>
                </div>
              );
            })}
          </section>
        </>
      )}

      {/* Add / Edit Royal Member Modal */}
      <ModalShell
        isOpen={Boolean(modalMode)}
        onClose={() => !isSaving && closeModal()}
        title={
          modalMode === 'edit' && editingMember
            ? `${editingMember.rankOrder}. ${getLocalizedKingdomRankTitle(
                editingMember.rankOrder,
                editingMember.rankTitle,
                language,
                kingdomId,
              )}`
            : t.addRoyalMemberBtn
        }
        subtitle={`${modalMode === 'create' ? t.modalCreateRoyal : t.modalEditRoyal} · ${t.royalRankFixedNote}`}
        icon={<Crown className="w-4 h-4" />}
        disableClose={isSaving}
      >
        {modalError && (
          <div className="p-3 rounded-lg bg-[var(--alert-error-bg)] border border-[var(--alert-error-border)] text-[var(--alert-error-text)] text-xs flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-[var(--alert-error-icon)] shrink-0" />
            <span>{modalError}</span>
          </div>
        )}

        <form onSubmit={handleSave} className="space-y-4">
          {modalMode === 'create' && (
            <div>
              <label className="block text-sm font-medium text-[var(--text-body)] mb-1.5">
                {t.selectRankLabel}
              </label>
              <select
                value={selectedRankOrder}
                onChange={(e) => setSelectedRankOrder(Number(e.target.value))}
                className="ui-input px-3.5 py-2.5 text-sm"
              >
                {tierSections
                  .filter((sec) => canManageImperial || sec.tier !== 'imperial_supreme')
                  .map((sec) => (
                    <optgroup key={sec.tier} label={sec.title}>
                      {kingdomRanks
                        .filter((r) => getRoyalRankTier(r.rankOrder) === sec.tier)
                        .map((rank) => (
                          <option key={rank.rankOrder} value={rank.rankOrder}>
                            {rank.rankOrder}.{' '}
                            {getLocalizedKingdomRankTitle(
                              rank.rankOrder,
                              rank.rankTitle,
                              language,
                              kingdomId,
                            )}
                          </option>
                        ))}
                    </optgroup>
                  ))}
              </select>
            </div>
          )}

          <div>
            <label className="block text-sm font-medium text-[var(--text-body)] mb-1.5">
              {t.displayNameLabel}
            </label>
            <input
              type="text"
              value={displayName}
              onChange={(e) => setDisplayName(e.target.value)}
              placeholder={t.displayNamePlaceholder}
              className="ui-input px-3.5 py-2.5 text-sm"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[var(--text-body)] mb-1.5">
              {t.royalNotesLabel}
            </label>
            <input
              type="text"
              value={notes}
              onChange={(e) => setNotes(e.target.value)}
              placeholder={t.royalNotesPlaceholder}
              className="ui-input px-3.5 py-2.5 text-sm"
            />
          </div>

          <ImagePickerField
            label={t.royalImageLabel}
            currentImageUrl={editingMember?.imageUrl ?? null}
            pendingDataUrl={imageDataUrl}
            removeRequested={removeImage}
            onSelectDataUrl={(dataUrl) => {
              setImageDataUrl(dataUrl);
              setRemoveImage(false);
            }}
            onRequestRemove={() => {
              setImageDataUrl('');
              setRemoveImage(true);
            }}
            fallbackType="royal"
          />

          <div className="flex items-center gap-3 pt-2 border-t border-[var(--border-gold-subtle)]">
            <button
              type="submit"
              disabled={isSaving}
              className="ui-btn ui-btn-gold flex-1"
            >
              {isSaving
                ? t.saving
                : modalMode === 'create'
                  ? t.registerPublishBtn
                  : t.saveChanges}
            </button>
            <button
              type="button"
              disabled={isSaving}
              onClick={closeModal}
              className="ui-btn ui-btn-secondary"
            >
              {t.cancel}
            </button>
          </div>
        </form>
      </ModalShell>

      {/* Delete Royal Member Confirmation Modal */}
      <ModalShell
        isOpen={Boolean(deleteTarget)}
        onClose={() => !isDeleting && setDeleteTarget(null)}
        title={t.deleteRoyalMemberTitle}
        maxWidthClass="max-w-sm"
        dangerBorder
        disableClose={isDeleting}
      >
        {deleteTarget && (
          <div className="space-y-4">
            <p className="text-sm text-[var(--text-muted)] leading-relaxed">
              {t.deleteRoyalMemberConfirmPrefix}{' '}
              <strong className="text-[var(--text-primary)]">{deleteTarget.displayName}</strong>{' '}
              ({deleteTarget.rankOrder}.{' '}
              {getLocalizedKingdomRankTitle(
                deleteTarget.rankOrder,
                deleteTarget.rankTitle,
                language,
                kingdomId,
              )}
              ) {t.deleteRoyalMemberConfirmSuffix}
            </p>
            {deleteError && (
              <div className="p-3 rounded-lg bg-[var(--alert-error-bg)] border border-[var(--alert-error-border)] text-[var(--alert-error-text)] text-xs flex items-center gap-2">
                <AlertCircle className="w-4 h-4 text-[var(--alert-error-icon)] shrink-0" />
                <span>{deleteError}</span>
              </div>
            )}
            <div className="flex items-center gap-3 pt-2 border-t border-[var(--border-gold-subtle)]">
              <button
                type="button"
                disabled={isDeleting}
                onClick={handleConfirmDelete}
                className="ui-btn ui-btn-danger-solid flex-1"
              >
                {isDeleting ? t.deleting : t.confirmDelete}
              </button>
              <button
                type="button"
                disabled={isDeleting}
                onClick={() => setDeleteTarget(null)}
                className="ui-btn ui-btn-secondary"
              >
                {t.cancel}
              </button>
            </div>
          </div>
        )}
      </ModalShell>
    </div>
  );
}
