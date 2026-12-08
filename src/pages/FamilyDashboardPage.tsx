import { useEffect, useMemo, useState } from 'react';
import { Check, Circle, PartyPopper, Users } from 'lucide-react';
import { AvatarIcon } from '../assets/avatars/avatars';
import { DifficultyIndicator } from '../components/DifficultyIndicator';
import { useHousehold } from '../contexts/HouseholdContext';
import { computeFamilyDaySnapshot } from '../domain/analytics';
import {
  getLookbackStartDate,
  resolveDifficultyCooldownLimits,
} from '../domain/difficultyCooldown';
import { formatDisplayDate } from '../domain/dateUtils';
import { useI18n } from '../i18n/I18nContext';
import { CATEGORY_COLORS } from '../lib/categoryColors';
import { subscribeCompletionsForDateRange } from '../services/taskService';
import { TaskCompletion } from '../types/models';

export function FamilyDashboardPage() {
  const { household, members, kids, categories, tasks, todayDateStr } = useHousehold();
  const { t, lang } = useI18n();
  const [completions, setCompletions] = useState<TaskCompletion[]>([]);

  const difficultyCooldownLimits = useMemo(
    () => resolveDifficultyCooldownLimits(household?.difficultyCooldownLimits),
    [household?.difficultyCooldownLimits]
  );
  const lookbackStartDate = useMemo(
    () => getLookbackStartDate(todayDateStr, difficultyCooldownLimits),
    [todayDateStr, difficultyCooldownLimits]
  );

  useEffect(() => {
    if (!household) return;
    return subscribeCompletionsForDateRange(
      household.id,
      lookbackStartDate,
      todayDateStr,
      setCompletions
    );
  }, [household, lookbackStartDate, todayDateStr]);

  const memberByUid = useMemo(() => new Map(members.map((m) => [m.uid, m])), [members]);

  const snapshot = useMemo(() => {
    if (!household) return null;
    return computeFamilyDaySnapshot({
      dateStr: todayDateStr,
      kids,
      categories,
      tasks,
      completions,
      workweekDays: household.workweekDays,
      timezone: household.timezone,
      difficultyCooldownLimits,
    });
  }, [household, todayDateStr, kids, categories, tasks, completions, difficultyCooldownLimits]);

  if (!household || !snapshot) {
    return <p className="text-[#4E626E] py-8 text-center">{t('common.loading')}</p>;
  }

  return (
    <div className="space-y-6 kd-enter">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-2">
        <div>
          <p className="text-sm font-medium text-[#4E626E]">
            {formatDisplayDate(todayDateStr, lang)}
          </p>
          <h1 className="text-2xl font-semibold text-[#0C3B56]">{t('dashboard.title')}</h1>
          <p className="text-[15px] text-[#4E626E]">{t('dashboard.subtitle')}</p>
        </div>
      </div>

      {/* Kids grid */}
      {snapshot.kids.length === 0 ? (
        <div className="kd-card p-6 text-center text-[#4E626E]">{t('dashboard.noKids')}</div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
          {snapshot.kids.map((ks) => {
            const pct =
              ks.personalTotalCount === 0
                ? 100
                : Math.round((ks.personalCompletedCount / ks.personalTotalCount) * 100);
            return (
              <div key={ks.kid.uid} className="kd-card p-5 flex flex-col gap-4">
                <div className="flex items-center justify-between gap-3">
                  <div className="flex items-center gap-3 min-w-0">
                    <AvatarIcon avatarId={ks.kid.avatarId} size={46} />
                    <div className="min-w-0">
                      <h2 className="text-lg font-semibold text-[#0C3B56] truncate">
                        {ks.kid.displayName}
                      </h2>
                      <p className="text-sm text-[#4E626E]">
                        {t('dashboard.personalDone', {
                          done: ks.personalCompletedCount,
                          total: ks.personalTotalCount,
                        })}{' '}
                        • {t('dashboard.generalByKid', { count: ks.generalCompletedByKidCount })}
                      </p>
                    </div>
                  </div>
                  {ks.celebrationUnlocked && (
                    <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#E3F9F9] text-[#0C3B56] text-xs font-semibold shrink-0">
                      <PartyPopper className="w-3.5 h-3.5 text-[#0D9488]" />
                      {t('dashboard.allDoneBadge')}
                    </span>
                  )}
                </div>

                {/* Objective progress bar */}
                <div className="h-2 rounded-full bg-[#EEF5F5] overflow-hidden">
                  <div
                    className="h-full bg-[#38C9C9] transition-all duration-300"
                    style={{ width: `${pct}%` }}
                  />
                </div>

                {/* Personal tasks list */}
                <ul className="space-y-2">
                  {ks.personalTasks.map((entry) => {
                    const color = CATEGORY_COLORS[entry.category.color] ?? CATEGORY_COLORS.blue;
                    return (
                      <li
                        key={entry.task.id}
                        className="flex items-center justify-between gap-2 px-3 py-2 rounded-[10px] border text-sm"
                        style={{
                          backgroundColor: entry.isCompleted ? '#F7FAFA' : color.surfaceBg,
                          borderColor: entry.isCompleted ? '#DCE7E7' : color.border,
                        }}
                      >
                        <div className="flex items-center gap-2 min-w-0">
                          {entry.isCompleted ? (
                            <Check className="w-4 h-4 text-[#16A34A] shrink-0" />
                          ) : (
                            <Circle className="w-4 h-4 text-[#94A3B8] shrink-0" />
                          )}
                          <span
                            className={`truncate ${
                              entry.isCompleted
                                ? 'line-through text-[#4E626E]'
                                : 'text-[#0C3B56] font-medium'
                            }`}
                          >
                            {entry.task.title}
                          </span>
                        </div>
                        <span
                          className="text-[12px] px-2 py-0.5 rounded-full shrink-0"
                          style={{ backgroundColor: color.badgeBg, color: color.badgeText }}
                        >
                          {entry.category.name}
                        </span>
                      </li>
                    );
                  })}
                </ul>
              </div>
            );
          })}
        </div>
      )}

      {/* Shared Family Pool */}
      <section className="kd-card p-5 space-y-4">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <Users className="w-5 h-5 text-[#0C3B56]" />
            <h2 className="text-lg font-semibold text-[#0C3B56]">{t('dashboard.familyPool')}</h2>
          </div>
          <span className="text-sm font-medium text-[#4E626E]">
            {snapshot.generalCompletedCount} / {snapshot.generalTotalCount}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
          {snapshot.generalTasks.map((entry) => {
            const color = CATEGORY_COLORS[entry.category.color] ?? CATEGORY_COLORS.teal;
            const completer = memberByUid.get(entry.completion?.completedByUid ?? '');
            return (
              <div
                key={entry.task.id}
                className="p-3.5 rounded-[12px] border flex items-center justify-between gap-3"
                style={{
                  backgroundColor: entry.isCompleted ? '#F7FAFA' : color.surfaceBg,
                  borderColor: entry.isCompleted ? '#DCE7E7' : color.border,
                }}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  {entry.isCompleted ? (
                    <span className="w-6 h-6 rounded-full bg-[#DCFCE7] text-[#166534] inline-flex items-center justify-center shrink-0">
                      <Check className="w-3.5 h-3.5" />
                    </span>
                  ) : (
                    <Circle className="w-5 h-5 text-[#94A3B8] shrink-0" />
                  )}
                  <div className="min-w-0">
                    <div
                      className={`text-[15px] truncate ${
                        entry.isCompleted
                          ? 'line-through text-[#4E626E]'
                          : 'font-medium text-[#0C3B56]'
                      }`}
                    >
                      {entry.task.title}
                    </div>
                    <div className="flex items-center gap-2 text-[12px] text-[#4E626E]">
                      <span>{entry.category.name}</span>
                      {entry.difficulty && <DifficultyIndicator difficulty={entry.difficulty} />}
                    </div>
                  </div>
                </div>
                {completer && entry.isCompleted && (
                  <div className="flex items-center gap-1.5 shrink-0 text-xs text-[#4E626E]">
                    <AvatarIcon avatarId={completer.avatarId} size={22} />
                    <span>{completer.displayName}</span>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
