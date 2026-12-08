// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EN_DEFAULTS } from '../../i18n/defaults/en';
import {
  Category,
  Household,
  TaskCompletion,
  TaskDifficulty,
  TaskTemplate,
  UserProfile,
} from '../../types/models';

let mockCompletionsCallback: ((list: TaskCompletion[]) => void) | null = null;

const parentProfile: UserProfile = {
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

const household: Household = {
  id: 'h1',
  name: 'Family',
  defaultLang: 'en',
  workweekDays: [0, 1, 2, 3, 4],
  timezone: 'UTC',
  difficultyCooldownLimits: { easy: 2, medium: 3, hard: 0 },
  createdByUid: 'p1',
  createdAt: 1,
  updatedAt: 1,
  deletedAt: null,
};

const categories: Category[] = [
  {
    id: 'c_gen',
    name: 'General',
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
    name: 'Daniel',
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
    id: 't_p1',
    title: 'Make bed',
    description: '',
    categoryId: 'c_k1',
    difficulty: null,
    recurrence: { type: 'daily' },
    activeFrom: '2026-12-01',
    sortOrder: 0,
    createdByUid: 'p1',
    createdAt: 1,
    updatedAt: 1,
    deletedAt: null,
  },
  {
    id: 't_easy',
    title: 'Feed the dog',
    description: '',
    categoryId: 'c_gen',
    difficulty: 'easy',
    recurrence: { type: 'daily' },
    activeFrom: '2026-12-01',
    sortOrder: 1,
    createdByUid: 'p1',
    createdAt: 1,
    updatedAt: 1,
    deletedAt: null,
  },
  {
    id: 't_hard',
    title: 'Empty dishwasher',
    description: '',
    categoryId: 'c_gen',
    difficulty: 'hard',
    recurrence: { type: 'daily' },
    activeFrom: '2026-12-01',
    sortOrder: 2,
    createdByUid: 'p1',
    createdAt: 1,
    updatedAt: 1,
    deletedAt: null,
  },
];

const TODAY = '2026-12-05';

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({ profile: parentProfile }),
}));

vi.mock('../../contexts/HouseholdContext', () => ({
  useHousehold: () => ({
    household,
    members: [parentProfile, kidProfile],
    kids: [kidProfile],
    categories,
    tasks,
    todayDateStr: TODAY,
  }),
}));

vi.mock('../../i18n/I18nContext', () => ({
  useI18n: () => ({
    lang: 'en',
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

vi.mock('../../services/taskService', () => ({
  subscribeCompletionsForDateRange: (
    _hid: string,
    _start: string,
    _end: string,
    cb: (list: TaskCompletion[]) => void
  ) => {
    mockCompletionsCallback = cb;
    return () => {};
  },
  completeTaskTransactional: vi.fn(),
  undoTaskCompletion: vi.fn(),
}));

vi.mock('../../components/TaskCommentsSheet', () => ({
  TaskCommentsSheet: () => null,
}));

import { HistoryReportsPage } from '../HistoryReportsPage';

const makeComp = (
  date: string,
  taskId: string,
  difficulty?: TaskDifficulty | null
): TaskCompletion => ({
  id: `${date}_${taskId}`,
  taskId,
  categoryId: 'c_gen',
  assignedKidId: null,
  difficulty,
  date,
  status: 'completed',
  completedByUid: 'k1',
  markedByUid: 'k1',
  completedAt: 100,
  undoneAt: null,
  undoneByUid: null,
});

describe('HistoryReportsPage difficulty indicators and reports breakdown', () => {
  beforeEach(() => {
    mockCompletionsCallback = null;
  });

  afterEach(() => {
    cleanup();
  });

  it('shows difficulty indicators on Day-by-Day shared tasks (honoring snapshot) and omits them on personal tasks', () => {
    render(<HistoryReportsPage />);

    act(() => {
      mockCompletionsCallback?.([
        // t_hard was completed today when snapshotted as 'medium'
        makeComp(TODAY, 't_hard', 'medium'),
      ]);
    });

    const personalItem = screen.getByText('Make bed').closest('li') as HTMLElement;
    expect(within(personalItem).queryByRole('img', { name: /effort:/i })).toBeNull();

    const easyItem = screen.getByText('Feed the dog').closest('li') as HTMLElement;
    expect(within(easyItem).getByRole('img', { name: 'Effort: Easy' })).toBeTruthy();

    const hardItem = screen.getByText('Empty dishwasher').closest('li') as HTMLElement;
    expect(within(hardItem).getByRole('img', { name: 'Effort: Medium' })).toBeTruthy();
  });

  it('shows objective Easy / Medium / Hard shared-task counts in Reports tab', () => {
    render(<HistoryReportsPage />);

    act(() => {
      mockCompletionsCallback?.([
        makeComp('2026-12-03', 't_easy', 'easy'),
        makeComp('2026-12-04', 't_easy', 'easy'),
        makeComp('2026-12-04', 't_hard', 'medium'),
        makeComp('2026-12-05', 't_hard', 'hard'),
      ]);
    });

    fireEvent.click(screen.getByRole('button', { name: /reports/i }));

    expect(screen.getByText('Shared tasks by difficulty')).toBeTruthy();
    const breakdown = screen
      .getByText('Shared tasks by difficulty')
      .closest('[data-testid="difficulty-breakdown"]') as HTMLElement;
    expect(breakdown).toBeTruthy();

    expect(within(breakdown).getByTestId('difficulty-count-easy').textContent).toBe('2');
    expect(within(breakdown).getByTestId('difficulty-count-medium').textContent).toBe('1');
    expect(within(breakdown).getByTestId('difficulty-count-hard').textContent).toBe('1');
  });
});
