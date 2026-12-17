import { useRef, useState, type ChangeEvent } from 'react';
import { Upload, Trash2, ImageIcon } from 'lucide-react';
import { SafeImage } from './RoyalVisuals';
import { useAppPreferences } from '../contexts/AppPreferencesContext';

interface ImagePickerFieldProps {
  label: string;
  currentImageUrl: string | null;
  pendingDataUrl: string;
  removeRequested: boolean;
  onSelectDataUrl: (dataUrl: string) => void;
  onRequestRemove: () => void;
  fallbackType?: 'royal' | 'guild' | 'member';
}

const ALLOWED_TYPES = new Set(['image/png', 'image/jpeg', 'image/jpg', 'image/webp', 'image/gif']);
const MAX_INPUT_BYTES = 8 * 1024 * 1024;
const MAX_OUTPUT_CHARS = 18_000;

async function compressImageFile(
  file: File,
  maxDimension: number,
  lang: 'ar' | 'en',
): Promise<string> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () =>
        reject(new Error(lang === 'en' ? 'Failed to read image file.' : 'تعذر قراءة ملف الصورة.'));
      el.src = objectUrl;
    });

    const scale = Math.min(1, maxDimension / Math.max(img.width || 1, img.height || 1));
    const targetW = Math.max(1, Math.round(img.width * scale));
    const targetH = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error(lang === 'en' ? 'Failed to process image.' : 'تعذر معالجة الصورة في المتصفح.');
    }

    const attempts: Array<{ mime: string; quality: number; scaleFactor: number }> = [
      { mime: 'image/webp', quality: 0.68, scaleFactor: 1 },
      { mime: 'image/webp', quality: 0.52, scaleFactor: 0.88 },
      { mime: 'image/webp', quality: 0.42, scaleFactor: 0.72 },
      { mime: 'image/webp', quality: 0.34, scaleFactor: 0.6 },
      { mime: 'image/jpeg', quality: 0.56, scaleFactor: 0.78 },
      { mime: 'image/jpeg', quality: 0.42, scaleFactor: 0.6 },
      { mime: 'image/jpeg', quality: 0.34, scaleFactor: 0.48 },
    ];

    for (const attempt of attempts) {
      canvas.width = Math.max(1, Math.round(targetW * attempt.scaleFactor));
      canvas.height = Math.max(1, Math.round(targetH * attempt.scaleFactor));
      ctx.clearRect(0, 0, canvas.width, canvas.height);
      ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
      const dataUrl = canvas.toDataURL(attempt.mime, attempt.quality);
      if (dataUrl.length <= MAX_OUTPUT_CHARS) {
        return dataUrl;
      }
    }

    throw new Error(
      lang === 'en'
        ? 'Image size is still too large after compression. Please pick a smaller image.'
        : 'حجم الصورة كبير جداً بعد الضغط. يرجى اختيار صورة بأبعاد أصغر.',
    );
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export function ImagePickerField({
  label,
  currentImageUrl,
  pendingDataUrl,
  removeRequested,
  onSelectDataUrl,
  onRequestRemove,
  fallbackType = 'member',
}: ImagePickerFieldProps) {
  const { language } = useAppPreferences();
  const isEn = language === 'en';
  const inputRef = useRef<HTMLInputElement | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [isProcessing, setIsProcessing] = useState(false);

  const previewSrc = pendingDataUrl
    ? pendingDataUrl
    : removeRequested
      ? null
      : currentImageUrl;

  const handleFileChange = async (e: ChangeEvent<HTMLInputElement>) => {
    setError(null);
    const file = e.target.files?.[0];
    if (!file) return;

    if (!ALLOWED_TYPES.has(file.type.toLowerCase())) {
      setError(
        isEn
          ? 'Please select a PNG, JPG, WebP, or GIF image.'
          : 'يرجى اختيار صورة بصيغة PNG أو JPG أو WebP أو GIF.',
      );
      return;
    }
    if (file.size > MAX_INPUT_BYTES) {
      setError(isEn ? 'Image file size must not exceed 8 MB.' : 'حجم الصورة يجب ألا يتجاوز 8 ميجابايت.');
      return;
    }

    setIsProcessing(true);
    try {
      const maxDim = fallbackType === 'guild' ? 300 : 160;
      const compressed = await compressImageFile(file, maxDim, language);
      onSelectDataUrl(compressed);
    } catch (err) {
      setError((err as Error).message);
    } finally {
      setIsProcessing(false);
    }
  };

  return (
    <div className="space-y-2">
      <label className="block text-sm font-medium text-[var(--text-body)]">{label}</label>
      <div className="flex items-center gap-4 p-3 rounded-lg bg-[var(--bg-input)] border border-[var(--border-gold)]">
        <div className="w-16 h-16 rounded-lg overflow-hidden shrink-0 border border-[var(--border-gold)] bg-[var(--bg-surface-alt)]">
          {previewSrc ? (
            <SafeImage src={previewSrc} alt={label} fallbackType={fallbackType} />
          ) : (
            <div className="w-full h-full flex items-center justify-center text-[var(--text-faint)]">
              <ImageIcon className="w-6 h-6" />
            </div>
          )}
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <input
            ref={inputRef}
            type="file"
            accept="image/png,image/jpeg,image/webp,image/gif"
            onChange={handleFileChange}
            className="hidden"
          />
          <button
            type="button"
            disabled={isProcessing}
            onClick={() => inputRef.current?.click()}
            className="ui-btn ui-btn-sm ui-btn-primary"
          >
            <Upload className="w-3.5 h-3.5 shrink-0" />
            <span>
              {isProcessing
                ? isEn
                  ? 'Processing...'
                  : 'جاري معالجة الصورة...'
                : previewSrc
                  ? isEn
                    ? 'Change Image'
                    : 'تغيير الصورة'
                  : isEn
                    ? 'Upload Image'
                    : 'رفع صورة'}
            </span>
          </button>

          {previewSrc && (
            <button
              type="button"
              disabled={isProcessing}
              onClick={() => {
                setError(null);
                if (inputRef.current) inputRef.current.value = '';
                onRequestRemove();
              }}
              className="ui-btn ui-btn-sm ui-btn-danger"
            >
              <Trash2 className="w-3.5 h-3.5 shrink-0" />
              <span>{isEn ? 'Remove Image' : 'حذف الصورة'}</span>
            </button>
          )}
        </div>
      </div>
      {error && <p className="text-xs text-[var(--alert-error-icon)]">{error}</p>}
    </div>
  );
}
