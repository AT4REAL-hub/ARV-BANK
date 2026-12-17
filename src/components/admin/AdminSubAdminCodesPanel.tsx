import { useState } from 'react';
import {
  KeyRound,
  Copy,
  Check,
  RefreshCw,
  Pause,
  Play,
  AlertCircle,
  CheckCircle2,
  PauseCircle,
} from 'lucide-react';
import { api } from '../../api';
import { formatFirestoreUiError } from '../../firebase';
import type { GuildSubAdminCode } from '../../types';
import { useAppPreferences } from '../../contexts/AppPreferencesContext';

interface AdminSubAdminCodesPanelProps {
  codes: GuildSubAdminCode[];
  isLoading: boolean;
  syncError?: string | null;
  onRetrySync?: () => void;
  onCodeUpdated: (updated: GuildSubAdminCode) => void;
}

export function AdminSubAdminCodesPanel({
  codes,
  isLoading,
  syncError,
  onRetrySync,
  onCodeUpdated,
}: AdminSubAdminCodesPanelProps) {
  const { t, language } = useAppPreferences();
  const [customInputs, setCustomInputs] = useState<Record<string, string>>({});
  const [busyGuildId, setBusyGuildId] = useState<string | null>(null);
  const [copiedGuildId, setCopiedGuildId] = useState<string | null>(null);
  const [copiedAll, setCopiedAll] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleCopyOne = async (item: GuildSubAdminCode) => {
    try {
      await navigator.clipboard.writeText(`${item.guildName} : ${item.code}`);
      setCopiedGuildId(item.guildId);
      setTimeout(() => setCopiedGuildId((prev) => (prev === item.guildId ? null : prev)), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleCopyAll = async () => {
    if (codes.length === 0) return;
    const text = codes.map((c, idx) => `${idx + 1}. ${c.guildName} : ${c.code}`).join('\n');
    try {
      await navigator.clipboard.writeText(text);
      setCopiedAll(true);
      setTimeout(() => setCopiedAll(false), 2200);
    } catch {
      // ignore clipboard errors
    }
  };

  const handleSaveCustom = async (item: GuildSubAdminCode) => {
    const raw = (customInputs[item.guildId] ?? '').trim();
    if (!/^\d{4}$/.test(raw)) {
      setError(
        language === 'en'
          ? 'Please enter exactly 4 English digits.'
          : 'يجب أن يتكون الكود من 4 أرقام إنجليزية صحيحة.',
      );
      return;
    }

    setError(null);
    setBusyGuildId(item.guildId);
    try {
      const res = await api.setGuildSubAdminCode(
        item.guildId,
        item.kingdomId,
        item.guildName,
        raw,
        item.active,
      );
      onCodeUpdated(res.codeItem);
      setCustomInputs((prev) => ({ ...prev, [item.guildId]: '' }));
    } catch (err) {
      setError(formatFirestoreUiError(err, language));
    } finally {
      setBusyGuildId(null);
    }
  };

  const handleRegenerate = async (item: GuildSubAdminCode) => {
    setError(null);
    setBusyGuildId(item.guildId);
    try {
      const res = await api.setGuildSubAdminCode(
        item.guildId,
        item.kingdomId,
        item.guildName,
        undefined,
        item.active,
      );
      onCodeUpdated(res.codeItem);
    } catch (err) {
      setError(formatFirestoreUiError(err, language));
    } finally {
      setBusyGuildId(null);
    }
  };

  const handleToggleActive = async (item: GuildSubAdminCode) => {
    setError(null);
    setBusyGuildId(item.guildId);
    try {
      const nextActive = !item.active;
      await api.toggleGuildSubAdminCodeActive(item.guildId, nextActive);
      onCodeUpdated({
        ...item,
        active: nextActive,
      });
    } catch (err) {
      setError(formatFirestoreUiError(err, language));
    } finally {
      setBusyGuildId(null);
    }
  };

  const activeError = error || syncError;
  const activeCount = codes.filter((c) => c.active).length;
  const pausedCount = codes.length - activeCount;

  return (
    <div className="space-y-5">
      {/* Executive Access Vault Masthead */}
      <section className="ui-surface rounded-2xl overflow-hidden">
        <div className="p-5 sm:p-6 bg-[var(--bg-surface-elevated)] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="flex items-center gap-3.5 min-w-0">
            <div className="w-12 h-12 rounded-xl bg-[var(--bg-gold-soft)] border border-[var(--border-gold)] flex items-center justify-center text-[var(--text-accent)] shrink-0">
              <KeyRound className="w-6 h-6" />
            </div>
            <div className="min-w-0 space-y-1">
              <h2 className="text-lg sm:text-xl font-bold text-[var(--text-primary)] truncate">
                {t.subAdminCodesTitle}
              </h2>
              <p className="text-xs text-[var(--text-muted)]">{t.feature3Desc}</p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2.5 w-full sm:w-auto">
            {onRetrySync && (
              <button
                type="button"
                onClick={onRetrySync}
                disabled={isLoading}
                className="ui-btn ui-btn-secondary"
              >
                <RefreshCw className={`w-4 h-4 shrink-0 ${isLoading ? 'animate-spin' : ''}`} />
                <span>{t.retry}</span>
              </button>
            )}
            {codes.length > 0 && (
              <button
                type="button"
                onClick={handleCopyAll}
                className="ui-btn ui-btn-gold shrink-0 flex-1 sm:flex-initial"
              >
                {copiedAll ? <Check className="w-4 h-4 shrink-0" /> : <Copy className="w-4 h-4 shrink-0" />}
                <span>{copiedAll ? t.copiedAllCodes : t.copyAllCodesBtn}</span>
              </button>
            )}
          </div>
        </div>

        {/* Hairline Summary Strip */}
        <div className="border-t border-[var(--border-gold-subtle)] grid grid-cols-3 divide-x rtl:divide-x-reverse divide-[var(--border-gold-subtle)] bg-[var(--bg-surface)]">
          <div className="px-4 py-3 sm:px-5">
            <p className="text-[11px] font-medium text-[var(--text-subtle)] truncate">
              {t.tabGuilds}
            </p>
            <p className="text-base sm:text-lg font-bold font-mono tabular-nums text-[var(--text-primary)] mt-0.5">
              {isLoading ? '—' : codes.length}
            </p>
          </div>
          <div className="px-4 py-3 sm:px-5">
            <p className="text-[11px] font-medium text-[var(--text-subtle)] truncate">
              {t.codeActive}
            </p>
            <p className="text-base sm:text-lg font-bold font-mono tabular-nums text-[var(--alert-success-icon)] mt-0.5">
              {isLoading ? '—' : activeCount}
            </p>
          </div>
          <div className="px-4 py-3 sm:px-5">
            <p className="text-[11px] font-medium text-[var(--text-subtle)] truncate">
              {t.codePaused}
            </p>
            <p className="text-base sm:text-lg font-bold font-mono tabular-nums text-[var(--text-muted)] mt-0.5">
              {isLoading ? '—' : pausedCount}
            </p>
          </div>
        </div>
      </section>

      {activeError && (
        <div className="p-3.5 rounded-xl bg-[var(--alert-error-bg)] border border-[var(--alert-error-border)] text-[var(--alert-error-text)] text-sm flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <AlertCircle className="w-4 h-4 text-[var(--alert-error-icon)] shrink-0" />
            <span>{activeError}</span>
          </div>
        </div>
      )}

      {isLoading ? (
        <div className="space-y-3">
          {[1, 2, 3, 4].map((n) => (
            <div
              key={n}
              className="h-20 rounded-2xl bg-[var(--bg-surface)] border border-[var(--border-gold-subtle)] animate-pulse"
            />
          ))}
        </div>
      ) : codes.length === 0 ? (
        <div className="ui-surface p-12 rounded-2xl text-center">
          <p className="text-sm text-[var(--text-subtle)]">{t.noCodesYet}</p>
        </div>
      ) : (
        <>
          {/* Mobile Actionable Access Cards */}
          <div className="md:hidden space-y-3">
            {codes.map((item, idx) => {
              const isBusy = busyGuildId === item.guildId;
              const isCopied = copiedGuildId === item.guildId;
              const customVal = customInputs[item.guildId] ?? '';

              return (
                <article key={item.guildId} className="ui-surface rounded-2xl p-4 space-y-3.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="min-w-0 space-y-1">
                      <div className="flex items-center gap-2 text-xs text-[var(--text-subtle)]">
                        <span className="font-mono tabular-nums">#{idx + 1}</span>
                        <span aria-hidden="true">·</span>
                        <span
                          className={`inline-flex items-center gap-1 font-semibold ${
                            item.active
                              ? 'text-[var(--alert-success-icon)]'
                              : 'text-[var(--text-negative)]'
                          }`}
                        >
                          {item.active ? (
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          ) : (
                            <PauseCircle className="w-3.5 h-3.5" />
                          )}
                          <span>{item.active ? t.codeActive : t.codePaused}</span>
                        </span>
                      </div>
                      <h3 className="text-base font-bold text-[var(--text-primary)] truncate">
                        {item.guildName}
                      </h3>
                    </div>

                    <button
                      type="button"
                      onClick={() => handleCopyOne(item)}
                      title={t.copiedCode}
                      className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg ui-balance-box cursor-pointer shrink-0"
                    >
                      <span
                        dir="ltr"
                        className="font-mono font-bold text-base tracking-[0.2em] tabular-nums"
                      >
                        {item.code}
                      </span>
                      {isCopied ? (
                        <Check className="w-3.5 h-3.5 text-[var(--alert-success-icon)] shrink-0" />
                      ) : (
                        <Copy className="w-3.5 h-3.5 opacity-80 shrink-0" />
                      )}
                    </button>
                  </div>

                  <div className="pt-3 border-t border-[var(--border-gold-subtle)] flex flex-wrap items-center gap-2">
                    <input
                      type="text"
                      inputMode="numeric"
                      maxLength={4}
                      value={customVal}
                      onChange={(e) => {
                        const digits = e.target.value.replace(/\D/g, '').slice(0, 4);
                        setCustomInputs((prev) => ({ ...prev, [item.guildId]: digits }));
                      }}
                      placeholder={t.customCodePlaceholder}
                      dir="ltr"
                      className="ui-input w-24 min-h-[38px] px-2.5 py-1.5 text-center font-mono text-xs"
                    />
                    {customVal.length === 4 && (
                      <button
                        type="button"
                        disabled={isBusy}
                        onClick={() => handleSaveCustom(item)}
                        className="ui-btn ui-btn-sm ui-btn-gold"
                      >
                        {t.saveCustomCodeBtn}
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleRegenerate(item)}
                      className="ui-btn ui-btn-sm ui-btn-secondary flex-1"
                    >
                      <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                      <span>{t.regenerateCodeBtn}</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy}
                      onClick={() => handleToggleActive(item)}
                      className="ui-btn ui-btn-sm ui-btn-secondary"
                    >
                      {item.active ? (
                        <>
                          <Pause className="w-3.5 h-3.5 shrink-0" />
                          <span>{t.pauseCodeBtn}</span>
                        </>
                      ) : (
                        <>
                          <Play className="w-3.5 h-3.5 shrink-0" />
                          <span>{t.enableCodeBtn}</span>
                        </>
                      )}
                    </button>
                  </div>
                </article>
              );
            })}
          </div>

          {/* Desktop Ledger Table */}
          <div className="hidden md:block ui-surface overflow-x-auto rounded-2xl">
            <table className="w-full text-start border-collapse">
              <thead>
                <tr className="border-b border-[var(--border-gold-subtle)] text-xs text-[var(--text-muted)] bg-[var(--bg-surface-alt)]">
                  <th className="py-3.5 px-4 font-semibold text-start w-12">#</th>
                  <th className="py-3.5 px-4 font-semibold text-start">{t.colGuildName}</th>
                  <th className="py-3.5 px-4 font-semibold text-start">{t.colSubAdminCode}</th>
                  <th className="py-3.5 px-4 font-semibold text-start">{t.colCodeStatus}</th>
                  <th className="py-3.5 px-4 font-semibold text-end">{t.colActions}</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[var(--border-gold-subtle)] text-xs sm:text-sm">
                {codes.map((item, idx) => {
                  const isBusy = busyGuildId === item.guildId;
                  const isCopied = copiedGuildId === item.guildId;
                  const customVal = customInputs[item.guildId] ?? '';

                  return (
                    <tr key={item.guildId} className="hover:bg-[var(--bg-hover)] transition-colors">
                      <td className="py-3.5 px-4 font-mono text-[var(--text-subtle)] tabular-nums">
                        {String(idx + 1).padStart(2, '0')}
                      </td>
                      <td className="py-3.5 px-4 font-bold text-[var(--text-primary)]">
                        {item.guildName}
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="inline-flex items-center gap-2">
                          <span
                            dir="ltr"
                            className="inline-block px-3 py-1 rounded-lg ui-balance-box font-mono font-bold text-base tracking-[0.22em] tabular-nums"
                          >
                            {item.code}
                          </span>
                          <button
                            type="button"
                            onClick={() => handleCopyOne(item)}
                            className="ui-btn ui-btn-sm ui-btn-secondary"
                          >
                            {isCopied ? (
                              <>
                                <Check className="w-3.5 h-3.5 text-[var(--alert-success-icon)] shrink-0" />
                                <span className="text-[var(--alert-success-text)]">{t.copiedCode}</span>
                              </>
                            ) : (
                              <>
                                <Copy className="w-3.5 h-3.5 shrink-0" />
                                <span>{t.copyCodeBtn}</span>
                              </>
                            )}
                          </button>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 whitespace-nowrap">
                        <span
                          className={`inline-flex items-center gap-1.5 text-xs font-semibold ${
                            item.active
                              ? 'text-[var(--alert-success-icon)]'
                              : 'text-[var(--text-negative)]'
                          }`}
                        >
                          {item.active ? (
                            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          ) : (
                            <PauseCircle className="w-3.5 h-3.5 shrink-0" />
                          )}
                          <span>{item.active ? t.codeActive : t.codePaused}</span>
                        </span>
                      </td>
                      <td className="py-3.5 px-4">
                        <div className="flex flex-wrap items-center justify-end gap-1.5">
                          <input
                            type="text"
                            inputMode="numeric"
                            maxLength={4}
                            value={customVal}
                            onChange={(e) => {
                              const digits = e.target.value.replace(/\D/g, '').slice(0, 4);
                              setCustomInputs((prev) => ({ ...prev, [item.guildId]: digits }));
                            }}
                            placeholder={t.customCodePlaceholder}
                            dir="ltr"
                            className="ui-input w-20 min-h-[36px] px-2 py-1.5 text-center font-mono text-xs"
                          />
                          {customVal.length === 4 && (
                            <button
                              type="button"
                              disabled={isBusy}
                              onClick={() => handleSaveCustom(item)}
                              className="ui-btn ui-btn-sm ui-btn-gold"
                            >
                              {t.saveCustomCodeBtn}
                            </button>
                          )}
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleRegenerate(item)}
                            className="ui-btn ui-btn-sm ui-btn-secondary"
                          >
                            <RefreshCw className="w-3.5 h-3.5 shrink-0" />
                            <span>{t.regenerateCodeBtn}</span>
                          </button>
                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleToggleActive(item)}
                            className="ui-btn ui-btn-sm ui-btn-secondary"
                          >
                            {item.active ? (
                              <>
                                <Pause className="w-3.5 h-3.5 shrink-0" />
                                <span>{t.pauseCodeBtn}</span>
                              </>
                            ) : (
                              <>
                                <Play className="w-3.5 h-3.5 shrink-0" />
                                <span>{t.enableCodeBtn}</span>
                              </>
                            )}
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </>
      )}
    </div>
  );
}
