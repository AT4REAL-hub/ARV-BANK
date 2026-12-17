import { Component, type ErrorInfo, type ReactNode } from 'react';
import { AlertTriangle, RotateCcw } from 'lucide-react';
import { formatFirestoreUiError } from '../firebase';

interface ErrorBoundaryProps {
  children: ReactNode;
}

interface ErrorBoundaryState {
  hasError: boolean;
  message: string;
}

export class ErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  state: ErrorBoundaryState = {
    hasError: false,
    message: '',
  };

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    const lang = document.documentElement.lang === 'en' ? 'en' : 'ar';
    return {
      hasError: true,
      message: formatFirestoreUiError(error, lang),
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Application ErrorBoundary caught:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      const isEn = document.documentElement.lang === 'en';
      return (
        <div className="min-h-screen bg-[var(--bg-canvas)] text-[var(--text-secondary)] flex items-center justify-center p-6">
          <div className="max-w-md w-full rounded-xl bg-[var(--bg-surface)] border border-[var(--border-gold)] p-7 text-center space-y-4">
            <div className="w-12 h-12 rounded-xl bg-[var(--alert-error-bg)] border border-[var(--alert-error-border)] text-[var(--alert-error-icon)] flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <h1 className="text-xl font-bold text-[var(--text-primary)]">
              {isEn ? 'An unexpected error occurred' : 'حدث خطأ غير متوقع'}
            </h1>
            <p className="text-sm text-[var(--text-muted)] leading-relaxed">{this.state.message}</p>
            <button
              type="button"
              onClick={() => window.location.reload()}
              className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-[var(--btn-gold-bg)] text-[var(--btn-gold-text)] text-sm font-bold hover:bg-[var(--btn-gold-hover)] transition-colors cursor-pointer"
            >
              <RotateCcw className="w-4 h-4" />
              <span>{isEn ? 'Reload Page' : 'إعادة تحميل الصفحة'}</span>
            </button>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
