// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { EN_DEFAULTS } from '../../i18n/defaults/en';
import { HE_DEFAULTS } from '../../i18n/defaults/he';

let mockLang: 'en' | 'he' = 'en';

vi.mock('../../i18n/I18nContext', () => ({
  useI18n: () => ({
    lang: mockLang,
    t: (key: string, params?: Record<string, string | number>) => {
      const dict = mockLang === 'he' ? HE_DEFAULTS : EN_DEFAULTS;
      let str = dict[key] ?? key;
      if (params) {
        for (const [k, v] of Object.entries(params)) {
          str = str.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
        }
      }
      return str;
    },
  }),
}));

import { DifficultyIndicator } from '../DifficultyIndicator';

describe('DifficultyIndicator', () => {
  afterEach(() => {
    cleanup();
    mockLang = 'en';
  });

  it('renders 1, 2, or 3 filled dots out of 3 with localized aria-label for easy, medium, and hard', () => {
    const cases = [
      { difficulty: 'easy' as const, expectedFilled: 1, expectedLabel: 'Effort: Easy' },
      { difficulty: 'medium' as const, expectedFilled: 2, expectedLabel: 'Effort: Medium' },
      { difficulty: 'hard' as const, expectedFilled: 3, expectedLabel: 'Effort: Hard' },
    ];

    for (const c of cases) {
      cleanup();
      const { container } = render(<DifficultyIndicator difficulty={c.difficulty} />);
      const indicator = screen.getByRole('img', { name: c.expectedLabel });
      expect(indicator).toBeTruthy();

      const allDots = container.querySelectorAll('[data-filled]');
      const filledDots = container.querySelectorAll('[data-filled="true"]');
      expect(allDots).toHaveLength(3);
      expect(filledDots).toHaveLength(c.expectedFilled);
    }
  });

  it('renders visible label text only when showLabel is true and supports Hebrew RTL localization', () => {
    render(<DifficultyIndicator difficulty="easy" />);
    expect(screen.queryByText('Easy')).toBeNull();

    cleanup();
    render(<DifficultyIndicator difficulty="easy" showLabel />);
    expect(screen.getByText('Easy')).toBeTruthy();

    cleanup();
    mockLang = 'he';
    render(<DifficultyIndicator difficulty="hard" showLabel />);
    expect(screen.getByRole('img', { name: 'רמת מאמץ: מאתגרת' })).toBeTruthy();
    expect(screen.getByText('מאתגרת')).toBeTruthy();
  });

  it('keeps EN and HE default translation keys in parity', () => {
    const enKeys = Object.keys(EN_DEFAULTS).sort();
    const heKeys = Object.keys(HE_DEFAULTS).sort();
    expect(heKeys).toEqual(enKeys);
  });
});
