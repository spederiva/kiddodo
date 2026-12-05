// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EN_DEFAULTS } from '../../i18n/defaults/en';
import { Household, UserProfile } from '../../types/models';

const updateHouseholdSettingsSpy = vi.fn();

const managerProfile: UserProfile = {
  uid: 'p1',
  email: 'parent@test.local',
  displayName: 'Alex',
  avatarId: 'owl',
  preferredLang: 'en',
  isSystemAdmin: false,
  householdId: 'h1',
  role: 'home_manager',
  createdAt: 1,
  updatedAt: 1,
  deletedAt: null,
};

let mockHousehold: Household;

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({ profile: managerProfile }),
}));

vi.mock('../../contexts/HouseholdContext', () => ({
  useHousehold: () => ({
    household: mockHousehold,
    members: [managerProfile],
    kids: [],
    categories: [],
    tasks: [],
    todayDateStr: '2026-12-05',
  }),
}));

vi.mock('../../i18n/I18nContext', () => ({
  useI18n: () => ({
    lang: 'en',
    availableLanguages: [{ langCode: 'en', name: 'English' }],
    t: (key: string, params?: Record<string, string | number>) => {
      let str = EN_DEFAULTS[key] ?? key;
      if (params) {
        for (const [k, v] of Object.entries(params)) {
          str = str.replace(new RegExp(`\\{${k}\\}`, 'g'), String(v));
        }
      }
      return str;
    },
  }),
}));

vi.mock('../../services/householdService', () => ({
  purgeMember: vi.fn(),
  restoreMember: vi.fn(),
  softDeleteMember: vi.fn(),
  subscribeAuditLogs: () => () => {},
  updateHouseholdSettings: (...args: unknown[]) => updateHouseholdSettingsSpy(...args),
  updateMemberProfile: vi.fn(),
}));

vi.mock('../../services/inviteService', () => ({
  buildInviteUrl: (token: string) => token,
  buildWhatsAppShareUrl: (token: string) => token,
  createInvite: vi.fn(),
  revokeInvite: vi.fn(),
  subscribeHouseholdInvites: () => () => {},
}));

vi.mock('../../services/taskService', () => ({
  createCategory: vi.fn(),
  createTask: vi.fn(),
  purgeCategory: vi.fn(),
  purgeTask: vi.fn(),
  restoreCategory: vi.fn(),
  restoreTask: vi.fn(),
  softDeleteCategory: vi.fn(),
  softDeleteTask: vi.fn(),
  updateCategory: vi.fn(),
  updateTask: vi.fn(),
}));

import { ManageHouseholdPage } from '../ManageHouseholdPage';

describe('ManageHouseholdPage maxConsecutiveTaskDays input', () => {
  beforeEach(() => {
    mockHousehold = {
      id: 'h1',
      name: 'Family',
      defaultLang: 'en',
      workweekDays: [0, 1, 2, 3, 4],
      timezone: 'UTC',
      maxConsecutiveTaskDays: 3,
      createdByUid: 'p1',
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
    };
    updateHouseholdSettingsSpy.mockReset();
    updateHouseholdSettingsSpy.mockResolvedValue(undefined);
  });

  afterEach(() => {
    cleanup();
  });

  it('allows clearing the input without snapping to 0 and saves typed custom values cleanly', async () => {
    render(<ManageHouseholdPage />);

    fireEvent.click(screen.getByRole('button', { name: /settings & trash/i }));

    const input = screen.getByLabelText(/max consecutive days for shared tasks/i) as HTMLInputElement;
    expect(input.value).toBe('3');

    // Clearing the field should keep it empty rather than snapping to '0'
    fireEvent.change(input, { target: { value: '' } });
    expect(input.value).toBe('');

    // Typing '7' should yield '7' (not '70' clamped to '30')
    fireEvent.change(input, { target: { value: '7' } });
    expect(input.value).toBe('7');

    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));
    await waitFor(() => {
      expect(updateHouseholdSettingsSpy).toHaveBeenCalledWith(
        'h1',
        expect.objectContaining({ maxConsecutiveTaskDays: 7 }),
        expect.anything()
      );
    });
  });

  it('reverts an empty input on blur to the saved household value instead of silently disabling cooldown', () => {
    render(<ManageHouseholdPage />);

    fireEvent.click(screen.getByRole('button', { name: /settings & trash/i }));

    const input = screen.getByLabelText(/max consecutive days for shared tasks/i) as HTMLInputElement;
    fireEvent.change(input, { target: { value: '' } });
    expect(input.value).toBe('');

    fireEvent.blur(input);
    expect(input.value).toBe('3');
  });
});
