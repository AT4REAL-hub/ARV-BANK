// Lightweight client-side 5-minute inactivity session tracker
// Uses zero Firestore reads, zero Firestore writes, and no second-by-second polling.

export const SESSION_INACTIVITY_TIMEOUT_MS = 5 * 60 * 1000; // 5 minutes
const ACTIVITY_STORAGE_KEY = 'arivania_session_last_activity_v1';
const SUBADMIN_SESSION_STORAGE_KEY = 'arivania_subadmin_session_v1';
const ACTIVITY_THROTTLE_MS = 10_000;

let inMemoryLastActivity = 0;

export function markSessionActivity(force = false): number {
  const now = Date.now();
  if (!force && inMemoryLastActivity > 0 && now - inMemoryLastActivity < ACTIVITY_THROTTLE_MS) {
    return inMemoryLastActivity;
  }
  inMemoryLastActivity = now;
  try {
    localStorage.setItem(ACTIVITY_STORAGE_KEY, String(now));
  } catch {
    // ignore storage quota/privacy mode errors
  }
  return now;
}

export function getLastSessionActivity(): number {
  if (inMemoryLastActivity > 0) return inMemoryLastActivity;
  try {
    const raw = localStorage.getItem(ACTIVITY_STORAGE_KEY);
    if (raw) {
      const parsed = Number(raw);
      if (Number.isFinite(parsed) && parsed > 0) {
        inMemoryLastActivity = parsed;
        return parsed;
      }
    }
  } catch {
    // ignore storage errors
  }
  return 0;
}

export function isSessionExpired(now = Date.now()): boolean {
  const last = getLastSessionActivity();
  if (!last) return false;
  return now - last >= SESSION_INACTIVITY_TIMEOUT_MS;
}

export function resetSessionTracking(): void {
  inMemoryLastActivity = 0;
  try {
    localStorage.removeItem(ACTIVITY_STORAGE_KEY);
    sessionStorage.removeItem(SUBADMIN_SESSION_STORAGE_KEY);
  } catch {
    // ignore storage errors
  }
}

export function persistSubAdminSessionLocally(sessionJson: string | null): void {
  try {
    if (!sessionJson) {
      sessionStorage.removeItem(SUBADMIN_SESSION_STORAGE_KEY);
    } else {
      sessionStorage.setItem(SUBADMIN_SESSION_STORAGE_KEY, sessionJson);
    }
  } catch {
    // ignore storage errors
  }
}

export function readPersistedSubAdminSession<T>(): T | null {
  try {
    if (isSessionExpired()) {
      resetSessionTracking();
      return null;
    }
    const raw = sessionStorage.getItem(SUBADMIN_SESSION_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as T;
  } catch {
    return null;
  }
}

export function startInactivityMonitor(onExpire: () => void): () => void {
  if (getLastSessionActivity() === 0) {
    markSessionActivity(true);
  }

  let timeoutId: number | null = null;
  let stopped = false;

  const scheduleNextCheck = () => {
    if (stopped) return;
    if (timeoutId !== null) {
      window.clearTimeout(timeoutId);
      timeoutId = null;
    }
    const last = getLastSessionActivity() || Date.now();
    const elapsed = Date.now() - last;
    const remaining = SESSION_INACTIVITY_TIMEOUT_MS - elapsed;
    if (remaining <= 0) {
      stopped = true;
      onExpire();
      return;
    }
    timeoutId = window.setTimeout(() => {
      if (stopped) return;
      if (isSessionExpired()) {
        stopped = true;
        onExpire();
      } else {
        scheduleNextCheck();
      }
    }, remaining + 150);
  };

  const handleUserActivity = () => {
    if (stopped) return;
    const prev = getLastSessionActivity();
    const now = Date.now();
    if (prev > 0 && now - prev >= SESSION_INACTIVITY_TIMEOUT_MS) {
      stopped = true;
      onExpire();
      return;
    }
    if (now - prev >= ACTIVITY_THROTTLE_MS) {
      markSessionActivity(true);
      scheduleNextCheck();
    }
  };

  const handleVisibilityOrFocus = () => {
    if (stopped) return;
    if (document.visibilityState === 'visible' && isSessionExpired()) {
      stopped = true;
      onExpire();
    } else {
      scheduleNextCheck();
    }
  };

  const events: Array<keyof WindowEventMap> = [
    'pointerdown',
    'keydown',
    'touchstart',
    'scroll',
    'mousemove',
  ];

  events.forEach((ev) => window.addEventListener(ev, handleUserActivity, { passive: true }));
  document.addEventListener('visibilitychange', handleVisibilityOrFocus);
  window.addEventListener('focus', handleVisibilityOrFocus);

  scheduleNextCheck();

  return () => {
    stopped = true;
    if (timeoutId !== null) {
      window.clearTimeout(timeoutId);
    }
    events.forEach((ev) => window.removeEventListener(ev, handleUserActivity));
    document.removeEventListener('visibilitychange', handleVisibilityOrFocus);
    window.removeEventListener('focus', handleVisibilityOrFocus);
  };
}
