// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { EN_DEFAULTS } from '../../i18n/defaults/en';
import { Category, Household, TaskCompletion, TaskTemplate, UserProfile } from '../../types/models';

let mockProfile: UserProfile;
let mockHousehold: Household;
let mockCompletionsCallback: ((list: TaskCompletion[]) => void) | null = null;
const subscribeCompletionsSpy = vi.fn();
const completeTaskSpy = vi.fn();

const kid1: UserProfile = {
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

const kid2: UserProfile = {
  uid: 'k2',
  email: 'maya@test.local',
  displayName: 'Maya',
  avatarId: 'cat',
  preferredLang: 'en',
  isSystemAdmin: false,
  householdId: 'h1',
  role: 'kid',
  createdAt: 1,
  updatedAt: 1,
  deletedAt: null,
};

const manager1: UserProfile = {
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
];

const tasks: TaskTemplate[] = [
  {
    id: 't_gen',
    title: 'Feed the dog',
    description: 'Morning bowl',
    categoryId: 'c_gen',
    recurrence: { type: 'daily' },
    activeFrom: '2026-12-01',
    sortOrder: 0,
    createdByUid: 'p1',
    createdAt: 1,
    updatedAt: 1,
    deletedAt: null,
  },
];

const TODAY = '2026-12-04';

vi.mock('../../contexts/AuthContext', () => ({
  useAuth: () => ({ profile: mockProfile }),
}));

vi.mock('../../contexts/HouseholdContext', () => ({
  useHousehold: () => ({
    household: mockHousehold,
    members: [manager1, kid1, kid2],
    kids: [kid1, kid2],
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
    householdId: string,
    startDate: string,
    endDate: string,
    cb: (list: TaskCompletion[]) => void
  ) => {
    subscribeCompletionsSpy(householdId, startDate, endDate);
    mockCompletionsCallback = cb;
    return () => {};
  },
  subscribeCommentsForDate: (_hid: string, _date: string, cb: (c: unknown[]) => void) => {
    cb([]);
    return () => {};
  },
  completeTaskTransactional: (...args: unknown[]) => completeTaskSpy(...args),
  undoTaskCompletion: vi.fn(),
}));

vi.mock('../../components/TaskCommentsSheet', () => ({
  TaskCommentsSheet: () => null,
}));

import { TodayPage } from '../TodayPage';

const makeComp = (date: string, completedByUid: string): TaskCompletion => ({
  id: `${date}_t_gen`,
  taskId: 't_gen',
  categoryId: 'c_gen',
  assignedKidId: null,
  date,
  status: 'completed',
  completedByUid,
  markedByUid: completedByUid,
  completedAt: 100,
  undoneAt: null,
  undoneByUid: null,
});

describe('TodayPage consecutive-day cooldown UI', () => {
  beforeEach(() => {
    mockProfile = kid1;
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
    mockCompletionsCallback = null;
    subscribeCompletionsSpy.mockClear();
    completeTaskSpy.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it('subscribes with lookback start date [today - limit, today] and disables locked General task for kid', async () => {
    render(<TodayPage />);

    expect(subscribeCompletionsSpy).toHaveBeenCalledWith('h1', '2026-12-01', TODAY);

    act(() => {
      mockCompletionsCallback?.([
        makeComp('2026-12-01', 'k1'),
        makeComp('2026-12-02', 'k1'),
        makeComp('2026-12-03', 'k1'),
      ]);
    });

    const markBtn = await screen.findByRole('button', { name: /mark as done/i });
    expect((markBtn as HTMLButtonElement).disabled).toBe(true);
    expect(screen.getAllByText(/3 days in a row/i).length).toBeGreaterThan(0);

    fireEvent.click(markBtn);
    expect(completeTaskSpy).not.toHaveBeenCalled();
  });

  it('shows override notice for Home Manager previewing locked kid and credits manager on override', async () => {
    mockProfile = manager1;
    completeTaskSpy.mockResolvedValue('completed');

    render(<TodayPage />);
    act(() => {
      mockCompletionsCallback?.([
        makeComp('2026-12-01', 'k1'),
        makeComp('2026-12-02', 'k1'),
        makeComp('2026-12-03', 'k1'),
      ]);
    });

    expect(await screen.findByText(/disabled for daniel/i)).toBeTruthy();

    const markBtn = screen.getByRole('button', { name: /mark as done/i });
    expect((markBtn as HTMLButtonElement).disabled).toBe(false);

    fireEvent.click(markBtn);
    await waitFor(() => {
      expect(completeTaskSpy).toHaveBeenCalledWith(
        expect.objectContaining({
          completedForUid: 'p1',
          actorRole: 'home_manager',
        })
      );
    });
  });

  it('matches today only (not lookback days) for already_completed toast and shows cooldown_locked toast', async () => {
    let resolveTx!: (val: 'already_completed' | 'cooldown_locked') => void;
    completeTaskSpy.mockImplementation(
      () =>
        new Promise((res) => {
          resolveTx = res;
        })
    );

    render(<TodayPage />);
    // Yesterday completed by Daniel (k1)
    act(() => {
      mockCompletionsCallback?.([makeComp('2026-12-03', 'k1')]);
    });

    const markBtn = await screen.findByRole('button', { name: /mark as done/i });
    fireEvent.click(markBtn);

    // Concurrent snapshot arrives with Maya (k2) completing today
    act(() => {
      mockCompletionsCallback?.([makeComp('2026-12-03', 'k1'), makeComp(TODAY, 'k2')]);
      resolveTx('already_completed');
    });

    expect(await screen.findByText(/already completed by maya/i)).toBeTruthy();

    // Now test cooldown_locked toast on a fresh render
    cleanup();
    completeTaskSpy.mockResolvedValue('cooldown_locked');
    render(<TodayPage />);
    act(() => {
      mockCompletionsCallback?.([makeComp('2026-12-03', 'k1')]);
    });

    const btn2 = await screen.findByRole('button', { name: /mark as done/i });
    fireEvent.click(btn2);

    expect(await screen.findByText(/available again tomorrow|resting today|in a row/i)).toBeTruthy();
  });
});
