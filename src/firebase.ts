import { initializeApp, getApps, getApp } from 'firebase/app';
import { getAuth, GoogleAuthProvider } from 'firebase/auth';
import firebaseConfig from '../firebase-applet-config.json';

const app = getApps().length ? getApp() : initializeApp(firebaseConfig);
export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export async function authFetch(input: string, init: RequestInit = {}): Promise<Response> {
  await auth.authStateReady();
  const user = auth.currentUser;
  if (!user) {
    throw new Error('يجب تسجيل الدخول بحساب مسؤول البنك أولاً.');
  }
  const token = await user.getIdToken();
  const headers = new Headers(init.headers);
  headers.set('Authorization', `Bearer ${token}`);
  if (typeof init.body === 'string' && !headers.has('Content-Type')) {
    headers.set('Content-Type', 'application/json');
  }
  return fetch(input, { ...init, headers, cache: 'no-store' });
}

export function formatFirestoreUiError(error: unknown, lang: 'ar' | 'en' = 'ar'): string {
  if (!(error instanceof Error)) {
    return lang === 'en'
      ? 'The application is currently unavailable. Please try again later.'
      : 'التطبيق غير متاح حاليًا، يرجى المحاولة لاحقًا.';
  }

  const rawMessage = error.message?.trim() || '';
  const lower = rawMessage.toLowerCase();

  if (lower.includes('popup-closed-by-user')) {
    return lang === 'en'
      ? 'Sign-in window was closed before completing login.'
      : 'تم إغلاق نافذة تسجيل الدخول قبل إكمال العملية.';
  }

  if (lower.includes('popup-blocked')) {
    return lang === 'en'
      ? 'Please allow pop-ups in your browser to sign in with Google.'
      : 'يرجى السماح بالنوافذ المنبثقة في المتصفح لتسجيل الدخول عبر جوجل.';
  }

  if (lower.includes('frozen') || rawMessage.includes('غير قابل للتعديل')) {
    return lang === 'en'
      ? 'The bank is currently not editable.'
      : 'البنك ليس قابلاً للتعديل حاليًا.';
  }

  if (lower.includes('failed to fetch') || lower.includes('networkerror') || lower.includes('network')) {
    return lang === 'en'
      ? 'We are experiencing a temporary connection issue. Please try again shortly.'
      : 'نواجه مشكلة مؤقتة في الاتصال، يرجى المحاولة بعد قليل.';
  }

  if (rawMessage.startsWith('{') || lower.includes('firebaseerror')) {
    return lang === 'en'
      ? 'We are experiencing a temporary issue. Please try again shortly.'
      : 'نواجه مشكلة مؤقتة، يرجى المحاولة بعد قليل.';
  }

  return (
    rawMessage ||
    (lang === 'en'
      ? 'An unexpected issue occurred. Please try again later.'
      : 'حدثت مشكلة غير متوقعة، يرجى المحاولة لاحقًا.')
  );
}
