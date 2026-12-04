export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

interface PwaWindow extends Window {
  __kiddodoDeferredInstallPrompt?: BeforeInstallPromptEvent | null;
  __kiddodoAppInstalled?: boolean;
}

type PromptListener = (prompt: BeforeInstallPromptEvent | null) => void;
type InstalledListener = () => void;

let deferredPrompt: BeforeInstallPromptEvent | null = null;
let listenersInitialized = false;
const promptListeners = new Set<PromptListener>();
const installedListeners = new Set<InstalledListener>();

function getPwaWindow(): PwaWindow | null {
  return typeof window === 'undefined' ? null : (window as PwaWindow);
}

function syncFromWindow(): void {
  const win = getPwaWindow();
  if (win && win.__kiddodoDeferredInstallPrompt) {
    deferredPrompt = win.__kiddodoDeferredInstallPrompt;
  }
}

function notifyPromptListeners() {
  for (const listener of promptListeners) {
    listener(deferredPrompt);
  }
}

function notifyInstalledListeners() {
  for (const listener of installedListeners) {
    listener();
  }
}

/**
 * Registers global `beforeinstallprompt` and `appinstalled` listeners once and
 * hydrates any prompt captured synchronously by the inline script in index.html.
 */
export function initPwaInstallListener(): void {
  syncFromWindow();
  const win = getPwaWindow();
  if (listenersInitialized || !win || typeof win.addEventListener !== 'function') {
    return;
  }
  listenersInitialized = true;

  win.addEventListener('beforeinstallprompt', (e: Event) => {
    e.preventDefault();
    deferredPrompt = e as BeforeInstallPromptEvent;
    win.__kiddodoDeferredInstallPrompt = deferredPrompt;
    notifyPromptListeners();
  });

  win.addEventListener('kiddodo:installprompt', () => {
    syncFromWindow();
    notifyPromptListeners();
  });

  const handleInstalled = () => {
    deferredPrompt = null;
    win.__kiddodoDeferredInstallPrompt = null;
    win.__kiddodoAppInstalled = true;
    notifyPromptListeners();
    notifyInstalledListeners();
  };

  win.addEventListener('appinstalled', handleInstalled);
  win.addEventListener('kiddodo:appinstalled', handleInstalled);
}

// Eagerly hydrate and attach listeners as soon as this module is imported.
initPwaInstallListener();

export function getDeferredInstallPrompt(): BeforeInstallPromptEvent | null {
  syncFromWindow();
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
  syncFromWindow();
  if (!deferredPrompt) return 'unavailable';
  const promptEvent = deferredPrompt;
  await promptEvent.prompt();
  const { outcome } = await promptEvent.userChoice;
  deferredPrompt = null;
  const win = getPwaWindow();
  if (win) {
    win.__kiddodoDeferredInstallPrompt = null;
  }
  notifyPromptListeners();
  return outcome;
}

/**
 * Returns true when the app is currently running as an installed PWA
 * (standalone, fullscreen, minimal-ui, iOS home-screen, or Android TWA).
 */
export function isRunningAsPwa(): boolean {
  const win = getPwaWindow();
  if (!win) return false;

  if (win.__kiddodoAppInstalled === true) return true;

  const nav = win.navigator as Navigator & { standalone?: boolean };
  if (nav.standalone === true) return true;

  if (typeof win.matchMedia === 'function') {
    const pwaDisplayModes = [
      '(display-mode: standalone)',
      '(display-mode: fullscreen)',
      '(display-mode: minimal-ui)',
    ];
    if (pwaDisplayModes.some((query) => win.matchMedia(query).matches)) {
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

/**
 * Returns true on Android devices.
 */
export function isAndroidDevice(): boolean {
  if (typeof window === 'undefined') return false;
  return /android/i.test(window.navigator.userAgent || '');
}
