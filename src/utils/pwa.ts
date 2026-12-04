export interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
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
