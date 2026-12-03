import React, { useEffect, useMemo, useState } from 'react';
import { Check, Copy, Globe, Plus, RotateCcw, Share2 } from 'lucide-react';
import { useNavigate } from 'react-router-dom';
import { Button } from '../components/ui/Button';
import { Modal } from '../components/ui/Modal';
import { useAuth } from '../contexts/AuthContext';
import { EN_DEFAULTS } from '../i18n/defaults/en';
import { HE_DEFAULTS } from '../i18n/defaults/he';
import { useI18n } from '../i18n/I18nContext';
import { createHousehold, subscribeAllHouseholds } from '../services/householdService';
import {
  buildInviteUrl,
  buildWhatsAppShareUrl,
  createInvite,
} from '../services/inviteService';
import { upsertTranslationDoc } from '../services/translationService';
import { Household, TranslationDoc } from '../types/models';

export function SystemAdminPage() {
  const { profile } = useAuth();
  const { t, firestoreDocs } = useI18n();
  const navigate = useNavigate();

  const [tab, setTab] = useState<'households' | 'translations'>('households');
  const [households, setHouseholds] = useState<Household[]>([]);
  const [newName, setNewName] = useState('');
  const [newLang, setNewLang] = useState('en');
  const [newTimezone, setNewTimezone] = useState(
    Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Jerusalem'
  );
  const [newWorkweek, setNewWorkweek] = useState<number[]>([0, 1, 2, 3, 4]);
  const [latestInviteUrl, setLatestInviteUrl] = useState<string | null>(null);
  const [copied, setCopied] = useState(false);

  // Localization CMS state
  const [selectedLang, setSelectedLang] = useState('en');
  const [searchKey, setSearchKey] = useState('');
  const [draftStrings, setDraftStrings] = useState<Record<string, string>>({});
  const [addLangOpen, setAddLangOpen] = useState(false);
  const [addLangCode, setAddLangCode] = useState('');
  const [addLangName, setAddLangName] = useState('');
  const [addLangDir, setAddLangDir] = useState<'ltr' | 'rtl'>('ltr');
  const [savingStrings, setSavingStrings] = useState(false);

  useEffect(() => {
    return subscribeAllHouseholds(setHouseholds);
  }, []);

  useEffect(() => {
    const base =
      selectedLang === 'he' ? HE_DEFAULTS : selectedLang === 'en' ? EN_DEFAULTS : {};
    const overrides = firestoreDocs[selectedLang]?.strings ?? {};
    setDraftStrings({ ...base, ...overrides });
  }, [selectedLang, firestoreDocs]);

  const langCodes = useMemo(() => {
    const set = new Set(['en', 'he', ...Object.keys(firestoreDocs)]);
    return Array.from(set);
  }, [firestoreDocs]);

  const allKeys = useMemo(() => {
    const q = searchKey.trim().toLowerCase();
    return Object.keys(EN_DEFAULTS).filter(
      (k) =>
        !q ||
        k.toLowerCase().includes(q) ||
        (draftStrings[k] ?? '').toLowerCase().includes(q)
    );
  }, [searchKey, draftStrings]);

  if (!profile) return null;

  const handleCreateHousehold = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    await createHousehold({
      name: newName,
      defaultLang: newLang,
      workweekDays: newWorkweek,
      timezone: newTimezone,
      createdByUid: profile.uid,
      actorName: profile.displayName,
    });
    setNewName('');
  };

  const handleInviteManager = async (h: Household) => {
    const inv = await createInvite({
      householdId: h.id,
      householdName: h.name,
      targetRole: 'home_manager',
      invitedLabel: `${h.name} Manager`,
      invitedByUid: profile.uid,
      actorName: profile.displayName,
    });
    setLatestInviteUrl(buildInviteUrl(inv.token));
  };

  const handleSelfJoin = async (h: Household) => {
    const inv = await createInvite({
      householdId: h.id,
      householdName: h.name,
      targetRole: 'home_manager',
      invitedLabel: profile.displayName,
      invitedByUid: profile.uid,
      actorName: profile.displayName,
    });
    navigate(`/invite/${inv.token}`);
  };

  const handleSaveTranslations = async () => {
    setSavingStrings(true);
    try {
      const existing = firestoreDocs[selectedLang];
      const docData: TranslationDoc = {
        langCode: selectedLang,
        name:
          existing?.name ??
          (selectedLang === 'he' ? 'עברית' : selectedLang === 'en' ? 'English' : selectedLang),
        dir: existing?.dir ?? (selectedLang === 'he' ? 'rtl' : 'ltr'),
        enabled: existing?.enabled ?? true,
        strings: draftStrings,
        updatedAt: Date.now(),
        updatedByUid: profile.uid,
      };
      await upsertTranslationDoc(docData);
    } finally {
      setSavingStrings(false);
    }
  };

  const handleAddLanguage = async (e: React.FormEvent) => {
    e.preventDefault();
    const code = addLangCode.trim().toLowerCase();
    if (!code || !addLangName.trim()) return;
    await upsertTranslationDoc({
      langCode: code,
      name: addLangName.trim(),
      dir: addLangDir,
      enabled: true,
      strings: { ...EN_DEFAULTS },
      updatedAt: Date.now(),
      updatedByUid: profile.uid,
    });
    setSelectedLang(code);
    setAddLangOpen(false);
    setAddLangCode('');
    setAddLangName('');
  };

  return (
    <div className="space-y-6 kd-enter">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <h1 className="text-2xl font-semibold text-[#0C3B56]">{t('admin.title')}</h1>

        <div className="inline-flex p-1 rounded-[12px] bg-[#EEF5F5] border border-[#DCE7E7] self-start">
          <button
            type="button"
            onClick={() => setTab('households')}
            className={`px-4 py-2 rounded-[10px] text-sm font-medium ${
              tab === 'households' ? 'bg-white text-[#0C3B56]' : 'text-[#4E626E]'
            }`}
          >
            {t('admin.tabHouseholds')}
          </button>
          <button
            type="button"
            onClick={() => setTab('translations')}
            className={`px-4 py-2 rounded-[10px] text-sm font-medium ${
              tab === 'translations' ? 'bg-white text-[#0C3B56]' : 'text-[#4E626E]'
            }`}
          >
            {t('admin.tabTranslations')}
          </button>
        </div>
      </div>

      {tab === 'households' ? (
        <div className="space-y-6">
          <section className="kd-card p-5 space-y-4">
            <h2 className="text-lg font-semibold text-[#0C3B56]">{t('admin.createHousehold')}</h2>
            <form onSubmit={handleCreateHousehold} className="grid grid-cols-1 sm:grid-cols-4 gap-3">
              <input
                type="text"
                required
                value={newName}
                onChange={(e) => setNewName(e.target.value)}
                placeholder={t('manage.householdName')}
                className="min-h-[44px] px-3 rounded-[12px] border border-[#DCE7E7] bg-white"
              />
              <select
                value={newLang}
                onChange={(e) => setNewLang(e.target.value)}
                className="min-h-[44px] px-3 rounded-[12px] border border-[#DCE7E7] bg-white"
              >
                <option value="en">English</option>
                <option value="he">עברית</option>
              </select>
              <select
                value={newWorkweek.join(',')}
                onChange={(e) => setNewWorkweek(e.target.value.split(',').map(Number))}
                className="min-h-[44px] px-3 rounded-[12px] border border-[#DCE7E7] bg-white"
              >
                <option value="0,1,2,3,4">{t('manage.presetIsrael')}</option>
                <option value="1,2,3,4,5">{t('manage.presetIntl')}</option>
              </select>
              <Button type="submit">
                <Plus className="w-4 h-4" />
                <span>{t('common.create')}</span>
              </Button>
            </form>
            <input
              type="text"
              value={newTimezone}
              onChange={(e) => setNewTimezone(e.target.value)}
              placeholder={t('manage.timezone')}
              className="w-full sm:w-64 min-h-[40px] px-3 rounded-[10px] border border-[#DCE7E7] text-sm"
            />
          </section>

          {latestInviteUrl && (
            <div className="kd-card p-4 bg-[#E3F9F9] border-[#99F6E4] flex flex-wrap items-center justify-between gap-2">
              <span className="text-xs font-mono truncate max-w-md">{latestInviteUrl}</span>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  onClick={async () => {
                    await navigator.clipboard.writeText(latestInviteUrl);
                    setCopied(true);
                    setTimeout(() => setCopied(false), 2000);
                  }}
                >
                  {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                  <span>{copied ? t('common.copied') : t('common.copyLink')}</span>
                </Button>
                <a
                  href={buildWhatsAppShareUrl(latestInviteUrl, 'KiddoDo Home Manager invite:')}
                  target="_blank"
                  rel="noreferrer"
                  className="kd-btn px-4 inline-flex items-center gap-2 bg-white border border-[#DCE7E7] text-sm"
                >
                  <Share2 className="w-4 h-4" />
                  <span>{t('common.shareWhatsApp')}</span>
                </a>
              </div>
            </div>
          )}

          <div className="space-y-3">
            {households.map((h) => (
              <div
                key={h.id}
                className="kd-card p-4 flex flex-wrap items-center justify-between gap-3"
              >
                <div>
                  <h3 className="text-lg font-semibold text-[#0C3B56]">{h.name}</h3>
                  <p className="text-xs text-[#4E626E]">
                    {h.defaultLang.toUpperCase()} • {h.timezone} • ID: {h.id}
                  </p>
                </div>

                <div className="flex flex-wrap gap-2">
                  <Button variant="secondary" onClick={() => handleInviteManager(h)}>
                    {t('admin.createInviteManager')}
                  </Button>
                  {profile.householdId == null && (
                    <Button variant="teal" onClick={() => handleSelfJoin(h)}>
                      {t('admin.joinAsManager')}
                    </Button>
                  )}
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : (
        <div className="space-y-4">
          <div className="kd-card p-4 flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-2">
              {langCodes.map((code) => (
                <button
                  key={code}
                  type="button"
                  onClick={() => setSelectedLang(code)}
                  className={`px-3.5 py-2 rounded-[10px] border text-sm font-medium inline-flex items-center gap-1.5 ${
                    selectedLang === code
                      ? 'bg-[#0C3B56] text-white border-[#0C3B56]'
                      : 'bg-white text-[#0C3B56] border-[#DCE7E7]'
                  }`}
                >
                  <Globe className="w-4 h-4" />
                  <span>{firestoreDocs[code]?.name ?? code.toUpperCase()}</span>
                </button>
              ))}
              <Button variant="secondary" onClick={() => setAddLangOpen(true)}>
                <Plus className="w-4 h-4" />
                <span>{t('admin.addLanguage')}</span>
              </Button>
            </div>

            <Button onClick={handleSaveTranslations} disabled={savingStrings}>
              {t('admin.saveTranslations')}
            </Button>
          </div>

          <input
            type="text"
            value={searchKey}
            onChange={(e) => setSearchKey(e.target.value)}
            placeholder={t('common.search')}
            className="w-full min-h-[44px] px-4 rounded-[12px] border border-[#DCE7E7] bg-white"
          />

          <div className="kd-card divide-y divide-[#EEF5F5]">
            {allKeys.map((key) => {
              const builtin =
                selectedLang === 'he'
                  ? HE_DEFAULTS[key]
                  : selectedLang === 'en'
                    ? EN_DEFAULTS[key]
                    : EN_DEFAULTS[key];
              const current = draftStrings[key] ?? '';
              const isCustom = firestoreDocs[selectedLang]?.strings?.[key] !== undefined;
              return (
                <div
                  key={key}
                  className="p-3.5 flex flex-col sm:flex-row sm:items-center gap-2 sm:gap-4"
                >
                  <div className="sm:w-1/3 min-w-0">
                    <div className="text-xs font-mono text-[#0C3B56] truncate">{key}</div>
                    <div className="text-[11px] text-[#4E626E]">
                      {isCustom ? t('admin.overridden') : t('admin.default')}
                    </div>
                  </div>
                  <input
                    type="text"
                    value={current}
                    onChange={(e) =>
                      setDraftStrings((prev) => ({ ...prev, [key]: e.target.value }))
                    }
                    className="flex-1 min-h-[40px] px-3 rounded-[10px] border border-[#DCE7E7] bg-[#F7FAFA] text-sm"
                  />
                  {builtin && current !== builtin && (
                    <button
                      type="button"
                      onClick={() =>
                        setDraftStrings((prev) => ({ ...prev, [key]: builtin }))
                      }
                      className="text-xs text-[#4E626E] hover:text-[#0C3B56] inline-flex items-center gap-1"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>{t('admin.resetKey')}</span>
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </div>
      )}

      <Modal
        open={addLangOpen}
        onClose={() => setAddLangOpen(false)}
        title={t('admin.addLanguage')}
      >
        <form onSubmit={handleAddLanguage} className="space-y-4">
          <input
            type="text"
            required
            value={addLangCode}
            onChange={(e) => setAddLangCode(e.target.value)}
            placeholder={t('admin.langCode')}
            className="w-full min-h-[44px] px-3 rounded-[12px] border border-[#DCE7E7]"
          />
          <input
            type="text"
            required
            value={addLangName}
            onChange={(e) => setAddLangName(e.target.value)}
            placeholder={t('admin.langName')}
            className="w-full min-h-[44px] px-3 rounded-[12px] border border-[#DCE7E7]"
          />
          <select
            value={addLangDir}
            onChange={(e) => setAddLangDir(e.target.value as 'ltr' | 'rtl')}
            className="w-full min-h-[44px] px-3 rounded-[12px] border border-[#DCE7E7] bg-white"
          >
            <option value="ltr">LTR</option>
            <option value="rtl">RTL</option>
          </select>
          <div className="flex justify-end gap-2">
            <Button type="button" variant="secondary" onClick={() => setAddLangOpen(false)}>
              {t('common.cancel')}
            </Button>
            <Button type="submit">{t('common.create')}</Button>
          </div>
        </form>
      </Modal>
    </div>
  );
}
