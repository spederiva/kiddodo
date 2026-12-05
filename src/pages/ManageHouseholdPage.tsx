import React, { useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Edit2,
  Plus,
  RotateCcw,
  Share2,
  Trash2,
} from 'lucide-react';
import { AVATARS, AvatarIcon } from '../assets/avatars/avatars';
import { CategoryIcon } from '../components/CategoryIcon';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { useAuth } from '../contexts/AuthContext';
import { useHousehold } from '../contexts/HouseholdContext';
import {
  DEFAULT_MAX_CONSECUTIVE_TASK_DAYS,
  MAX_CONSECUTIVE_TASK_DAYS_UPPER_BOUND,
  resolveMaxConsecutiveTaskDays,
} from '../domain/consecutiveLimit';
import { useI18n } from '../i18n/I18nContext';
import {
  CATEGORY_COLORS,
  CATEGORY_COLOR_LIST,
  CATEGORY_ICONS,
} from '../lib/categoryColors';
import {
  purgeMember,
  restoreMember,
  softDeleteMember,
  subscribeAuditLogs,
  updateHouseholdSettings,
  updateMemberProfile,
} from '../services/householdService';
import {
  buildInviteUrl,
  buildWhatsAppShareUrl,
  createInvite,
  revokeInvite,
  subscribeHouseholdInvites,
} from '../services/inviteService';
import {
  createCategory,
  createTask,
  purgeCategory,
  purgeTask,
  restoreCategory,
  restoreTask,
  softDeleteCategory,
  softDeleteTask,
  updateCategory,
  updateTask,
} from '../services/taskService';
import {
  AuditLog,
  Category,
  CategoryColor,
  Invite,
  TaskRecurrence,
  TaskTemplate,
  UserProfile,
  UserRole,
} from '../types/models';

export function ManageHouseholdPage() {
  const { profile } = useAuth();
  const { household, members, kids, categories, tasks, todayDateStr } = useHousehold();
  const { t, availableLanguages } = useI18n();

  const [tab, setTab] = useState<'tasks' | 'categories' | 'family' | 'settings'>('tasks');
  const [invites, setInvites] = useState<Invite[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);

  // Task modal state
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<TaskTemplate | null>(null);
  const [taskTitle, setTaskTitle] = useState('');
  const [taskDesc, setTaskDesc] = useState('');
  const [taskCategoryId, setTaskCategoryId] = useState('');
  const [recType, setRecType] = useState<TaskRecurrence['type']>('daily');
  const [recDays, setRecDays] = useState<number[]>([0, 2, 4]);
  const [recOneTimeDate, setRecOneTimeDate] = useState(todayDateStr);
  const [taskActiveFrom, setTaskActiveFrom] = useState(todayDateStr);

  // Category modal state
  const [catModalOpen, setCatModalOpen] = useState(false);
  const [editingCat, setEditingCat] = useState<Category | null>(null);
  const [catName, setCatName] = useState('');
  const [catColor, setCatColor] = useState<CategoryColor>('teal');
  const [catIcon, setCatIcon] = useState('home');
  const [catKidId, setCatKidId] = useState<string>(''); // '' = General

  // Invite form state
  const [invRole, setInvRole] = useState<UserRole>('kid');
  const [invLabel, setInvLabel] = useState('');
  const [invEmail, setInvEmail] = useState('');

  // Member edit modal
  const [editingMember, setEditingMember] = useState<UserProfile | null>(null);
  const [memberName, setMemberName] = useState('');
  const [memberAvatar, setMemberAvatar] = useState('bear');

  // Household settings form
  const [hName, setHName] = useState('');
  const [hLang, setHLang] = useState('en');
  const [hTimezone, setHTimezone] = useState('UTC');
  const [hWorkweek, setHWorkweek] = useState<number[]>([0, 1, 2, 3, 4]);
  const [hMaxConsecutiveDays, setHMaxConsecutiveDays] = useState<string>(
    String(DEFAULT_MAX_CONSECUTIVE_TASK_DAYS)
  );
  const [savingSettings, setSavingSettings] = useState(false);

  useEffect(() => {
    if (!household) return;
    setHName(household.name);
    setHLang(household.defaultLang);
    setHTimezone(household.timezone);
    setHWorkweek(household.workweekDays);
    setHMaxConsecutiveDays(String(resolveMaxConsecutiveTaskDays(household.maxConsecutiveTaskDays)));
  }, [household]);

  useEffect(() => {
    if (!household) return;
    const u1 = subscribeHouseholdInvites(household.id, setInvites);
    const u2 = subscribeAuditLogs(household.id, setAuditLogs);
    return () => {
      u1();
      u2();
    };
  }, [household]);

  const activeCategories = useMemo(
    () => categories.filter((c) => c.deletedAt == null),
    [categories]
  );
  const deletedCategories = useMemo(
    () => categories.filter((c) => c.deletedAt != null),
    [categories]
  );
  const activeTasks = useMemo(() => tasks.filter((tk) => tk.deletedAt == null), [tasks]);
  const deletedTasks = useMemo(() => tasks.filter((tk) => tk.deletedAt != null), [tasks]);
  const activeMembers = useMemo(() => members.filter((m) => m.deletedAt == null), [members]);
  const deletedMembers = useMemo(() => members.filter((m) => m.deletedAt != null), [members]);

  const catMap = useMemo(() => new Map(categories.map((c) => [c.id, c])), [categories]);
  const memberMap = useMemo(() => new Map(members.map((m) => [m.uid, m])), [members]);

  if (!household || !profile) {
    return <p className="text-[#4E626E] py-8 text-center">{t('common.loading')}</p>;
  }

  const actor = { uid: profile.uid, displayName: profile.displayName };

  const openNewTask = () => {
    setEditingTask(null);
    setTaskTitle('');
    setTaskDesc('');
    setTaskCategoryId(activeCategories[0]?.id ?? '');
    setRecType('daily');
    setRecDays([0, 2, 4]);
    setRecOneTimeDate(todayDateStr);
    setTaskActiveFrom(todayDateStr);
    setTaskModalOpen(true);
  };

  const openEditTask = (task: TaskTemplate) => {
    setEditingTask(task);
    setTaskTitle(task.title);
    setTaskDesc(task.description);
    setTaskCategoryId(task.categoryId);
    setRecType(task.recurrence.type);
    setRecDays(task.recurrence.type === 'days_of_week' ? task.recurrence.days : [0, 2, 4]);
    setRecOneTimeDate(task.recurrence.type === 'one_time' ? task.recurrence.date : todayDateStr);
    setTaskActiveFrom(task.activeFrom);
    setTaskModalOpen(true);
  };

  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!taskTitle.trim() || !taskCategoryId) return;
    let recurrence: TaskRecurrence;
    if (recType === 'daily') recurrence = { type: 'daily' };
    else if (recType === 'weekdays') recurrence = { type: 'weekdays' };
    else if (recType === 'days_of_week')
      recurrence = { type: 'days_of_week', days: recDays.length ? recDays : [0] };
    else recurrence = { type: 'one_time', date: recOneTimeDate };

    if (editingTask) {
      await updateTask(
        household.id,
        editingTask.id,
        {
          title: taskTitle.trim(),
          description: taskDesc.trim(),
          categoryId: taskCategoryId,
          recurrence,
          activeFrom: taskActiveFrom,
        },
        actor
      );
    } else {
      await createTask(
        household.id,
        {
          title: taskTitle,
          description: taskDesc,
          categoryId: taskCategoryId,
          recurrence,
          activeFrom: taskActiveFrom,
        },
        actor
      );
    }
    setTaskModalOpen(false);
  };

  const openNewCat = () => {
    setEditingCat(null);
    setCatName('');
    setCatColor('teal');
    setCatIcon('home');
    setCatKidId('');
    setCatModalOpen(true);
  };

  const openEditCat = (cat: Category) => {
    setEditingCat(cat);
    setCatName(cat.name);
    setCatColor(cat.color);
    setCatIcon(cat.icon);
    setCatKidId(cat.assignedKidId ?? '');
    setCatModalOpen(true);
  };

  const handleSaveCat = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!catName.trim()) return;
    const assignedKidId = catKidId || null;
    if (editingCat) {
      await updateCategory(
        household.id,
        editingCat.id,
        { name: catName.trim(), color: catColor, icon: catIcon, assignedKidId },
        actor
      );
    } else {
      await createCategory(
        household.id,
        { name: catName, color: catColor, icon: catIcon, assignedKidId },
        actor
      );
    }
    setCatModalOpen(false);
  };

  const handleCreateInvite = async (e: React.FormEvent) => {
    e.preventDefault();
    await createInvite({
      householdId: household.id,
      householdName: household.name,
      targetRole: invRole,
      invitedLabel: invLabel,
      targetEmail: invEmail || null,
      invitedByUid: profile.uid,
      actorName: profile.displayName,
    });
    setInvLabel('');
    setInvEmail('');
  };

  const handleCopy = async (token: string) => {
    await navigator.clipboard.writeText(buildInviteUrl(token));
    setCopiedToken(token);
    setTimeout(() => setCopiedToken(null), 2000);
  };

  const resolveMaxConsecutiveDaysInput = (raw: string): number => {
    const trimmed = raw.trim();
    if (trimmed === '') {
      return resolveMaxConsecutiveTaskDays(household.maxConsecutiveTaskDays);
    }
    const parsed = Number(trimmed);
    return Number.isNaN(parsed)
      ? resolveMaxConsecutiveTaskDays(household.maxConsecutiveTaskDays)
      : resolveMaxConsecutiveTaskDays(parsed);
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSettings(true);
    try {
      const normalizedMaxDays = resolveMaxConsecutiveDaysInput(hMaxConsecutiveDays);
      setHMaxConsecutiveDays(String(normalizedMaxDays));
      await updateHouseholdSettings(
        household.id,
        {
          name: hName.trim() || household.name,
          defaultLang: hLang,
          timezone: hTimezone.trim() || 'UTC',
          workweekDays: hWorkweek,
          maxConsecutiveTaskDays: normalizedMaxDays,
        },
        actor
      );
    } finally {
      setSavingSettings(false);
    }
  };

  const toggleWorkweekDay = (d: number) => {
    setHWorkweek((prev) =>
      prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort((a, b) => a - b)
    );
  };

  const toggleRecDay = (d: number) => {
    setRecDays((prev) =>
      prev.includes(d) ? prev.filter((x) => x !== d) : [...prev, d].sort((a, b) => a - b)
    );
  };

  const daysRemaining = (deletedAt: number | null) => {
    if (!deletedAt) return 60;
    const elapsedDays = Math.floor((Date.now() - deletedAt) / 86_400_000);
    return Math.max(0, 60 - elapsedDays);
  };

  return (
    <div className="space-y-6 kd-enter">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-[#0C3B56]">{t('manage.title')}</h1>

        <div className="flex flex-wrap gap-1 p-1 rounded-[12px] bg-[#EEF5F5] border border-[#DCE7E7]">
          {(
            [
              ['tasks', t('manage.tabTasks')],
              ['categories', t('manage.tabCategories')],
              ['family', t('manage.tabFamily')],
              ['settings', t('manage.tabSettings')],
            ] as const
          ).map(([id, label]) => (
            <button
              key={id}
              type="button"
              onClick={() => setTab(id)}
              className={`px-3.5 py-2 rounded-[10px] text-sm font-medium transition-colors ${
                tab === id ? 'bg-white text-[#0C3B56]' : 'text-[#4E626E]'
              }`}
            >
              {label}
            </button>
          ))}
        </div>
      </div>

      {/* TASKS TAB */}
      {tab === 'tasks' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button
              type="button"
              onClick={openNewTask}
              disabled={activeCategories.length === 0}
            >
              <Plus className="w-4 h-4" />
              <span>{t('manage.addTask')}</span>
            </Button>
          </div>

          {activeCategories.length === 0 && (
            <div className="kd-card p-6 text-center text-[#4E626E]">
              {t('manage.needCategoryFirst')}
            </div>
          )}

          <div className="space-y-2.5">
            {activeTasks.map((task) => {
              const cat = catMap.get(task.categoryId);
              const color = CATEGORY_COLORS[cat?.color ?? 'teal'];
              const ownerKid = cat?.assignedKidId ? memberMap.get(cat.assignedKidId) : null;
              return (
                <div
                  key={task.id}
                  className="kd-card p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3"
                >
                  <div className="space-y-1 min-w-0">
                    <div className="flex items-center flex-wrap gap-2">
                      {cat && (
                        <span
                          className="inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-xs font-medium"
                          style={{ backgroundColor: color.badgeBg, color: color.badgeText }}
                        >
                          <CategoryIcon name={cat.icon} className="w-3.5 h-3.5" />
                          <span>{cat.name}</span>
                        </span>
                      )}
                      <span className="text-xs text-[#4E626E]">
                        {ownerKid ? ownerKid.displayName : t('manage.scopeGeneral')}
                      </span>
                      <span className="text-xs text-[#4E626E]">•</span>
                      <span className="text-xs text-[#4E626E]">
                        {t(`manage.recurrence.${task.recurrence.type}`)}
                      </span>
                    </div>
                    <div className="text-[16px] font-semibold text-[#0C3B56]">{task.title}</div>
                    {task.description && (
                      <div className="text-sm text-[#4E626E]">{task.description}</div>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <Button variant="secondary" onClick={() => openEditTask(task)}>
                      <Edit2 className="w-4 h-4" />
                      <span>{t('common.edit')}</span>
                    </Button>
                    <Button
                      variant="danger"
                      onClick={() => softDeleteTask(household.id, task.id, actor)}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* CATEGORIES TAB */}
      {tab === 'categories' && (
        <div className="space-y-4">
          <div className="flex justify-end">
            <Button type="button" onClick={openNewCat}>
              <Plus className="w-4 h-4" />
              <span>{t('manage.addCategory')}</span>
            </Button>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            {activeCategories.map((cat) => {
              const color = CATEGORY_COLORS[cat.color] ?? CATEGORY_COLORS.teal;
              const ownerKid = cat.assignedKidId ? memberMap.get(cat.assignedKidId) : null;
              return (
                <div
                  key={cat.id}
                  className="kd-card p-4 flex items-center justify-between gap-3"
                  style={{ backgroundColor: color.surfaceBg, borderColor: color.border }}
                >
                  <div className="flex items-center gap-3 min-w-0">
                    <span
                      className="w-10 h-10 rounded-[12px] inline-flex items-center justify-center shrink-0"
                      style={{ backgroundColor: color.badgeBg, color: color.badgeText }}
                    >
                      <CategoryIcon name={cat.icon} className="w-5 h-5" />
                    </span>
                    <div className="min-w-0">
                      <div className="font-semibold text-[#0C3B56] truncate">{cat.name}</div>
                      <div className="text-xs text-[#4E626E]">
                        {ownerKid ? ownerKid.displayName : t('manage.scopeGeneral')}
                      </div>
                    </div>
                  </div>
                  <div className="flex items-center gap-1.5 shrink-0">
                    <Button variant="secondary" onClick={() => openEditCat(cat)}>
                      <Edit2 className="w-4 h-4" />
                    </Button>
                    <Button
                      variant="danger"
                      onClick={() => softDeleteCategory(household.id, cat.id, actor)}
                    >
                      <Trash2 className="w-4 h-4" />
                    </Button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* FAMILY & INVITES TAB */}
      {tab === 'family' && (
        <div className="space-y-6">
          {/* Active Members */}
          <section className="kd-card p-5 space-y-4">
            <h2 className="text-lg font-semibold text-[#0C3B56]">{t('manage.membersTitle')}</h2>
            <div className="space-y-2.5">
              {activeMembers.map((m) => (
                <div
                  key={m.uid}
                  className="flex flex-wrap items-center justify-between gap-3 p-3 rounded-[12px] bg-[#F7FAFA] border border-[#DCE7E7]"
                >
                  <div className="flex items-center gap-3">
                    <AvatarIcon avatarId={m.avatarId} size={40} />
                    <div>
                      <div className="font-semibold text-[#0C3B56]">{m.displayName}</div>
                      <div className="text-xs text-[#4E626E]">
                        {m.role === 'kid' ? t('invite.roleKid') : t('invite.roleManager')} •{' '}
                        {m.email}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-2">
                    <Button
                      variant="secondary"
                      onClick={() => {
                        setEditingMember(m);
                        setMemberName(m.displayName);
                        setMemberAvatar(m.avatarId);
                      }}
                    >
                      <Edit2 className="w-4 h-4" />
                    </Button>
                    {m.uid !== profile.uid && (
                      <Button
                        variant="danger"
                        onClick={() =>
                          softDeleteMember(household.id, m.uid, m.displayName, actor)
                        }
                      >
                        <Trash2 className="w-4 h-4" />
                      </Button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          </section>

          {/* Create Invite */}
          <section className="kd-card p-5 space-y-4">
            <h2 className="text-lg font-semibold text-[#0C3B56]">
              {t('manage.createInviteTitle')}
            </h2>
            <form onSubmit={handleCreateInvite} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <select
                value={invRole}
                onChange={(e) => setInvRole(e.target.value as UserRole)}
                className="min-h-[44px] px-3 rounded-[12px] border border-[#DCE7E7] bg-white text-[15px]"
              >
                <option value="kid">{t('invite.roleKid')}</option>
                <option value="home_manager">{t('invite.roleManager')}</option>
              </select>
              <input
                type="text"
                value={invLabel}
                onChange={(e) => setInvLabel(e.target.value)}
                placeholder={t('manage.inviteLabel')}
                className="min-h-[44px] px-3 rounded-[12px] border border-[#DCE7E7] bg-white text-[15px]"
              />
              <input
                type="email"
                value={invEmail}
                onChange={(e) => setInvEmail(e.target.value)}
                placeholder={t('manage.inviteEmail')}
                className="min-h-[44px] px-3 rounded-[12px] border border-[#DCE7E7] bg-white text-[15px]"
              />
              <Button type="submit">{t('manage.generateInvite')}</Button>
            </form>

            {/* Pending Invites */}
            {invites.filter((i) => i.status === 'pending').length > 0 && (
              <div className="space-y-2 pt-2">
                <h3 className="text-sm font-semibold text-[#4E626E]">
                  {t('manage.pendingInvites')}
                </h3>
                {invites
                  .filter((i) => i.status === 'pending')
                  .map((inv) => {
                    const url = buildInviteUrl(inv.token);
                    return (
                      <div
                        key={inv.token}
                        className="p-3 rounded-[12px] bg-[#F7FAFA] border border-[#DCE7E7] flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <div className="font-medium text-[#0C3B56]">
                            {inv.invitedLabel} (
                            {inv.targetRole === 'kid'
                              ? t('invite.roleKid')
                              : t('invite.roleManager')}
                            )
                          </div>
                          <div className="text-xs text-[#4E626E] font-mono truncate max-w-xs sm:max-w-md">
                            {url}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                          <Button variant="secondary" onClick={() => handleCopy(inv.token)}>
                            {copiedToken === inv.token ? (
                              <Check className="w-4 h-4 text-[#16A34A]" />
                            ) : (
                              <Copy className="w-4 h-4" />
                            )}
                            <span>
                              {copiedToken === inv.token
                                ? t('common.copied')
                                : t('common.copyLink')}
                            </span>
                          </Button>
                          <a
                            href={buildWhatsAppShareUrl(
                              url,
                              t('invite.title', { household: household.name })
                            )}
                            target="_blank"
                            rel="noreferrer"
                            className="kd-btn min-h-[44px] px-4 inline-flex items-center gap-2 bg-[#E3F9F9] border border-[#99F6E4] text-[#0C3B56] text-sm"
                          >
                            <Share2 className="w-4 h-4" />
                            <span>{t('common.shareWhatsApp')}</span>
                          </a>
                          <Button variant="danger" onClick={() => revokeInvite(inv, actor)}>
                            {t('manage.revoke')}
                          </Button>
                        </div>
                      </div>
                    );
                  })}
              </div>
            )}
          </section>
        </div>
      )}

      {/* SETTINGS, TRASH & AUDIT TAB */}
      {tab === 'settings' && (
        <div className="space-y-6">
          <section className="kd-card p-5 space-y-4">
            <h2 className="text-lg font-semibold text-[#0C3B56]">{t('manage.settingsTitle')}</h2>
            <form onSubmit={handleSaveSettings} className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-sm font-medium text-[#0C3B56] mb-1">
                    {t('manage.householdName')}
                  </label>
                  <input
                    type="text"
                    value={hName}
                    onChange={(e) => setHName(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-[12px] border border-[#DCE7E7] bg-white"
                  />
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#0C3B56] mb-1">
                    {t('manage.defaultLang')}
                  </label>
                  <select
                    value={hLang}
                    onChange={(e) => setHLang(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-[12px] border border-[#DCE7E7] bg-white"
                  >
                    {availableLanguages.map((l) => (
                      <option key={l.langCode} value={l.langCode}>
                        {l.name}
                      </option>
                    ))}
                  </select>
                </div>
                <div>
                  <label className="block text-sm font-medium text-[#0C3B56] mb-1">
                    {t('manage.timezone')}
                  </label>
                  <input
                    type="text"
                    value={hTimezone}
                    onChange={(e) => setHTimezone(e.target.value)}
                    className="w-full min-h-[44px] px-3 rounded-[12px] border border-[#DCE7E7] bg-white"
                  />
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="text-sm font-medium text-[#0C3B56]">
                    {t('manage.workweekLabel')}
                  </label>
                  <div className="flex gap-2">
                    <button
                      type="button"
                      onClick={() => setHWorkweek([0, 1, 2, 3, 4])}
                      className="text-xs px-2.5 py-1 rounded-full border border-[#DCE7E7] bg-[#F7FAFA] hover:bg-[#EEF5F5]"
                    >
                      {t('manage.presetIsrael')}
                    </button>
                    <button
                      type="button"
                      onClick={() => setHWorkweek([1, 2, 3, 4, 5])}
                      className="text-xs px-2.5 py-1 rounded-full border border-[#DCE7E7] bg-[#F7FAFA] hover:bg-[#EEF5F5]"
                    >
                      {t('manage.presetIntl')}
                    </button>
                  </div>
                </div>
                <div className="flex flex-wrap gap-2">
                  {[0, 1, 2, 3, 4, 5, 6].map((d) => {
                    const active = hWorkweek.includes(d);
                    return (
                      <button
                        key={d}
                        type="button"
                        onClick={() => toggleWorkweekDay(d)}
                        className={`min-h-[40px] px-3.5 rounded-[10px] border text-sm font-medium ${
                          active
                            ? 'bg-[#0C3B56] text-white border-[#0C3B56]'
                            : 'bg-white text-[#4E626E] border-[#DCE7E7]'
                        }`}
                      >
                        {t(`day.${d}`)}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label
                    htmlFor="household-max-consecutive-days"
                    className="text-sm font-medium text-[#0C3B56]"
                  >
                    {t('manage.maxConsecutiveDaysLabel')}
                  </label>
                  <div className="flex flex-wrap gap-2">
                    {[
                      { value: 0, label: t('manage.maxConsecutiveDaysUnlimited') },
                      { value: 2, label: '2' },
                      { value: 3, label: t('manage.maxConsecutiveDaysDefault') },
                      { value: 5, label: '5' },
                    ].map((preset) => {
                      const isActive =
                        hMaxConsecutiveDays.trim() !== '' &&
                        Number(hMaxConsecutiveDays) === preset.value;
                      return (
                        <button
                          key={preset.value}
                          type="button"
                          onClick={() => setHMaxConsecutiveDays(String(preset.value))}
                          className={`text-xs px-2.5 py-1 rounded-full border transition-colors ${
                            isActive
                              ? 'bg-[#0C3B56] text-white border-[#0C3B56]'
                              : 'border-[#DCE7E7] bg-[#F7FAFA] text-[#0C3B56] hover:bg-[#EEF5F5]'
                          }`}
                        >
                          {preset.label}
                        </button>
                      );
                    })}
                  </div>
                </div>
                <div className="flex flex-col sm:flex-row sm:items-center gap-3">
                  <input
                    id="household-max-consecutive-days"
                    type="number"
                    min={0}
                    max={MAX_CONSECUTIVE_TASK_DAYS_UPPER_BOUND}
                    value={hMaxConsecutiveDays}
                    onChange={(e) => setHMaxConsecutiveDays(e.target.value)}
                    onBlur={() =>
                      setHMaxConsecutiveDays(
                        String(resolveMaxConsecutiveDaysInput(hMaxConsecutiveDays))
                      )
                    }
                    className="w-28 min-h-[44px] px-3 rounded-[12px] border border-[#DCE7E7] bg-white text-[#0C3B56] font-medium"
                  />
                  <p className="text-xs text-[#4E626E] leading-relaxed">
                    {t('manage.maxConsecutiveDaysHelp')}
                  </p>
                </div>
              </div>

              <Button type="submit" disabled={savingSettings}>
                {t('common.save')}
              </Button>
            </form>
          </section>

          {/* Trash & Restore */}
          <section className="kd-card p-5 space-y-3">
            <h2 className="text-lg font-semibold text-[#0C3B56]">{t('manage.trashTitle')}</h2>
            {deletedTasks.length === 0 &&
            deletedCategories.length === 0 &&
            deletedMembers.length === 0 ? (
              <p className="text-sm text-[#4E626E]">{t('manage.trashEmpty')}</p>
            ) : (
              <div className="space-y-2">
                {deletedTasks.map((tk) => (
                  <div
                    key={tk.id}
                    className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-[10px] bg-[#F7FAFA] border border-[#DCE7E7]"
                  >
                    <div>
                      <span className="font-medium text-[#0C3B56]">{tk.title}</span>
                      <span className="text-xs text-[#4E626E] ms-2">
                        ({daysRemaining(tk.deletedAt)}d)
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        variant="secondary"
                        onClick={() => restoreTask(household.id, tk.id, actor)}
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>{t('common.restore')}</span>
                      </Button>
                      <Button
                        variant="danger"
                        onClick={() => purgeTask(household.id, tk.id, actor)}
                      >
                        {t('common.purge')}
                      </Button>
                    </div>
                  </div>
                ))}
                {deletedCategories.map((c) => (
                  <div
                    key={c.id}
                    className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-[10px] bg-[#F7FAFA] border border-[#DCE7E7]"
                  >
                    <div>
                      <span className="font-medium text-[#0C3B56]">{c.name}</span>
                      <span className="text-xs text-[#4E626E] ms-2">
                        ({daysRemaining(c.deletedAt)}d)
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        variant="secondary"
                        onClick={() => restoreCategory(household.id, c.id, actor)}
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>{t('common.restore')}</span>
                      </Button>
                      <Button
                        variant="danger"
                        onClick={() => purgeCategory(household.id, c.id, actor)}
                      >
                        {t('common.purge')}
                      </Button>
                    </div>
                  </div>
                ))}
                {deletedMembers.map((m) => (
                  <div
                    key={m.uid}
                    className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-[10px] bg-[#F7FAFA] border border-[#DCE7E7]"
                  >
                    <div>
                      <span className="font-medium text-[#0C3B56]">{m.displayName}</span>
                      <span className="text-xs text-[#4E626E] ms-2">
                        ({daysRemaining(m.deletedAt)}d)
                      </span>
                    </div>
                    <div className="flex gap-2">
                      <Button
                        variant="secondary"
                        onClick={() => restoreMember(household.id, m.uid, actor)}
                      >
                        <RotateCcw className="w-4 h-4" />
                        <span>{t('common.restore')}</span>
                      </Button>
                      <Button
                        variant="danger"
                        onClick={() => purgeMember(household.id, m.uid, actor)}
                      >
                        {t('common.purge')}
                      </Button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </section>

          {/* Audit Log */}
          <section className="kd-card p-5 space-y-3">
            <h2 className="text-lg font-semibold text-[#0C3B56]">{t('manage.auditTitle')}</h2>
            {auditLogs.length === 0 ? (
              <p className="text-sm text-[#4E626E]">{t('manage.auditEmpty')}</p>
            ) : (
              <ul className="space-y-1.5 max-h-64 overflow-y-auto text-sm">
                {auditLogs.map((log) => (
                  <li
                    key={log.id}
                    className="flex items-center justify-between gap-2 py-2 border-b border-[#EEF5F5]"
                  >
                    <span>
                      <strong className="text-[#0C3B56]">{log.actorName}</strong> —{' '}
                      <span className="text-[#4E626E]">{log.action}</span>
                    </span>
                    <span className="text-xs text-[#4E626E] shrink-0">
                      {new Date(log.createdAt).toLocaleString()}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </div>
      )}

      {/* Task Modal */}
      <Modal
        open={taskModalOpen}
        onClose={() => setTaskModalOpen(false)}
        title={editingTask ? t('manage.editTask') : t('manage.addTask')}
      >
        <form onSubmit={handleSaveTask} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-[#0C3B56] mb-1">
              {t('manage.taskTitle')}
            </label>
            <input
              type="text"
              required
              value={taskTitle}
              onChange={(e) => setTaskTitle(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-[12px] border border-[#DCE7E7]"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#0C3B56] mb-1">
              {t('manage.taskDesc')}
            </label>
            <input
              type="text"
              value={taskDesc}
              onChange={(e) => setTaskDesc(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-[12px] border border-[#DCE7E7]"
            />
          </div>
          <div>
            <label className="block text-sm font-medium text-[#0C3B56] mb-1">
              {t('manage.taskCategory')}
            </label>
            <select
              value={taskCategoryId}
              onChange={(e) => setTaskCategoryId(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-[12px] border border-[#DCE7E7] bg-white"
            >
              {activeCategories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#0C3B56] mb-1">
              {t('manage.taskRecurrence')}
            </label>
            <select
              value={recType}
              onChange={(e) => setRecType(e.target.value as TaskRecurrence['type'])}
              className="w-full min-h-[44px] px-3 rounded-[12px] border border-[#DCE7E7] bg-white"
            >
              <option value="daily">{t('manage.recurrence.daily')}</option>
              <option value="weekdays">{t('manage.recurrence.weekdays')}</option>
              <option value="days_of_week">{t('manage.recurrence.days_of_week')}</option>
              <option value="one_time">{t('manage.recurrence.one_time')}</option>
            </select>
          </div>

          {recType === 'days_of_week' && (
            <div className="flex flex-wrap gap-1.5">
              {[0, 1, 2, 3, 4, 5, 6].map((d) => (
                <button
                  key={d}
                  type="button"
                  onClick={() => toggleRecDay(d)}
                  className={`px-3 py-1.5 rounded-[10px] border text-sm font-medium ${
                    recDays.includes(d)
                      ? 'bg-[#0C3B56] text-white border-[#0C3B56]'
                      : 'bg-white text-[#4E626E] border-[#DCE7E7]'
                  }`}
                >
                  {t(`day.${d}`)}
                </button>
              ))}
            </div>
          )}

          {recType === 'one_time' && (
            <input
              type="date"
              value={recOneTimeDate}
              onChange={(e) => setRecOneTimeDate(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-[12px] border border-[#DCE7E7]"
            />
          )}

          <div>
            <label className="block text-sm font-medium text-[#0C3B56] mb-1">
              {t('manage.activeFrom')}
            </label>
            <input
              type="date"
              value={taskActiveFrom}
              onChange={(e) => setTaskActiveFrom(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-[12px] border border-[#DCE7E7]"
            />
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setTaskModalOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit">{t('common.save')}</Button>
          </div>
        </form>
      </Modal>

      {/* Category Modal */}
      <Modal
        open={catModalOpen}
        onClose={() => setCatModalOpen(false)}
        title={editingCat ? t('manage.editCategory') : t('manage.addCategory')}
      >
        <form onSubmit={handleSaveCat} className="space-y-4">
          <div>
            <label className="block text-sm font-medium text-[#0C3B56] mb-1">
              {t('manage.categoryName')}
            </label>
            <input
              type="text"
              required
              value={catName}
              onChange={(e) => setCatName(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-[12px] border border-[#DCE7E7]"
            />
          </div>

          <div>
            <label className="block text-sm font-medium text-[#0C3B56] mb-1">
              {t('manage.categoryScope')}
            </label>
            <select
              value={catKidId}
              onChange={(e) => setCatKidId(e.target.value)}
              className="w-full min-h-[44px] px-3 rounded-[12px] border border-[#DCE7E7] bg-white"
            >
              <option value="">{t('manage.scopeGeneral')}</option>
              {kids.map((k) => (
                <option key={k.uid} value={k.uid}>
                  {k.displayName}
                </option>
              ))}
            </select>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#0C3B56] mb-2">
              {t('manage.categoryColor')}
            </label>
            <div className="flex flex-wrap gap-2">
              {CATEGORY_COLOR_LIST.map((c) => (
                <button
                  key={c}
                  type="button"
                  onClick={() => setCatColor(c)}
                  className={`w-9 h-9 rounded-full border-2 ${
                    catColor === c ? 'border-[#0C3B56] scale-110' : 'border-transparent'
                  }`}
                  style={{ backgroundColor: CATEGORY_COLORS[c].swatch }}
                  aria-label={c}
                />
              ))}
            </div>
          </div>

          <div>
            <label className="block text-sm font-medium text-[#0C3B56] mb-2">
              {t('manage.categoryIcon')}
            </label>
            <div className="flex flex-wrap gap-2">
              {CATEGORY_ICONS.map((ic) => (
                <button
                  key={ic}
                  type="button"
                  onClick={() => setCatIcon(ic)}
                  className={`w-10 h-10 rounded-[10px] border inline-flex items-center justify-center ${
                    catIcon === ic
                      ? 'bg-[#0C3B56] text-white border-[#0C3B56]'
                      : 'bg-white text-[#4E626E] border-[#DCE7E7]'
                  }`}
                >
                  <CategoryIcon name={ic} className="w-5 h-5" />
                </button>
              ))}
            </div>
          </div>

          <div className="flex justify-end gap-2 pt-2">
            <Button type="button" variant="secondary" onClick={() => setCatModalOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit">{t('common.save')}</Button>
          </div>
        </form>
      </Modal>

      {/* Edit Member Modal */}
      <Modal
        open={Boolean(editingMember)}
        onClose={() => setEditingMember(null)}
        title={t('common.edit')}
      >
        <form
          onSubmit={async (e) => {
            e.preventDefault();
            if (!editingMember || !memberName.trim()) return;
            await updateMemberProfile(
              household.id,
              editingMember.uid,
              { displayName: memberName.trim(), avatarId: memberAvatar },
              actor
            );
            setEditingMember(null);
          }}
          className="space-y-4"
        >
          <input
            type="text"
            required
            value={memberName}
            onChange={(e) => setMemberName(e.target.value)}
            className="w-full min-h-[44px] px-3 rounded-[12px] border border-[#DCE7E7]"
          />
          <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
            {AVATARS.map((av) => (
              <button
                key={av.id}
                type="button"
                onClick={() => setMemberAvatar(av.id)}
                className={`p-1 rounded-[10px] border flex justify-center ${
                  memberAvatar === av.id
                    ? 'border-[#0C3B56] bg-[#E3F9F9]'
                    : 'border-[#DCE7E7] bg-white'
                }`}
              >
                <AvatarIcon avatarId={av.id} size={36} />
              </button>
            ))}
          </div>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setEditingMember(null)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit">{t('common.save')}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
