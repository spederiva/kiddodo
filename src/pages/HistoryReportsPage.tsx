import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  Circle,
  MessageSquare,
  RotateCcw,
} from 'lucide-react';
import { AvatarIcon } from '../assets/avatars/avatars';
import { DifficultyIndicator } from '../components/DifficultyIndicator';
import { TaskCommentsSheet } from '../components/TaskCommentsSheet';
import { Button } from '../components/ui/Button';
import { useAuth } from '../contexts/AuthContext';
import { useHousehold } from '../contexts/HouseholdContext';
import { computeFamilyDaySnapshot, computeKidStats } from '../domain/analytics';
import { formatDisplayDate, getDateRange, shiftDate } from '../domain/dateUtils';
import { TASK_DIFFICULTIES } from '../domain/difficultyCooldown';
import { useI18n } from '../i18n/I18nContext';
import {
  completeTaskTransactional,
  subscribeCompletionsForDateRange,
  undoTaskCompletion,
} from '../services/taskService';
import { Category, TaskCompletion, TaskTemplate } from '../types/models';

export function HistoryReportsPage() {
  const { profile } = useAuth();
  const { household, members, kids, categories, tasks, todayDateStr } = useHousehold();
  const { t, lang } = useI18n();

  const [tab, setTab] = useState<'daily' | 'reports'>('daily');
  const [selectedDate, setSelectedDate] = useState<string>(todayDateStr);
  const [periodDays, setPeriodDays] = useState<7 | 30>(7);
  const [completions, setCompletions] = useState<TaskCompletion[]>([]);
  const [busyId, setBusyId] = useState<string | null>(null);
  const [commentTarget, setCommentTarget] = useState<{ id: string; title: string } | null>(null);

  useEffect(() => {
    setSelectedDate(todayDateStr);
  }, [todayDateStr]);

  const startDate = useMemo(() => {
    const rangeStart = shiftDate(todayDateStr, -(periodDays - 1));
    return selectedDate < rangeStart ? selectedDate : rangeStart;
  }, [todayDateStr, periodDays, selectedDate]);

  useEffect(() => {
    if (!household) return;
    return subscribeCompletionsForDateRange(
      household.id,
      startDate,
      todayDateStr,
      setCompletions
    );
  }, [household, startDate, todayDateStr]);

  const isManager = profile?.role === 'home_manager';
  const memberByUid = useMemo(() => new Map(members.map((m) => [m.uid, m])), [members]);

  const dailySnapshot = useMemo(() => {
    if (!household) return null;
    return computeFamilyDaySnapshot({
      dateStr: selectedDate,
      kids,
      categories,
      tasks,
      completions,
      workweekDays: household.workweekDays,
      timezone: household.timezone,
    });
  }, [household, selectedDate, kids, categories, tasks, completions]);

  const dateRange = useMemo(
    () => getDateRange(todayDateStr, periodDays),
    [todayDateStr, periodDays]
  );

  const kidReports = useMemo(() => {
    if (!household) return [];
    return kids.map((kid) => ({
      kid,
      stats: computeKidStats({
        kidUid: kid.uid,
        dateRange,
        categories,
        tasks,
        completions,
        workweekDays: household.workweekDays,
        timezone: household.timezone,
      }),
    }));
  }, [household, kids, dateRange, categories, tasks, completions]);

  if (!household || !profile || !dailySnapshot) {
    return <p className="text-[#4E626E] py-8 text-center">{t('common.loading')}</p>;
  }

  const handleManagerToggle = async (
    task: TaskTemplate,
    category: Category,
    isCompleted: boolean,
    kidUid?: string
  ) => {
    if (!isManager) return;
    setBusyId(task.id);
    try {
      if (isCompleted) {
        await undoTaskCompletion({
          householdId: household.id,
          task,
          date: selectedDate,
          actor: { uid: profile.uid, displayName: profile.displayName },
        });
      } else {
        await completeTaskTransactional({
          householdId: household.id,
          task,
          category,
          date: selectedDate,
          actor: { uid: profile.uid, displayName: profile.displayName },
          completedForUid: kidUid ?? profile.uid,
        });
      }
    } finally {
      setBusyId(null);
    }
  };

  return (
    <div className="space-y-6 kd-enter">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-[#0C3B56]">{t('history.title')}</h1>

        <div className="inline-flex p-1 rounded-[12px] bg-[#EEF5F5] border border-[#DCE7E7] self-start">
          <button
            type="button"
            onClick={() => setTab('daily')}
            className={`px-4 py-2 rounded-[10px] text-sm font-medium transition-colors ${
              tab === 'daily' ? 'bg-white text-[#0C3B56] shadow-xs' : 'text-[#4E626E]'
            }`}
          >
            {t('history.tabDaily')}
          </button>
          <button
            type="button"
            onClick={() => setTab('reports')}
            className={`px-4 py-2 rounded-[10px] text-sm font-medium transition-colors ${
              tab === 'reports' ? 'bg-white text-[#0C3B56] shadow-xs' : 'text-[#4E626E]'
            }`}
          >
            {t('history.tabReports')}
          </button>
        </div>
      </div>

      {tab === 'daily' ? (
        <div className="space-y-5">
          {/* Date Navigator */}
          <div className="kd-card p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setSelectedDate(shiftDate(selectedDate, -1))}
                className="w-10 h-10 rounded-[10px] border border-[#DCE7E7] bg-white hover:bg-[#EEF5F5] inline-flex items-center justify-center"
                aria-label={t('history.prevDay')}
              >
                <ChevronLeft className="w-5 h-5 rtl:rotate-180" />
              </button>
              <input
                type="date"
                max={todayDateStr}
                value={selectedDate}
                onChange={(e) => e.target.value && setSelectedDate(e.target.value)}
                className="min-h-[40px] px-3 rounded-[10px] border border-[#DCE7E7] bg-white text-[15px] font-medium text-[#0C3B56]"
              />
              <button
                type="button"
                disabled={selectedDate >= todayDateStr}
                onClick={() => setSelectedDate(shiftDate(selectedDate, 1))}
                className="w-10 h-10 rounded-[10px] border border-[#DCE7E7] bg-white hover:bg-[#EEF5F5] disabled:opacity-40 inline-flex items-center justify-center"
                aria-label={t('history.nextDay')}
              >
                <ChevronRight className="w-5 h-5 rtl:rotate-180" />
              </button>
            </div>

            <div className="text-sm text-[#4E626E]">
              <span className="font-medium text-[#0C3B56]">
                {formatDisplayDate(selectedDate, lang)}
              </span>
              {isManager && <span className="ms-2">• {t('history.managerCanFix')}</span>}
            </div>
          </div>

          {/* Kids Breakdown for Date */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {dailySnapshot.kids.map((ks) => (
              <div key={ks.kid.uid} className="kd-card p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2.5">
                    <AvatarIcon avatarId={ks.kid.avatarId} size={36} />
                    <h2 className="text-base font-semibold text-[#0C3B56]">{ks.kid.displayName}</h2>
                  </div>
                  <span className="text-sm font-medium text-[#4E626E]">
                    {ks.personalCompletedCount} / {ks.personalTotalCount}
                  </span>
                </div>

                {ks.personalTasks.length === 0 ? (
                  <p className="text-sm text-[#4E626E]">{t('history.noData')}</p>
                ) : (
                  <ul className="space-y-2">
                    {ks.personalTasks.map((entry) => (
                      <li
                        key={entry.task.id}
                        className="flex items-center justify-between gap-2 p-2.5 rounded-[10px] bg-[#F7FAFA] border border-[#DCE7E7]"
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {entry.isCompleted ? (
                            <Check className="w-4 h-4 text-[#16A34A] shrink-0" />
                          ) : (
                            <Circle className="w-4 h-4 text-[#94A3B8] shrink-0" />
                          )}
                          <span className="text-[15px] text-[#0C3B56] truncate">
                            {entry.task.title}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5 shrink-0">
                          <button
                            type="button"
                            onClick={() =>
                              setCommentTarget({ id: entry.task.id, title: entry.task.title })
                            }
                            className="p-1.5 rounded-[8px] hover:bg-white text-[#4E626E]"
                            aria-label={t('today.addComment')}
                          >
                            <MessageSquare className="w-4 h-4" />
                          </button>
                          {isManager && (
                            <Button
                              type="button"
                              variant={entry.isCompleted ? 'secondary' : 'primary'}
                              disabled={busyId === entry.task.id}
                              onClick={() =>
                                handleManagerToggle(
                                  entry.task,
                                  entry.category,
                                  entry.isCompleted,
                                  ks.kid.uid
                                )
                              }
                              className="min-h-[34px] px-2.5 text-xs"
                            >
                              {entry.isCompleted ? (
                                <>
                                  <RotateCcw className="w-3.5 h-3.5" />
                                  <span>{t('today.undo')}</span>
                                </>
                              ) : (
                                <>
                                  <Check className="w-3.5 h-3.5" />
                                  <span>{t('today.markDone')}</span>
                                </>
                              )}
                            </Button>
                          )}
                        </div>
                      </li>
                    ))}
                  </ul>
                )}
              </div>
            ))}
          </div>

          {/* General Pool for Date */}
          <div className="kd-card p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-base font-semibold text-[#0C3B56]">{t('dashboard.familyPool')}</h2>
              <span className="text-sm font-medium text-[#4E626E]">
                {dailySnapshot.generalCompletedCount} / {dailySnapshot.generalTotalCount}
              </span>
            </div>

            {dailySnapshot.generalTasks.length === 0 ? (
              <p className="text-sm text-[#4E626E]">{t('history.noData')}</p>
            ) : (
              <ul className="space-y-2">
                {dailySnapshot.generalTasks.map((entry) => {
                  const completer = memberByUid.get(entry.completion?.completedByUid ?? '');
                  return (
                    <li
                      key={entry.task.id}
                      className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-[10px] bg-[#F7FAFA] border border-[#DCE7E7]"
                    >
                      <div className="flex items-center gap-2.5 min-w-0">
                        {entry.isCompleted ? (
                          <Check className="w-4 h-4 text-[#16A34A] shrink-0" />
                        ) : (
                          <Circle className="w-4 h-4 text-[#94A3B8] shrink-0" />
                        )}
                        <span className="text-[15px] text-[#0C3B56]">{entry.task.title}</span>
                        {entry.difficulty && <DifficultyIndicator difficulty={entry.difficulty} />}
                        {completer && entry.isCompleted && (
                          <span className="text-xs text-[#4E626E]">
                            ({t('today.doneBy', { name: completer.displayName })})
                          </span>
                        )}
                      </div>

                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() =>
                            setCommentTarget({ id: entry.task.id, title: entry.task.title })
                          }
                          className="p-1.5 rounded-[8px] hover:bg-white text-[#4E626E]"
                        >
                          <MessageSquare className="w-4 h-4" />
                        </button>
                        {isManager && (
                          <Button
                            type="button"
                            variant={entry.isCompleted ? 'secondary' : 'primary'}
                            disabled={busyId === entry.task.id}
                            onClick={() =>
                              handleManagerToggle(entry.task, entry.category, entry.isCompleted)
                            }
                            className="min-h-[34px] px-2.5 text-xs"
                          >
                            {entry.isCompleted ? t('today.undo') : t('today.markDone')}
                          </Button>
                        )}
                      </div>
                    </li>
                  );
                })}
              </ul>
            )}
          </div>
        </div>
      ) : (
        <div className="space-y-5">
          <div className="flex gap-2">
            <Button
              type="button"
              variant={periodDays === 7 ? 'primary' : 'secondary'}
              onClick={() => setPeriodDays(7)}
            >
              {t('history.last7Days')}
            </Button>
            <Button
              type="button"
              variant={periodDays === 30 ? 'primary' : 'secondary'}
              onClick={() => setPeriodDays(30)}
            >
              {t('history.last30Days')}
            </Button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
            {kidReports.map(({ kid, stats }) => (
              <div key={kid.uid} className="kd-card p-5 space-y-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3">
                    <AvatarIcon avatarId={kid.avatarId} size={44} />
                    <div>
                      <h2 className="text-lg font-semibold text-[#0C3B56]">{kid.displayName}</h2>
                      <p className="text-sm text-[#4E626E]">
                        {t('history.completionRate', { pct: stats.personalRatePct })}
                      </p>
                    </div>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div className="p-3 rounded-[12px] bg-[#F7FAFA] border border-[#DCE7E7]">
                    <div className="text-xs font-medium text-[#4E626E]">
                      {t('history.personalCompletion')}
                    </div>
                    <div className="text-xl font-semibold text-[#0C3B56] mt-1">
                      {stats.personalCompleted} / {stats.personalScheduled}
                    </div>
                  </div>
                  <div className="p-3 rounded-[12px] bg-[#E3F9F9] border border-[#99F6E4]">
                    <div className="text-xs font-medium text-[#0C3B56]">
                      {t('history.generalCompleted')}
                    </div>
                    <div className="text-xl font-semibold text-[#0C3B56] mt-1">
                      {stats.generalCompletedCount}
                    </div>
                  </div>
                </div>

                {/* Objective Shared Tasks by Difficulty */}
                <div
                  data-testid="difficulty-breakdown"
                  className="p-3 rounded-[12px] bg-[#F7FAFA] border border-[#DCE7E7] space-y-2"
                >
                  <div className="text-xs font-medium text-[#4E626E]">
                    {t('history.sharedByDifficulty')}
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    {TASK_DIFFICULTIES.map((tier) => (
                      <div
                        key={tier}
                        className="px-2.5 py-2 rounded-[10px] bg-white border border-[#DCE7E7] flex flex-col gap-1"
                      >
                        <DifficultyIndicator difficulty={tier} showLabel />
                        <span
                          data-testid={`difficulty-count-${tier}`}
                          className="text-base font-semibold text-[#0C3B56]"
                        >
                          {stats.generalCompletedByDifficulty[tier]}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>

                {/* Objective Daily Breakdown Strip */}
                <div className="space-y-1.5">
                  <div className="flex items-end gap-1 h-16 pt-2">
                    {stats.dailyBreakdown.map((d) => {
                      const pct =
                        d.personalScheduled === 0
                          ? 0
                          : Math.round((d.personalCompleted / d.personalScheduled) * 100);
                      const barHeight = d.personalScheduled === 0 ? 12 : Math.max(16, pct);
                      return (
                        <div
                          key={d.date}
                          className="flex-1 flex flex-col items-center justify-end h-full"
                          title={`${d.date}: ${d.personalCompleted}/${d.personalScheduled} (+${d.generalCompleted})`}
                        >
                          <div
                            className="w-full rounded-t-[4px] transition-all"
                            style={{
                              height: `${barHeight}%`,
                              backgroundColor:
                                d.personalScheduled === 0
                                  ? '#E2E8F0'
                                  : pct === 100
                                    ? '#0C3B56'
                                    : '#38C9C9',
                            }}
                          />
                        </div>
                      );
                    })}
                  </div>
                  <div className="flex justify-between text-[12px] text-[#4E626E]">
                    <span>{stats.dailyBreakdown[0]?.date}</span>
                    <span>{stats.dailyBreakdown[stats.dailyBreakdown.length - 1]?.date}</span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <TaskCommentsSheet
        open={Boolean(commentTarget)}
        onClose={() => setCommentTarget(null)}
        householdId={household.id}
        taskId={commentTarget?.id ?? null}
        taskTitle={commentTarget?.title ?? ''}
        date={selectedDate}
      />
    </div>
  );
}
