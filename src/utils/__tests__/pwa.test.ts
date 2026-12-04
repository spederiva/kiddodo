import { afterEach, describe, expect, it, vi } from 'vitest';
import { isIosDevice, isRunningAsPwa } from '../pwa';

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
