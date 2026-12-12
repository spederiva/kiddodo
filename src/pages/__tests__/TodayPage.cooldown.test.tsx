// @vitest-environment jsdom
import { act, cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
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

let mockProfile: UserProfile;
let mockHousehold: Household;
let mockTasks: TaskTemplate[];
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

const makeTask = (
  id: string,
  title: string,
  categoryId: string,
  sortOrder: number,
  difficulty?: TaskDifficulty | null
): TaskTemplate => ({
  id,
  title,
  description: '',
  categoryId,
  difficulty,
  recurrence: { type: 'daily' },
  activeFrom: '2026-12-01',
  sortOrder,
  createdByUid: 'p1',
  createdAt: 1,
  updatedAt: 1,
  deletedAt: null,
});

const allTasks: TaskTemplate[] = [
  makeTask('t_personal', 'Make my bed', 'c_k1', 0, null),
  makeTask('t_easy1', 'Feed the dog', 'c_gen', 1, 'easy'),
  makeTask('t_easy2', 'Water the plants', 'c_gen', 2, 'easy'),
  makeTask('t_med', 'Vacuum the hall', 'c_gen', 3, 'medium'),
  makeTask('t_hard', 'Empty the dishwasher', 'c_gen', 4, 'hard'),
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
    tasks: mockTasks,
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

const makeComp = (
  date: string,
  taskId: string,
  completedByUid: string,
  difficulty?: TaskDifficulty | null
): TaskCompletion => ({
  id: `${date}_${taskId}`,
  taskId,
  categoryId: 'c_gen',
  assignedKidId: null,
  difficulty,
  date,
  status: 'completed',
  completedByUid,
  markedByUid: completedByUid,
  completedAt: 100,
  undoneAt: null,
  undoneByUid: null,
});

describe('TodayPage difficulty-level cooldown UI', () => {
  beforeEach(() => {
    mockProfile = kid1;
    mockTasks = allTasks;
    mockHousehold = {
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
    mockCompletionsCallback = null;
    subscribeCompletionsSpy.mockClear();
    completeTaskSpy.mockReset();
  });

  afterEach(() => {
    cleanup();
  });

  it('subscribes with max lookback date, shows effort indicators on shared tasks only, and nudges toward Medium or Hard when Easy rests', async () => {
    render(<TodayPage />);

    // Max of { easy: 2, medium: 3, hard: 0 } is 3 -> 2026-12-04 - 3 = 2026-12-01
    expect(subscribeCompletionsSpy).toHaveBeenCalledWith('h1', '2026-12-01', TODAY);

    act(() => {
      mockCompletionsCallback?.([
        makeComp('2026-12-02', 't_easy1', 'k1', 'easy'),
        makeComp('2026-12-03', 't_easy2', 'k1', 'easy'),
      ]);
    });

    // Personal task card has no difficulty indicator
    const personalCard = screen.getByText('Make my bed').closest('.kd-card') as HTMLElement;
    expect(within(personalCard).queryByRole('img', { name: /effort:/i })).toBeNull();

    // Shared task cards render neutral effort indicators
    const easyCard = screen.getByText('Feed the dog').closest('.kd-card') as HTMLElement;
    expect(within(easyCard).getByRole('img', { name: 'Effort: Easy' })).toBeTruthy();

    const medCard = screen.getByText('Vacuum the hall').closest('.kd-card') as HTMLElement;
    expect(within(medCard).getByRole('img', { name: 'Effort: Medium' })).toBeTruthy();

    const hardCard = screen.getByText('Empty the dishwasher').closest('.kd-card') as HTMLElement;
    expect(within(hardCard).getByRole('img', { name: 'Effort: Hard' })).toBeTruthy();

    // Easy tasks show higher-tier nudge and disable Mark as done while keeping comments active
    expect(
      within(easyCard).getByText(
        "You've done Easy family tasks 2 days in a row — try a Medium or Hard one today!"
      )
    ).toBeTruthy();
    const easyMarkBtn = within(easyCard).getByRole('button', { name: /mark as done/i }) as HTMLButtonElement;
    expect(easyMarkBtn.disabled).toBe(true);
    const easyCommentBtn = within(easyCard).getByRole('button', { name: /comment/i }) as HTMLButtonElement;
    expect(easyCommentBtn.disabled).toBe(false);

    // Medium and Hard stay interactive
    const medMarkBtn = within(medCard).getByRole('button', { name: /mark as done/i }) as HTMLButtonElement;
    expect(medMarkBtn.disabled).toBe(false);
    const hardMarkBtn = within(hardCard).getByRole('button', { name: /mark as done/i }) as HTMLButtonElement;
    expect(hardMarkBtn.disabled).toBe(false);

    fireEvent.click(easyMarkBtn);
    expect(completeTaskSpy).not.toHaveBeenCalled();
  });

  it('uses singular "1 day in a row" and single available higher tier name when only Medium is open (Review Focus #5)', async () => {
    mockHousehold = {
      ...mockHousehold,
      difficultyCooldownLimits: { easy: 1, medium: 3, hard: 0 },
    };
    mockTasks = [
      makeTask('t_easy1', 'Feed the dog', 'c_gen', 1, 'easy'),
      makeTask('t_med', 'Vacuum the hall', 'c_gen', 2, 'medium'),
    ];

    render(<TodayPage />);
    act(() => {
      mockCompletionsCallback?.([makeComp('2026-12-03', 't_easy1', 'k1', 'easy')]);
    });

    expect(
      await screen.findByText(
        "You've done Easy family tasks 1 day in a row — try a Medium one today!"
      )
    ).toBeTruthy();
  });

  it('shows "resting today!" when no higher-difficulty unlocked shared task is available', async () => {
    mockTasks = [makeTask('t_easy1', 'Feed the dog', 'c_gen', 1, 'easy')];

    render(<TodayPage />);
    act(() => {
      mockCompletionsCallback?.([
        makeComp('2026-12-02', 't_easy1', 'k1', 'easy'),
        makeComp('2026-12-03', 't_easy2', 'k1', 'easy'),
      ]);
    });

    expect(
      await screen.findByText("You've done Easy family tasks 2 days in a row — resting today!")
    ).toBeTruthy();
  });

  it('shows manager preview resting banner and credits manager on override', async () => {
    mockProfile = manager1;
    mockTasks = [makeTask('t_easy1', 'Feed the dog', 'c_gen', 1, 'easy')];
    completeTaskSpy.mockResolvedValue('completed');

    render(<TodayPage />);
    act(() => {
      mockCompletionsCallback?.([
        makeComp('2026-12-02', 't_easy1', 'k1', 'easy'),
        makeComp('2026-12-03', 't_easy2', 'k1', 'easy'),
      ]);
    });

    expect(
      await screen.findByText(
        'Resting for Daniel (Easy family tasks done 2 days in a row) — managers can override.'
      )
    ).toBeTruthy();

    const markBtn = screen.getByRole('button', { name: /mark as done/i }) as HTMLButtonElement;
    expect(markBtn.disabled).toBe(false);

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
    mockTasks = [makeTask('t_easy1', 'Feed the dog', 'c_gen', 1, 'easy')];
    let resolveTx!: (val: 'already_completed' | 'cooldown_locked') => void;
    completeTaskSpy.mockImplementation(
      () =>
        new Promise((res) => {
          resolveTx = res;
        })
    );

    render(<TodayPage />);
    act(() => {
      mockCompletionsCallback?.([makeComp('2026-12-03', 't_easy1', 'k1', 'easy')]);
    });

    const markBtn = await screen.findByRole('button', { name: /mark as done/i });
    fireEvent.click(markBtn);

    act(() => {
      mockCompletionsCallback?.([
        makeComp('2026-12-03', 't_easy1', 'k1', 'easy'),
        makeComp(TODAY, 't_easy1', 'k2', 'easy'),
      ]);
      resolveTx('already_completed');
    });

    expect(await screen.findByText(/already completed by maya/i)).toBeTruthy();

    cleanup();
    completeTaskSpy.mockResolvedValue('cooldown_locked');
    render(<TodayPage />);
    act(() => {
      mockCompletionsCallback?.([makeComp('2026-12-03', 't_easy1', 'k1', 'easy')]);
    });

    const btn2 = await screen.findByRole('button', { name: /mark as done/i });
    fireEvent.click(btn2);

    expect(
      await screen.findByText(/resting today/i)
    ).toBeTruthy();
  });

  it('renders simplified Today task cards: bold title, icon-only comment button, and no Family tasks badge on cards', () => {
    render(<TodayPage />);

    const sharedCard = screen.getByText('Vacuum the hall').closest('.kd-card') as HTMLElement;
    const titleEl = within(sharedCard).getByRole('heading', { name: 'Vacuum the hall' });
    expect(titleEl.className).toContain('font-bold');

    // No redundant "Family tasks" category-type pill inside the card (section heading remains outside)
    expect(within(sharedCard).queryByText('Family tasks')).toBeNull();
    expect(screen.getByRole('heading', { name: 'Family tasks' })).toBeTruthy();

    // Comment button is icon-only when count is 0 (accessible via aria-label, no visible "Comment" text)
    const commentBtn = within(sharedCard).getByRole('button', { name: 'Comment' });
    expect(commentBtn.textContent?.trim()).toBe('');
  });
});
