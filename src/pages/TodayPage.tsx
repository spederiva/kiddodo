import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronDown,
  ChevronUp,
  Clock,
  Info,
  MessageSquare,
  PartyPopper,
  RotateCcw,
} from 'lucide-react';
import { AvatarIcon } from '../assets/avatars/avatars';
import { CategoryIcon } from '../components/CategoryIcon';
import { DifficultyIndicator } from '../components/DifficultyIndicator';
import { TaskCommentsSheet } from '../components/TaskCommentsSheet';
import { Button } from '../components/ui/Button';
import { useAuth } from '../contexts/AuthContext';
import { useHousehold } from '../contexts/HouseholdContext';
import {
  getLookbackStartDate,
  resolveDifficultyCooldownLimits,
} from '../domain/difficultyCooldown';
import { formatDisplayDate } from '../domain/dateUtils';
import { buildKidDayView, VisibleTaskItem } from '../domain/taskVisibility';
import { useI18n } from '../i18n/I18nContext';
import { CATEGORY_COLORS } from '../lib/categoryColors';
import {
  completeTaskTransactional,
  subscribeCommentsForDate,
  subscribeCompletionsForDateRange,
  undoTaskCompletion,
} from '../services/taskService';
import { TaskComment, TaskCompletion } from '../types/models';

export function TodayPage() {
  const { profile } = useAuth();
  const { household, members, kids, categories, tasks, todayDateStr } = useHousehold();
  const { t, lang } = useI18n();

  const [completions, setCompletions] = useState<TaskCompletion[]>([]);
  const latestCompletionsRef = useRef<TaskCompletion[]>([]);
  const [comments, setComments] = useState<TaskComment[]>([]);
  const [selectedKidUid, setSelectedKidUid] = useState<string>('');
  const [showCompleted, setShowCompleted] = useState(true);
  const [busyTaskId, setBusyTaskId] = useState<string | null>(null);
  const [toastMsg, setToastMsg] = useState<string | null>(null);
  const [commentTarget, setCommentTarget] = useState<{ id: string; title: string } | null>(null);

  const isManager = profile?.role === 'home_manager';
  const difficultyCooldownLimits = useMemo(
    () => resolveDifficultyCooldownLimits(household?.difficultyCooldownLimits),
    [household?.difficultyCooldownLimits]
  );
  const lookbackStartDate = useMemo(
    () => getLookbackStartDate(todayDateStr, difficultyCooldownLimits),
    [todayDateStr, difficultyCooldownLimits]
  );

  useEffect(() => {
    if (!profile) return;
    if (profile.role === 'kid') {
      setSelectedKidUid(profile.uid);
    } else if (kids.length > 0 && !kids.some((k) => k.uid === selectedKidUid)) {
      setSelectedKidUid(kids[0].uid);
    }
  }, [profile, kids, selectedKidUid]);

  useEffect(() => {
    if (!household) return;
    const unsubComp = subscribeCompletionsForDateRange(
      household.id,
      lookbackStartDate,
      todayDateStr,
      (list) => {
        latestCompletionsRef.current = list;
        setCompletions(list);
      }
    );
    const unsubComm = subscribeCommentsForDate(household.id, todayDateStr, setComments);
    return () => {
      unsubComp();
      unsubComm();
    };
  }, [household, lookbackStartDate, todayDateStr]);

  const memberByUid = useMemo(() => {
    const m = new Map(members.map((u) => [u.uid, u]));
    return m;
  }, [members]);

  const tasksById = useMemo(() => new Map(tasks.map((tk) => [tk.id, tk])), [tasks]);

  const commentCountByTask = useMemo(() => {
    const counts = new Map<string, number>();
    for (const c of comments) {
      counts.set(c.taskId, (counts.get(c.taskId) ?? 0) + 1);
    }
    return counts;
  }, [comments]);

  const activeKidUid = profile?.role === 'kid' ? profile.uid : selectedKidUid || profile?.uid || '';

  const dayView = useMemo(() => {
    if (!household || !profile || !activeKidUid) return null;
    return buildKidDayView({
      kidUid: activeKidUid,
      viewerUid: profile.uid,
      viewerRole: profile.role ?? 'kid',
      dateStr: todayDateStr,
      categories,
      tasks,
      completions,
      workweekDays: household.workweekDays,
      timezone: household.timezone,
      difficultyCooldownLimits,
    });
  }, [household, profile, activeKidUid, todayDateStr, categories, tasks, completions, difficultyCooldownLimits]);

  if (!household || !profile || !dayView) {
    return <p className="text-[#4E626E] py-8 text-center">{t('common.loading')}</p>;
  }

  const targetUser = memberByUid.get(activeKidUid) ?? profile;

  const handleComplete = async (item: VisibleTaskItem) => {
    if (!item.canComplete) return;
    setBusyTaskId(item.task.id);
    setToastMsg(null);
    try {
      const completedForUid = item.isGeneral ? profile.uid : activeKidUid;
      const result = await completeTaskTransactional({
        householdId: household.id,
        task: item.task,
        category: item.category,
        date: todayDateStr,
        actor: { uid: profile.uid, displayName: profile.displayName },
        completedForUid,
        actorRole: profile.role ?? 'kid',
        tasksById,
      });
      if (result === 'already_completed') {
        const currentComp = latestCompletionsRef.current.find(
          (c) =>
            c.date === todayDateStr && c.taskId === item.task.id && c.status === 'completed'
        );
        const byName = memberByUid.get(currentComp?.completedByUid ?? '')?.displayName ?? '';
        setToastMsg(t('today.alreadyDoneBy', { name: byName }));
      } else if (result === 'cooldown_locked') {
        setToastMsg(t('today.cooldownToast'));
      }
    } finally {
      setBusyTaskId(null);
    }
  };

  const handleUndo = async (item: VisibleTaskItem) => {
    if (!item.canUndo) return;
    setBusyTaskId(item.task.id);
    try {
      await undoTaskCompletion({
        householdId: household.id,
        task: item.task,
        date: todayDateStr,
        actor: { uid: profile.uid, displayName: profile.displayName },
      });
    } finally {
      setBusyTaskId(null);
    }
  };

  const formatDaysInARow = (count: number) =>
    count === 1 ? t('today.daysInARowSingle') : t('today.daysInARowPlural', { count });

  const renderKidRestingNotice = (item: VisibleTaskItem) => {
    const difficultyLabel = item.difficulty ? t(`difficulty.${item.difficulty}`) : '';
    const days = formatDaysInARow(item.priorConsecutiveDays);
    if (item.availableHigherDifficulties.length >= 2) {
      return t('today.cooldownKidTryBoth', {
        difficulty: difficultyLabel,
        days,
        first: t(`difficulty.${item.availableHigherDifficulties[0]}`),
        second: t(`difficulty.${item.availableHigherDifficulties[1]}`),
      });
    }
    if (item.availableHigherDifficulties.length === 1) {
      return t('today.cooldownKidTryOne', {
        difficulty: difficultyLabel,
        days,
        target: t(`difficulty.${item.availableHigherDifficulties[0]}`),
      });
    }
    return t('today.cooldownKidResting', {
      difficulty: difficultyLabel,
      days,
    });
  };

  const renderTaskCard = (item: VisibleTaskItem) => {
    const color = CATEGORY_COLORS[item.category.color] ?? CATEGORY_COLORS.teal;
    const cCount = commentCountByTask.get(item.task.id) ?? 0;
    const isKidLocked = item.isCooldownLocked && !item.canComplete;
    const isManagerOverrideNotice = item.isCooldownLocked && item.canComplete;
    const daysText = formatDaysInARow(item.priorConsecutiveDays);
    const difficultyLabel = item.difficulty ? t(`difficulty.${item.difficulty}`) : '';

    return (
      <div
        key={item.task.id}
        className={`kd-card overflow-hidden flex flex-col sm:flex-row sm:items-center justify-between gap-4 p-4 sm:p-5 ${
          isKidLocked ? 'opacity-80' : 'kd-card-interactive'
        }`}
        style={{
          backgroundColor: isKidLocked ? '#F7FAFA' : color.surfaceBg,
          borderColor: isKidLocked ? '#DCE7E7' : color.border,
        }}
      >
        <div className="min-w-0 flex-1 space-y-2">
          <div className="space-y-1">
            <h3 className="text-[24px] sm:text-[22px] font-bold tracking-[-0.015em] text-[#0C3B56] leading-snug">
              {item.task.title}
            </h3>
            {item.task.description && (
              <p className="text-[14px] sm:text-[15px] text-[#4E626E] leading-relaxed">
                {item.task.description}
              </p>
            )}
          </div>

          <div className="flex items-center flex-wrap gap-1.5">
            <span
              className="inline-flex items-center gap-1.5 px-2.5 py-0.5 rounded-full text-[12px] font-medium"
              style={{ backgroundColor: color.badgeBg, color: color.badgeText }}
            >
              <CategoryIcon name={item.category.icon} className="w-3.5 h-3.5" />
              <span>{item.category.name}</span>
            </span>
            {item.isGeneral && item.difficulty && (
              <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-white/80 border border-[#DCE7E7]">
                <DifficultyIndicator difficulty={item.difficulty} />
              </span>
            )}
            {isKidLocked && (
              <span className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[12px] font-medium bg-[#FEF3C7] text-[#854D0E] border border-[#FDE68A]">
                <Clock className="w-3 h-3" />
                <span>{t('today.cooldownKidBadge', { days: daysText })}</span>
              </span>
            )}
          </div>

          {isKidLocked && (
            <p className="text-[14px] text-[#854D0E] font-medium">
              {renderKidRestingNotice(item)}
            </p>
          )}
          {isManagerOverrideNotice && (
            <p className="inline-flex items-center gap-1.5 text-[13px] text-[#4E626E] bg-white/85 border border-[#DCE7E7] rounded-[10px] px-2.5 py-1">
              <Info className="w-3.5 h-3.5 shrink-0 text-[#0C3B56]" />
              <span>
                {t('today.cooldownManagerNotice', {
                  name: targetUser.displayName,
                  difficulty: difficultyLabel,
                  days: daysText,
                })}
              </span>
            </p>
          )}
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            type="button"
            onClick={() => setCommentTarget({ id: item.task.id, title: item.task.title })}
            className="kd-btn min-h-[48px] min-w-[48px] px-3 rounded-[12px] bg-white border border-[#DCE7E7] hover:bg-[#EEF5F5] inline-flex items-center justify-center gap-1.5 text-sm font-semibold text-[#0C3B56]"
            aria-label={cCount > 0 ? `${t('today.addComment')} (${cCount})` : t('today.addComment')}
            title={t('today.addComment')}
          >
            <MessageSquare className="w-[18px] h-[18px] text-[#4E626E]" />
            {cCount > 0 && <span>{cCount}</span>}
          </button>

          <Button
            type="button"
            variant="primary"
            size="lg"
            disabled={busyTaskId === item.task.id || !item.canComplete}
            onClick={() => handleComplete(item)}
            className="flex-1 sm:flex-initial"
          >
            <Check className="w-5 h-5" />
            <span>{t('today.markDone')}</span>
          </Button>
        </div>
      </div>
    );
  };

  const hasAnyActive = dayView.activePersonal.length > 0 || dayView.activeGeneral.length > 0;
  const hasAnyTasks = hasAnyActive || dayView.completedToday.length > 0;

  return (
    <div className="space-y-6 kd-enter">
      {/* Greeting & Objective Progress Header */}
      <section className="kd-card p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <AvatarIcon avatarId={targetUser.avatarId} size={56} />
          <div>
            <p className="text-sm font-medium text-[#4E626E]">
              {formatDisplayDate(todayDateStr, lang)}
            </p>
            <h1 className="text-2xl font-semibold text-[#0C3B56]">
              {t('today.greeting', { name: targetUser.displayName })}
            </h1>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span className="px-3.5 py-2 rounded-[12px] bg-[#F7FAFA] border border-[#DCE7E7] text-sm font-medium text-[#0C3B56]">
            {t('today.personalSummary', {
              done: dayView.completedPersonalCount,
              total: dayView.allPersonalCount,
            })}
          </span>
          <span className="px-3.5 py-2 rounded-[12px] bg-[#E3F9F9] border border-[#99F6E4] text-sm font-medium text-[#0C3B56]">
            {t('today.familySummary', { done: dayView.kidCompletedGeneralCount })}
          </span>
        </div>
      </section>

      {/* Manager kid-switcher when viewing /today */}
      {isManager && kids.length > 0 && (
        <div className="flex flex-col gap-2">
          <span className="text-sm font-medium text-[#4E626E]">{t('today.kidPreviewLabel')}</span>
          <div className="flex items-center flex-wrap gap-2">
            {kids.map((k) => (
              <button
                key={k.uid}
                type="button"
                onClick={() => setSelectedKidUid(k.uid)}
                className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-sm font-medium transition-colors ${
                  activeKidUid === k.uid
                    ? 'bg-[#0C3B56] text-white border-[#0C3B56]'
                    : 'bg-white text-[#0C3B56] border-[#DCE7E7] hover:bg-[#EEF5F5]'
                }`}
              >
                <AvatarIcon avatarId={k.avatarId} size={22} />
                <span>{k.displayName}</span>
              </button>
            ))}
          </div>
        </div>
      )}

      {toastMsg && (
        <div className="p-3.5 rounded-[12px] bg-[#FEF3C7] border border-[#FDE68A] text-[#854D0E] text-sm font-medium">
          {toastMsg}
        </div>
      )}

      {/* Celebration Banner */}
      {dayView.celebrationUnlocked && (
        <section className="kd-enter rounded-[20px] p-5 sm:p-6 bg-[#0C3B56] text-white flex items-center gap-4">
          <div className="w-12 h-12 rounded-full bg-[#38C9C9] text-[#0C3B56] flex items-center justify-center shrink-0">
            <PartyPopper className="w-6 h-6" />
          </div>
          <div>
            <h2 className="text-xl font-semibold">{t('today.celebrationTitle')}</h2>
            <p className="text-[15px] text-white/85 mt-0.5">{t('today.celebrationBody')}</p>
          </div>
        </section>
      )}

      {!hasAnyTasks && (
        <div className="kd-card p-8 text-center space-y-2">
          <h2 className="text-lg font-semibold text-[#0C3B56]">{t('today.noTasksTitle')}</h2>
          <p className="text-[15px] text-[#4E626E]">{t('today.noTasksBody')}</p>
        </div>
      )}

      {/* Personal Tasks */}
      {dayView.activePersonal.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-[#0C3B56]">{t('today.myTasks')}</h2>
          <div className="space-y-3">{dayView.activePersonal.map(renderTaskCard)}</div>
        </section>
      )}

      {/* Shared General Tasks */}
      {dayView.activeGeneral.length > 0 && (
        <section className="space-y-3">
          <h2 className="text-lg font-semibold text-[#0C3B56]">{t('today.familyTasks')}</h2>
          <div className="space-y-3">{dayView.activeGeneral.map(renderTaskCard)}</div>
        </section>
      )}

      {/* Completed Today */}
      {dayView.completedToday.length > 0 && (
        <section className="space-y-3 pt-2">
          <button
            type="button"
            onClick={() => setShowCompleted((v) => !v)}
            className="flex items-center justify-between w-full text-start py-2 text-[#4E626E] hover:text-[#0C3B56]"
          >
            <span className="text-base font-semibold">
              {t('today.completedToday')} ({dayView.completedToday.length})
            </span>
            {showCompleted ? <ChevronUp className="w-5 h-5" /> : <ChevronDown className="w-5 h-5" />}
          </button>

          {showCompleted && (
            <div className="space-y-2.5">
              {dayView.completedToday.map((item) => {
                const completer = memberByUid.get(item.completion?.completedByUid ?? '');
                const cCount = commentCountByTask.get(item.task.id) ?? 0;
                return (
                  <div
                    key={item.task.id}
                    className="kd-card p-4 bg-white/75 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span className="w-8 h-8 rounded-full bg-[#DCFCE7] text-[#166534] inline-flex items-center justify-center shrink-0">
                        <Check className="w-4 h-4" />
                      </span>
                      <div className="min-w-0">
                        <div className="text-[16px] font-medium text-[#4E626E] line-through truncate">
                          {item.task.title}
                        </div>
                        <div className="flex items-center flex-wrap gap-2 text-[13px] text-[#4E626E] mt-0.5">
                          <span>{item.category.name}</span>
                          {item.isGeneral && item.difficulty && (
                            <>
                              <span>•</span>
                              <DifficultyIndicator difficulty={item.difficulty} />
                            </>
                          )}
                          {completer && (
                            <>
                              <span>•</span>
                              <span className="inline-flex items-center gap-1">
                                <AvatarIcon avatarId={completer.avatarId} size={18} />
                                {t('today.doneBy', { name: completer.displayName })}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </div>

                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() =>
                          setCommentTarget({ id: item.task.id, title: item.task.title })
                        }
                        className="kd-btn min-h-[40px] min-w-[40px] px-2.5 rounded-[10px] border border-[#DCE7E7] bg-white hover:bg-[#EEF5F5] inline-flex items-center justify-center gap-1.5 text-sm font-medium text-[#0C3B56]"
                        aria-label={cCount > 0 ? `${t('today.addComment')} (${cCount})` : t('today.addComment')}
                        title={t('today.addComment')}
                      >
                        <MessageSquare className="w-4 h-4 text-[#4E626E]" />
                        {cCount > 0 && <span>{cCount}</span>}
                      </button>

                      {item.canUndo && (
                        <Button
                          type="button"
                          variant="secondary"
                          disabled={busyTaskId === item.task.id}
                          onClick={() => handleUndo(item)}
                          className="min-h-[40px] text-sm"
                        >
                          <RotateCcw className="w-4 h-4" />
                          <span>{t('today.undo')}</span>
                        </Button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}

      <TaskCommentsSheet
        open={Boolean(commentTarget)}
        onClose={() => setCommentTarget(null)}
        householdId={household.id}
        taskId={commentTarget?.id ?? null}
        taskTitle={commentTarget?.title ?? ''}
        date={todayDateStr}
      />
    </div>
  );
}
