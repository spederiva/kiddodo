import { afterEach, describe, expect, it, vi } from 'vitest';
import {
  getDeferredInstallPrompt,
  isAndroidDevice,
  isIosDevice,
  isRunningAsPwa,
  triggerPwaInstall,
} from '../pwa';

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('isRunningAsPwa', () => {
  it('returns false when window is undefined', () => {
    vi.stubGlobal('window', undefined);
    expect(isRunningAsPwa()).toBe(false);
  });

  it('returns false in a standard browser tab', () => {
    vi.stubGlobal('window', {
      navigator: {},
      matchMedia: () => ({ matches: false }),
    });
    vi.stubGlobal('document', { referrer: 'https://example.com' });
    expect(isRunningAsPwa()).toBe(false);
  });

  it('returns true when navigator.standalone is true (iOS PWA)', () => {
    vi.stubGlobal('window', {
      navigator: { standalone: true },
      matchMedia: () => ({ matches: false }),
    });
    expect(isRunningAsPwa()).toBe(true);
  });

  it('returns true when display-mode: standalone matches', () => {
    vi.stubGlobal('window', {
      navigator: {},
      matchMedia: (query: string) => ({ matches: query === '(display-mode: standalone)' }),
    });
    expect(isRunningAsPwa()).toBe(true);
  });

  it('returns true when document.referrer starts with android-app://', () => {
    vi.stubGlobal('window', {
      navigator: {},
      matchMedia: () => ({ matches: false }),
    });
    vi.stubGlobal('document', { referrer: 'android-app://com.kiddodo.app' });
    expect(isRunningAsPwa()).toBe(true);
  });
});

describe('isIosDevice', () => {
  it('returns true for iPhone user agent', () => {
    vi.stubGlobal('window', {
      navigator: { userAgent: 'Mozilla/5.0 (iPhone; CPU iPhone OS 17_0 like Mac OS X)' },
    });
    expect(isIosDevice()).toBe(true);
  });

  it('returns true for iPadOS desktop-mode user agent', () => {
    vi.stubGlobal('window', {
      navigator: {
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7)',
        platform: 'MacIntel',
        maxTouchPoints: 5,
      },
    });
    expect(isIosDevice()).toBe(true);
  });

  it('returns false for desktop Chrome', () => {
    vi.stubGlobal('window', {
      navigator: {
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/120.0.0.0',
        platform: 'MacIntel',
        maxTouchPoints: 0,
      },
    });
    expect(isIosDevice()).toBe(false);
  });
});

describe('isAndroidDevice', () => {
  it('returns true for Android Chrome user agent', () => {
    vi.stubGlobal('window', {
      navigator: {
        userAgent: 'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 Chrome/125.0.0.0 Mobile Safari/537.36',
      },
    });
    expect(isAndroidDevice()).toBe(true);
  });

  it('returns false for desktop user agent', () => {
    vi.stubGlobal('window', {
      navigator: {
        userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) Chrome/125.0.0.0',
      },
    });
    expect(isAndroidDevice()).toBe(false);
  });
});

describe('early beforeinstallprompt hydration', () => {
  it('hydrates and triggers prompt captured on window.__kiddodoDeferredInstallPrompt', async () => {
    const promptFn = vi.fn(async () => {});
    const fakeEvent = {
      prompt: promptFn,
      userChoice: Promise.resolve({ outcome: 'accepted' as const, platform: 'web' }),
    };
    const fakeWindow: Record<string, unknown> = {
      __kiddodoDeferredInstallPrompt: fakeEvent,
      navigator: {},
    };
    vi.stubGlobal('window', fakeWindow);

    expect(getDeferredInstallPrompt()).toBe(fakeEvent);
    const outcome = await triggerPwaInstall();
    expect(promptFn).toHaveBeenCalledTimes(1);
    expect(outcome).toBe('accepted');
    expect(getDeferredInstallPrompt()).toBeNull();
    expect(fakeWindow.__kiddodoDeferredInstallPrompt).toBeNull();
  });
});
