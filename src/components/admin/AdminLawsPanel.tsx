import { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertCircle,
  AlignCenter,
  AlignLeft,
  AlignRight,
  Bold,
  CheckCircle2,
  Eye,
  Italic,
  Palette,
  Pencil,
  RefreshCw,
  RemoveFormatting,
  RotateCcw,
  Save,
  Scale,
  Trash2,
  Type,
  Underline,
} from 'lucide-react';
import { api } from '../../api';
import { formatFirestoreUiError } from '../../firebase';
import { useAppPreferences } from '../../contexts/AppPreferencesContext';
import { extractLawsPlainText, sanitizeLawsHtml } from '../../lib/laws-sanitizer';
import { ModalShell } from '../ui/ModalShell';
import { SafeLawsContent, populateEditableElementFromHtml } from '../SafeLawsContent';

const FONT_SIZE_OPTIONS = [
  { labelAr: 'صغير', labelEn: 'Small', value: '13px' },
  { labelAr: 'عادي', labelEn: 'Normal', value: '16px' },
  { labelAr: 'متوسط', labelEn: 'Medium', value: '19px' },
  { labelAr: 'كبير', labelEn: 'Large', value: '23px' },
  { labelAr: 'كبير جداً', labelEn: 'Heading', value: '28px' },
];

const COLOR_SWATCHES = [
  '#E9C46A',
  '#7DD3FC',
  '#F4F8FC',
  '#34D399',
  '#FBBF24',
  '#F87171',
  '#C084FC',
  '#0F4C81',
  '#152538',
];

export function AdminLawsPanel() {
  const { t, language } = useAppPreferences();
  const isEn = language === 'en';

  const editorRef = useRef<HTMLDivElement | null>(null);
  const savedRangeRef = useRef<Range | null>(null);

  const [mode, setMode] = useState<'edit' | 'preview'>('edit');
  const [savedContent, setSavedContent] = useState('');
  const [draftContent, setDraftContent] = useState('');
  const [savedUpdatedAt, setSavedUpdatedAt] = useState<string | null>(null);

  const [isLoading, setIsLoading] = useState(true);
  const [isSaving, setIsSaving] = useState(false);
  const [isDeleting, setIsDeleting] = useState(false);
  const [isDeleteModalOpen, setIsDeleteModalOpen] = useState(false);

  const [error, setError] = useState<string | null>(null);
  const [success, setSuccess] = useState<string | null>(null);
  const [selectedColor, setSelectedColor] = useState('#E9C46A');

  const syncEditorDomWithHtml = useCallback((html: string) => {
    const el = editorRef.current;
    if (!el) return;
    populateEditableElementFromHtml(el, html);
  }, []);

  const loadLaws = useCallback(
    async (forceRefresh = true) => {
      setIsLoading(true);
      setError(null);
      try {
        const res = await api.getKingdomLaws({ forceRefresh });
        setSavedContent(res.content);
        setDraftContent(res.content);
        setSavedUpdatedAt(res.updatedAt);
        requestAnimationFrame(() => {
          syncEditorDomWithHtml(res.content);
        });
      } catch (err) {
        setError(formatFirestoreUiError(err, language));
      } finally {
        setIsLoading(false);
      }
    },
    [language, syncEditorDomWithHtml],
  );

  useEffect(() => {
    void loadLaws(true);
  }, [loadLaws]);

  // Populate editor cleanly whenever switching back from preview -> edit
  useEffect(() => {
    if (mode === 'edit' && !isLoading) {
      requestAnimationFrame(() => {
        syncEditorDomWithHtml(draftContent);
      });
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, isLoading]);

  const captureSelection = useCallback(() => {
    const editor = editorRef.current;
    const sel = window.getSelection();
    if (!editor || !sel || sel.rangeCount === 0) return;
    const range = sel.getRangeAt(0);
    if (editor.contains(range.commonAncestorContainer)) {
      savedRangeRef.current = range.cloneRange();
    }
  }, []);

  const restoreSelection = useCallback(() => {
    const editor = editorRef.current;
    if (!editor) return;
    editor.focus({ preventScroll: true });
    const sel = window.getSelection();
    if (!sel) return;
    if (savedRangeRef.current && editor.contains(savedRangeRef.current.commonAncestorContainer)) {
      sel.removeAllRanges();
      sel.addRange(savedRangeRef.current);
    }
  }, []);

  const handleEditorInput = useCallback(() => {
    const editor = editorRef.current;
    if (!editor) return;
    setDraftContent(editor.innerHTML);
    setSuccess(null);
  }, []);

  const runExecCommand = (command: string, value?: string) => {
    restoreSelection();
    try {
      document.execCommand('styleWithCSS', false, 'true');
    } catch {
      // ignore on browsers without styleWithCSS support
    }
    document.execCommand(command, false, value);
    captureSelection();
    handleEditorInput();
  };

  const applyFontSize = (pxValue: string) => {
    const editor = editorRef.current;
    if (!editor || !pxValue) return;
    restoreSelection();
    const sel = window.getSelection();

    if (sel && sel.rangeCount > 0 && sel.getRangeAt(0).collapsed) {
      const span = document.createElement('span');
      span.style.fontSize = pxValue;
      const zwsp = document.createTextNode('\u200B');
      span.appendChild(zwsp);
      const range = sel.getRangeAt(0);
      range.insertNode(span);
      const nextRange = document.createRange();
      nextRange.setStart(zwsp, 1);
      nextRange.collapse(true);
      sel.removeAllRanges();
      sel.addRange(nextRange);
      savedRangeRef.current = nextRange.cloneRange();
      handleEditorInput();
      return;
    }

    try {
      document.execCommand('styleWithCSS', false, 'false');
    } catch {
      // ignore
    }
    document.execCommand('fontSize', false, '7');
    const fontEls = editor.querySelectorAll('font[size="7"]');
    fontEls.forEach((fontEl) => {
      const span = document.createElement('span');
      span.style.fontSize = pxValue;
      while (fontEl.firstChild) {
        span.appendChild(fontEl.firstChild);
      }
      fontEl.parentNode?.replaceChild(span, fontEl);
    });
    captureSelection();
    handleEditorInput();
  };

  const applyTextColor = (color: string) => {
    setSelectedColor(color);
    const editor = editorRef.current;
    if (!editor) return;
    restoreSelection();
    const sel = window.getSelection();

    if (sel && sel.rangeCount > 0 && sel.getRangeAt(0).collapsed) {
      const span = document.createElement('span');
      span.style.color = color;
      const zwsp = document.createTextNode('\u200B');
      span.appendChild(zwsp);
      const range = sel.getRangeAt(0);
      range.insertNode(span);
      const nextRange = document.createRange();
      nextRange.setStart(zwsp, 1);
      nextRange.collapse(true);
      sel.removeAllRanges();
      sel.addRange(nextRange);
      savedRangeRef.current = nextRange.cloneRange();
      handleEditorInput();
      return;
    }

    try {
      document.execCommand('styleWithCSS', false, 'true');
    } catch {
      // ignore
    }
    document.execCommand('foreColor', false, color);
    const fontEls = editor.querySelectorAll('font[color]');
    fontEls.forEach((fontEl) => {
      const span = document.createElement('span');
      const col = fontEl.getAttribute('color');
      if (col) span.style.color = col;
      while (fontEl.firstChild) {
        span.appendChild(fontEl.firstChild);
      }
      fontEl.parentNode?.replaceChild(span, fontEl);
    });
    captureSelection();
    handleEditorInput();
  };

  const resetTextColor = () => {
    restoreSelection();
    const editor = editorRef.current;
    if (!editor) return;
    const sel = window.getSelection();
    if (!sel || sel.rangeCount === 0) return;
    try {
      document.execCommand('styleWithCSS', false, 'true');
      document.execCommand('foreColor', false, 'inherit');
    } catch {
      // ignore
    }
    captureSelection();
    handleEditorInput();
  };

  const handleSaveChanges = async () => {
    setError(null);
    setSuccess(null);

    const rawHtml =
      mode === 'edit' && editorRef.current ? editorRef.current.innerHTML : draftContent;
    const sanitized = sanitizeLawsHtml(rawHtml);
    const plain = extractLawsPlainText(sanitized);

    if (plain.trim().length === 0) {
      setError(
        isEn
          ? 'Please write the laws text before saving, or use "Delete Laws" to remove them.'
          : 'يرجى كتابة نص القوانين قبل الحفظ، أو استخدام زر «حذف القوانين» لمسحها بالكامل.',
      );
      return;
    }

    setIsSaving(true);
    try {
      const saved = await api.updateKingdomLaws(sanitized);
      setSavedContent(saved.content);
      setDraftContent(saved.content);
      setSavedUpdatedAt(saved.updatedAt);
      if (mode === 'edit') {
        syncEditorDomWithHtml(saved.content);
      }
      setSuccess(t.lawsSavedSuccess);
    } catch (err) {
      // Keep draftContent and editor DOM intact on save failure
      setError(formatFirestoreUiError(err, language));
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDelete = async () => {
    setError(null);
    setSuccess(null);
    setIsDeleting(true);
    try {
      const cleared = await api.deleteKingdomLaws();
      setSavedContent(cleared.content);
      setDraftContent('');
      setSavedUpdatedAt(cleared.updatedAt);
      if (editorRef.current) {
        editorRef.current.replaceChildren();
      }
      setIsDeleteModalOpen(false);
      setMode('edit');
      setSuccess(t.lawsDeletedSuccess);
    } catch (err) {
      setError(formatFirestoreUiError(err, language));
      setIsDeleteModalOpen(false);
    } finally {
      setIsDeleting(false);
    }
  };

  const handleFocusEditMode = () => {
    setMode('edit');
    requestAnimationFrame(() => {
      editorRef.current?.focus();
    });
  };

  const plainDraftText = extractLawsPlainText(draftContent);
  const isDraftEmpty = plainDraftText.trim().length === 0;
  const hasPublishedLaws = extractLawsPlainText(savedContent).trim().length > 0;
  const hasUnsavedChanges = sanitizeLawsHtml(draftContent) !== sanitizeLawsHtml(savedContent);

  return (
    <div className="space-y-5">
      {/* Header & Main Actions Card */}
      <div className="ui-surface rounded-2xl p-4 sm:p-6 space-y-4">
        <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
          <div className="flex items-start gap-3 min-w-0">
            <div className="w-11 h-11 rounded-xl bg-[var(--bg-gold-soft)] border border-[var(--border-gold)] flex items-center justify-center text-[var(--text-accent)] shrink-0">
              <Scale className="w-5 h-5" />
            </div>
            <div className="min-w-0 space-y-1">
              <h2 className="text-lg sm:text-xl font-bold text-[var(--text-primary)]">
                {t.lawsPanelTitle}
              </h2>
              <p className="text-xs sm:text-sm text-[var(--text-muted)]">
                {t.lawsPanelSubtitle}
              </p>
              {savedUpdatedAt && (
                <p className="text-xs text-[var(--text-subtle)]">
                  {t.lawsLastUpdated}{' '}
                  <span className="font-mono tabular-nums">
                    {new Date(savedUpdatedAt).toLocaleString(isEn ? 'en-US' : 'ar-SA')}
                  </span>
                </p>
              )}
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {/* Mode Segmented Toggle: Edit Laws vs Visitor Preview */}
            <div className="inline-flex items-center p-1 rounded-lg bg-[var(--bg-input)] border border-[var(--border-gold)]">
              <button
                type="button"
                onClick={handleFocusEditMode}
                className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'edit'
                    ? 'bg-[var(--btn-gold-bg)] text-[var(--btn-gold-text)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Pencil className="w-3.5 h-3.5 shrink-0" />
                <span>{t.lawsEditBtn}</span>
              </button>

              <button
                type="button"
                onClick={() => setMode('preview')}
                className={`inline-flex items-center gap-1.5 min-h-[36px] px-3 py-1.5 rounded-md text-xs font-bold transition-colors cursor-pointer whitespace-nowrap ${
                  mode === 'preview'
                    ? 'bg-[var(--btn-gold-bg)] text-[var(--btn-gold-text)]'
                    : 'text-[var(--text-muted)] hover:text-[var(--text-primary)]'
                }`}
              >
                <Eye className="w-3.5 h-3.5 shrink-0" />
                <span>{t.lawsPreviewBtn}</span>
              </button>
            </div>

            <button
              type="button"
              disabled={isLoading || isSaving || isDeleting}
              onClick={() => void loadLaws(true)}
              className="ui-btn ui-btn-secondary"
            >
              <RefreshCw className={`w-4 h-4 shrink-0 ${isLoading ? 'animate-spin' : ''}`} />
              <span>{t.refreshDataBtn}</span>
            </button>
          </div>
        </div>

        {error && (
          <div className="p-3.5 rounded-xl bg-[var(--alert-error-bg)] border border-[var(--alert-error-border)] text-[var(--alert-error-text)] text-xs sm:text-sm flex items-center gap-2.5">
            <AlertCircle className="w-4 h-4 text-[var(--alert-error-icon)] shrink-0" />
            <span>{error}</span>
          </div>
        )}

        {success && (
          <div className="p-3.5 rounded-xl bg-[var(--alert-success-bg)] border border-[var(--alert-success-border)] text-[var(--alert-success-text)] text-xs sm:text-sm flex items-center gap-2.5">
            <CheckCircle2 className="w-4 h-4 text-[var(--alert-success-icon)] shrink-0" />
            <span>{success}</span>
          </div>
        )}
      </div>

      {/* Editor / Preview Surface */}
      <div className="ui-surface rounded-2xl overflow-hidden">
        {isLoading ? (
          <div className="p-6 space-y-3">
            <div className="h-5 w-1/3 rounded bg-[var(--bg-surface-alt)] animate-pulse" />
            <div className="h-44 w-full rounded-xl bg-[var(--bg-surface-alt)] animate-pulse" />
          </div>
        ) : mode === 'preview' ? (
          <div className="p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between gap-3 border-b border-[var(--border-gold-subtle)] pb-3">
              <p className="text-xs sm:text-sm font-bold text-[var(--text-primary)]">
                {t.lawsPreviewBtn}
              </p>
              <button
                type="button"
                onClick={handleFocusEditMode}
                className="inline-flex items-center gap-1.5 text-xs font-bold text-[var(--text-accent)] hover:underline cursor-pointer"
              >
                <Pencil className="w-3.5 h-3.5" />
                <span>{t.lawsEditBtn}</span>
              </button>
            </div>

            {isDraftEmpty ? (
              <div className="ui-surface-inset rounded-xl py-12 px-5 text-center space-y-2">
                <p className="text-base font-bold text-[var(--text-primary)]">
                  {t.noPublishedLaws}
                </p>
                <p className="text-xs text-[var(--text-muted)]">{t.noPublishedLawsSub}</p>
              </div>
            ) : (
              <div className="ui-surface-inset rounded-xl p-4 sm:p-6 max-h-[60dvh] overflow-y-auto">
                <SafeLawsContent content={draftContent} />
              </div>
            )}
          </div>
        ) : (
          <div className="flex flex-col">
            {/* Rich Formatting Toolbar */}
            <div className="px-3 sm:px-4 py-2.5 border-b border-[var(--border-gold-subtle)] bg-[var(--bg-surface-elevated)] flex flex-wrap items-center gap-1.5 sm:gap-2">
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => runExecCommand('bold')}
                title={t.lawsFormatBold}
                aria-label={t.lawsFormatBold}
                className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-[var(--border-gold)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-accent)] hover:border-[var(--border-gold-strong)] transition-colors cursor-pointer"
              >
                <Bold className="w-4 h-4" />
              </button>

              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => runExecCommand('italic')}
                title={t.lawsFormatItalic}
                aria-label={t.lawsFormatItalic}
                className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-[var(--border-gold)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-accent)] hover:border-[var(--border-gold-strong)] transition-colors cursor-pointer"
              >
                <Italic className="w-4 h-4" />
              </button>

              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => runExecCommand('underline')}
                title={t.lawsFormatUnderline}
                aria-label={t.lawsFormatUnderline}
                className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-[var(--border-gold)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-accent)] hover:border-[var(--border-gold-strong)] transition-colors cursor-pointer"
              >
                <Underline className="w-4 h-4" />
              </button>

              <span className="h-5 w-px bg-[var(--border-gold-subtle)] mx-0.5" aria-hidden="true" />

              {/* Font Size Selector */}
              <div className="inline-flex items-center gap-1.5 px-2 h-9 rounded-lg border border-[var(--border-gold)] bg-[var(--bg-surface)]">
                <Type className="w-3.5 h-3.5 text-[var(--text-accent)] shrink-0" />
                <select
                  aria-label={t.lawsFormatSizeLabel}
                  defaultValue="16px"
                  onChange={(e) => applyFontSize(e.target.value)}
                  className="bg-transparent text-xs font-semibold text-[var(--text-primary)] focus:outline-none cursor-pointer"
                >
                  {FONT_SIZE_OPTIONS.map((opt) => (
                    <option
                      key={opt.value}
                      value={opt.value}
                      className="bg-[var(--bg-surface)] text-[var(--text-primary)]"
                    >
                      {isEn ? `${opt.labelEn} (${opt.value})` : `${opt.labelAr} (${opt.value})`}
                    </option>
                  ))}
                </select>
              </div>

              <span className="h-5 w-px bg-[var(--border-gold-subtle)] mx-0.5" aria-hidden="true" />

              {/* Color Swatches + Custom Color Picker */}
              <div
                className="inline-flex flex-wrap items-center gap-1 px-2 py-1 rounded-lg border border-[var(--border-gold)] bg-[var(--bg-surface)]"
                role="group"
                aria-label={t.lawsFormatColorLabel}
              >
                {COLOR_SWATCHES.map((hex) => (
                  <button
                    key={hex}
                    type="button"
                    onMouseDown={(e) => e.preventDefault()}
                    onClick={() => applyTextColor(hex)}
                    title={hex}
                    aria-label={`${t.lawsFormatColorLabel} ${hex}`}
                    className={`w-5 h-5 rounded-full border transition-transform cursor-pointer hover:scale-110 ${
                      selectedColor.toLowerCase() === hex.toLowerCase()
                        ? 'border-[var(--text-accent)] scale-110'
                        : 'border-white/25'
                    }`}
                    style={{ backgroundColor: hex }}
                  />
                ))}

                <label
                  title={t.lawsFormatColorCustom}
                  className="inline-flex items-center justify-center w-6 h-6 rounded-md hover:bg-[var(--bg-hover)] cursor-pointer text-[var(--text-accent)]"
                >
                  <Palette className="w-3.5 h-3.5" />
                  <input
                    type="color"
                    value={selectedColor}
                    aria-label={t.lawsFormatColorCustom}
                    onChange={(e) => applyTextColor(e.target.value)}
                    className="sr-only"
                  />
                </label>

                <button
                  type="button"
                  onMouseDown={(e) => e.preventDefault()}
                  onClick={resetTextColor}
                  title={t.lawsFormatColorReset}
                  aria-label={t.lawsFormatColorReset}
                  className="inline-flex items-center gap-1 px-2 h-6 rounded text-[11px] font-semibold text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:bg-[var(--bg-hover)] cursor-pointer transition-colors"
                >
                  <RotateCcw className="w-3 h-3 shrink-0" />
                  <span>{t.lawsFormatColorReset}</span>
                </button>
              </div>

              <span className="h-5 w-px bg-[var(--border-gold-subtle)] mx-0.5" aria-hidden="true" />

              {/* Text Alignment */}
              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => runExecCommand('justifyRight')}
                title={t.lawsFormatAlignRight}
                aria-label={t.lawsFormatAlignRight}
                className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-[var(--border-gold)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-accent)] hover:border-[var(--border-gold-strong)] transition-colors cursor-pointer"
              >
                <AlignRight className="w-4 h-4" />
              </button>

              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => runExecCommand('justifyCenter')}
                title={t.lawsFormatAlignCenter}
                aria-label={t.lawsFormatAlignCenter}
                className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-[var(--border-gold)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-accent)] hover:border-[var(--border-gold-strong)] transition-colors cursor-pointer"
              >
                <AlignCenter className="w-4 h-4" />
              </button>

              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => runExecCommand('justifyLeft')}
                title={t.lawsFormatAlignLeft}
                aria-label={t.lawsFormatAlignLeft}
                className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-[var(--border-gold)] bg-[var(--bg-surface)] text-[var(--text-secondary)] hover:text-[var(--text-accent)] hover:border-[var(--border-gold-strong)] transition-colors cursor-pointer"
              >
                <AlignLeft className="w-4 h-4" />
              </button>

              <button
                type="button"
                onMouseDown={(e) => e.preventDefault()}
                onClick={() => runExecCommand('removeFormat')}
                title={t.lawsFormatClear}
                aria-label={t.lawsFormatClear}
                className="inline-flex items-center justify-center w-9 h-9 rounded-lg border border-[var(--border-gold)] bg-[var(--bg-surface)] text-[var(--text-muted)] hover:text-[var(--text-primary)] hover:border-[var(--border-gold-strong)] transition-colors cursor-pointer"
              >
                <RemoveFormatting className="w-4 h-4" />
              </button>
            </div>

            {/* Single Unified Open Free-Text Document Canvas */}
            <div className="relative bg-[var(--bg-input)]">
              {plainDraftText.length === 0 && (
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 top-0 p-4 sm:p-6 text-sm sm:text-base text-[var(--text-faint)] leading-relaxed"
                >
                  {t.lawsEditorPlaceholder}
                </div>
              )}

              <div
                ref={editorRef}
                contentEditable={!isSaving && !isDeleting}
                suppressContentEditableWarning
                role="textbox"
                aria-multiline="true"
                aria-label={t.lawsPanelTitle}
                spellCheck={false}
                dir="auto"
                onInput={handleEditorInput}
                onKeyUp={captureSelection}
                onMouseUp={captureSelection}
                onTouchEnd={captureSelection}
                onBlur={captureSelection}
                className="min-h-[340px] sm:min-h-[430px] max-h-[62dvh] overflow-y-auto overscroll-contain p-4 sm:p-6 whitespace-pre-wrap break-words leading-relaxed text-[var(--text-secondary)] text-sm sm:text-[15.5px] focus:outline-none"
              />
            </div>
          </div>
        )}

        {/* Bottom Action Footer */}
        <div className="px-4 sm:px-6 py-4 border-t border-[var(--border-gold-subtle)] bg-[var(--bg-surface-elevated)] flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <div className="text-xs text-[var(--text-muted)] flex flex-wrap items-center gap-x-3 gap-y-1">
            {hasUnsavedChanges && (
              <span className="font-semibold text-[var(--gold-text)]">{t.lawsUnsavedNotice}</span>
            )}
            <span className="font-mono tabular-nums text-[var(--text-subtle)]">
              {plainDraftText.length.toLocaleString('en-US')} {isEn ? 'chars' : 'حرف'}
            </span>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <button
              type="button"
              disabled={isLoading || isSaving || isDeleting || (!hasPublishedLaws && isDraftEmpty)}
              onClick={() => setIsDeleteModalOpen(true)}
              className="ui-btn ui-btn-danger"
            >
              <Trash2 className="w-4 h-4 shrink-0" />
              <span>{t.lawsDeleteBtn}</span>
            </button>

            <button
              type="button"
              disabled={isLoading || isSaving || isDeleting}
              onClick={handleSaveChanges}
              className="ui-btn ui-btn-gold"
            >
              <Save className="w-4 h-4 shrink-0" />
              <span>{isSaving ? t.lawsSavingBtn : t.lawsSaveBtn}</span>
            </button>
          </div>
        </div>
      </div>

      {/* Delete Laws Confirmation Modal */}
      <ModalShell
        isOpen={isDeleteModalOpen}
        onClose={() => !isDeleting && setIsDeleteModalOpen(false)}
        title={t.lawsDeleteConfirmTitle}
        icon={<Trash2 className="w-4 h-4" />}
        maxWidthClass="max-w-sm"
        dangerBorder
        disableClose={isDeleting}
      >
        <div className="space-y-4">
          <p className="text-sm text-[var(--text-muted)] leading-relaxed">
            {t.lawsDeleteConfirmDesc}
          </p>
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
              onClick={() => setIsDeleteModalOpen(false)}
              className="ui-btn ui-btn-secondary"
            >
              {t.cancel}
            </button>
          </div>
        </div>
      </ModalShell>
    </div>
  );
}
