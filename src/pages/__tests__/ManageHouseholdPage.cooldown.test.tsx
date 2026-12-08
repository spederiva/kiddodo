// @vitest-environment jsdom
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EN_DEFAULTS } from '../../i18n/defaults/en';
import { Category, Household, TaskTemplate, UserProfile } from '../../types/models';

const updateHouseholdSettingsSpy = vi.fn();
const createTaskSpy = vi.fn();
const updateTaskSpy = vi.fn();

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

const kidProfile: UserProfile = {
  uid: 'k1',
  email: 'daniel@test.local',
  displayName: 'Daniel',
  avatarId: 'dino',
  preferredLang: 'en',
  isSystemAdmin: false,
  householdId: 'h1',
  role: 'kid',
  createdAt: 1,
  updatedAt: 1,
  deletedAt: null,
};

const categories: Category[] = [
  {
    id: 'c_gen',
    name: 'Household Chores',
    color: 'teal',
    icon: 'home',
    assignedKidId: null,
    sortOrder: 0,
    createdAt: 1,
    updatedAt: 1,
    deletedAt: null,
  },
  {
    id: 'c_k1',
    name: "Daniel's Routine",
    color: 'blue',
    icon: 'book-open',
    assignedKidId: 'k1',
    sortOrder: 1,
    createdAt: 1,
    updatedAt: 1,
    deletedAt: null,
  },
];

const tasks: TaskTemplate[] = [
  {
    id: 't_gen_legacy',
    title: 'Wipe the table',
    description: '',
    categoryId: 'c_gen',
    recurrence: { type: 'daily' },
    activeFrom: '2026-12-01',
    sortOrder: 0,
    createdByUid: 'p1',
    createdAt: 1,
    updatedAt: 1,
    deletedAt: null,
  },
  {
    id: 't_personal',
    title: 'Make my bed',
    description: '',
    categoryId: 'c_k1',
    recurrence: { type: 'daily' },
    activeFrom: '2026-12-01',
    sortOrder: 1,
    createdByUid: 'p1',
    createdAt: 1,
    updatedAt: 1,
    deletedAt: null,
  },
];

let mockHousehold: Household;

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({ profile: managerProfile }),
}));

vi.mock('../../contexts/HouseholdContext', () => ({
  useHousehold: () => ({
    household: mockHousehold,
    members: [managerProfile, kidProfile],
    kids: [kidProfile],
    categories,
    tasks,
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
  createTask: (...args: unknown[]) => createTaskSpy(...args),
  purgeCategory: vi.fn(),
  purgeTask: vi.fn(),
  restoreCategory: vi.fn(),
  restoreTask: vi.fn(),
  softDeleteCategory: vi.fn(),
  softDeleteTask: vi.fn(),
  updateCategory: vi.fn(),
  updateTask: (...args: unknown[]) => updateTaskSpy(...args),
}));

import { ManageHouseholdPage } from '../ManageHouseholdPage';

describe('ManageHouseholdPage difficulty & cooldown controls', () => {
  beforeEach(() => {
    mockHousehold = {
      id: 'h1',
      name: 'Family',
      defaultLang: 'en',
      workweekDays: [0, 1, 2, 3, 4],
      timezone: 'UTC',
      createdByUid: 'p1',
      createdAt: 1,
      updatedAt: 1,
      deletedAt: null,
    };
    updateHouseholdSettingsSpy.mockReset();
    updateHouseholdSettingsSpy.mockResolvedValue(undefined);
    createTaskSpy.mockReset();
    createTaskSpy.mockResolvedValue({});
    updateTaskSpy.mockReset();
    updateTaskSpy.mockResolvedValue(undefined);
  });

  afterEach(() => {
    cleanup();
  });

  it('renders Easy/Medium/Hard cooldown controls with defaults (2, 3, 0), quick-select chips, custom typing, blur revert, and saves difficultyCooldownLimits', async () => {
    render(<ManageHouseholdPage />);

    fireEvent.click(screen.getByRole('button', { name: /settings & trash/i }));

    const easyInput = screen.getByLabelText(/^easy$/i) as HTMLInputElement;
    const medInput = screen.getByLabelText(/^medium$/i) as HTMLInputElement;
    const hardInput = screen.getByLabelText(/^hard$/i) as HTMLInputElement;

    expect(easyInput.value).toBe('2');
    expect(medInput.value).toBe('3');
    expect(hardInput.value).toBe('0');

    // Empty input reverts on blur to saved household value (not 0)
    fireEvent.change(easyInput, { target: { value: '' } });
    expect(easyInput.value).toBe('');
    fireEvent.blur(easyInput);
    expect(easyInput.value).toBe('2');

    // Custom value on Easy + preset chip on Medium
    fireEvent.change(easyInput, { target: { value: '7' } });
    expect(easyInput.value).toBe('7');

    const medRow = medInput.closest('[data-difficulty-row="medium"]') as HTMLElement;
    fireEvent.click(within(medRow).getByRole('button', { name: '5' }));
    expect(medInput.value).toBe('5');

    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));
    await waitFor(() => {
      expect(updateHouseholdSettingsSpy).toHaveBeenCalledWith(
        'h1',
        expect.objectContaining({
          difficultyCooldownLimits: { easy: 7, medium: 5, hard: 0 },
        }),
        expect.anything()
      );
    });
  });

  it('shows difficulty indicators only on General tasks in the list and requires explicit Easy/Medium/Hard choice on new General tasks', async () => {
    render(<ManageHouseholdPage />);

    const genCard = screen.getByText('Wipe the table').closest('.kd-card') as HTMLElement;
    expect(within(genCard).getByRole('img', { name: 'Effort: Medium' })).toBeTruthy();

    const personalCard = screen.getByText('Make my bed').closest('.kd-card') as HTMLElement;
    expect(within(personalCard).queryByRole('img', { name: /effort:/i })).toBeNull();

    // Create new General task: difficulty starts unselected and blocks save until chosen
    fireEvent.click(screen.getByRole('button', { name: /new task/i }));

    const titleInput = screen.getByLabelText(/task title/i);
    fireEvent.change(titleInput, { target: { value: 'Empty dishwasher' } });

    const group = screen.getByRole('radiogroup', { name: /difficulty/i });
    const radios = within(group).getAllByRole('radio');
    expect(radios).toHaveLength(3);
    expect(radios.every((r) => r.getAttribute('aria-checked') === 'false')).toBe(true);

    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));
    expect(createTaskSpy).not.toHaveBeenCalled();
    expect(
      screen.getByText(/choose easy, medium, or hard for shared family tasks/i)
    ).toBeTruthy();

    fireEvent.click(within(group).getByRole('radio', { name: /hard/i }));
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));

    await waitFor(() => {
      expect(createTaskSpy).toHaveBeenCalledWith(
        'h1',
        expect.objectContaining({
          title: 'Empty dishwasher',
          categoryId: 'c_gen',
          difficulty: 'hard',
        }),
        expect.anything()
      );
    });
  });

  it('hides difficulty and saves null when switching to Personal, requires choice when switching Personal -> General, and pre-selects Medium when editing legacy General task (Review Focus #3)', async () => {
    render(<ManageHouseholdPage />);

    // Edit legacy untagged General task -> pre-selects Medium
    const genCard = screen.getByText('Wipe the table').closest('.kd-card') as HTMLElement;
    fireEvent.click(within(genCard).getByRole('button', { name: /edit/i }));

    const group = screen.getByRole('radiogroup', { name: /difficulty/i });
    expect(within(group).getByRole('radio', { name: /medium/i }).getAttribute('aria-checked')).toBe(
      'true'
    );

    // Switch category from General -> Personal: difficulty picker disappears and save sends difficulty: null
    const categorySelect = screen.getByLabelText(/^category$/i) as HTMLSelectElement;
    fireEvent.change(categorySelect, { target: { value: 'c_k1' } });
    expect(screen.queryByRole('radiogroup', { name: /difficulty/i })).toBeNull();

    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));
    await waitFor(() => {
      expect(updateTaskSpy).toHaveBeenCalledWith(
        'h1',
        't_gen_legacy',
        expect.objectContaining({ categoryId: 'c_k1', difficulty: null }),
        expect.anything()
      );
    });

    // Edit Personal task -> switch to General -> picker appears unselected and blocks save until chosen
    const personalCard = screen.getByText('Make my bed').closest('.kd-card') as HTMLElement;
    fireEvent.click(within(personalCard).getByRole('button', { name: /edit/i }));
    expect(screen.queryByRole('radiogroup', { name: /difficulty/i })).toBeNull();

    const catSelect2 = screen.getByLabelText(/^category$/i) as HTMLSelectElement;
    fireEvent.change(catSelect2, { target: { value: 'c_gen' } });

    const group2 = screen.getByRole('radiogroup', { name: /difficulty/i });
    expect(
      within(group2)
        .getAllByRole('radio')
        .every((r) => r.getAttribute('aria-checked') === 'false')
    ).toBe(true);

    updateTaskSpy.mockClear();
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));
    expect(updateTaskSpy).not.toHaveBeenCalled();

    fireEvent.click(within(group2).getByRole('radio', { name: /easy/i }));
    fireEvent.click(screen.getByRole('button', { name: /^save$/i }));
    await waitFor(() => {
      expect(updateTaskSpy).toHaveBeenCalledWith(
        'h1',
        't_personal',
        expect.objectContaining({ categoryId: 'c_gen', difficulty: 'easy' }),
        expect.anything()
      );
    });
  });
});
