export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

type PromptListener = (prompt: BeforeInstallPromptEvent | null) => void;
type InstalledListener = () => void;

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let listenersInitialized = false;
const promptListeners = new Set<PromptListener>();
const installedListeners = new Set<InstalledListener>();

function notifyPromptListeners() {
  for (const listener of promptListeners) {
    listener(deferredPrompt);
  }
}

/**
 * Registers global `beforeinstallprompt` and `appinstalled` listeners once so
 * early browser install events (fired before auth resolves) are never missed.
 */
export function initPwaInstallListener(): void {
  if (listenersInitialized || typeof window === 'undefined' || typeof window.addEventListener !== 'function') {
    return;
  }
  listenersInitialized = true;

  window.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    notifyPromptListeners();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    notifyPromptListeners();
    for (const listener of installedListeners) {
      listener();
    }
  });
}

// Eagerly attach listeners as soon as this module is imported.
initPwaInstallListener();

export function getDeferredInstallPrompt(): BeforeInstallPromptEvent | null {
  return deferredPrompt;
}

export function subscribeInstallPrompt(listener: PromptListener): () => void {
  initPwaInstallListener();
  promptListeners.add(listener);
  return () => {
    promptListeners.delete(listener);
  };
}

export function subscribeAppInstalled(listener: InstalledListener): () => void {
  initPwaInstallListener();
  installedListeners.add(listener);
  return () => {
    installedListeners.delete(listener);
  };
}

export async function triggerPwaInstall(): Promise<'accepted' | 'dismissed' | 'unavailable'> {
  if (!deferredPrompt) return 'unavailable';
  const promptEvent = deferredPrompt;
  await promptEvent.prompt();
  const { outcome } = await promptEvent.userChoice;
  deferredPrompt = null;
  notifyPromptListeners();
  return outcome;
}

/**
 * Returns true when the app is currently running as an installed PWA
 * (standalone, fullscreen, minimal-ui, iOS home-screen, or Android TWA).
 */
export function isRunningAsPwa(): boolean {
  if (typeof window === 'undefined') return false;

  const nav = window.navigator as Navigator & { standalone?: boolean };
  if (nav.standalone === true) return true;

  if (typeof window.matchMedia === 'function') {
    const pwaDisplayModes = [
      '(display-mode: standalone)',
      '(display-mode: fullscreen)',
      '(display-mode: minimal-ui)',
    ];
    if (pwaDisplayModes.some((query) => window.matchMedia(query).matches)) {
      return true;
    }
  }

  if (typeof document !== 'undefined' && document.referrer.startsWith('android-app://')) {
    return true;
  }

  return false;
}

/**
 * Returns true on iOS / iPadOS devices where `beforeinstallprompt` is unsupported
 * and users install PWAs via Share -> Add to Home Screen.
 */
export function isIosDevice(): boolean {
  if (typeof window === 'undefined') return false;
  const ua = window.navigator.userAgent || '';
  if (/iphone|ipad|ipod/i.test(ua)) return true;
  return window.navigator.platform === 'MacIntel' && window.navigator.maxTouchPoints > 1;
}
