import { LogOut, Smartphone } from 'lucide-react';
import { AVATARS, AvatarIcon } from '../assets/avatars/avatars';
import { Button } from '../components/ui/Button';
import { useAuth } from '../contexts/AuthContext';
import { useHousehold } from '../contexts/HouseholdContext';
import { useI18n } from '../i18n/I18nContext';
import { updateOwnPreferences } from '../services/authService';

export function ProfilePage() {
  const { profile, isSystemAdmin, signOut } = useAuth();
  const { household } = useHousehold();
  const { t, lang, availableLanguages, setLanguage } = useI18n();

  if (!profile) return null;

  const handleAvatarChange = async (avatarId: string) => {
    await updateOwnPreferences(profile.uid, { avatarId });
  };

  const handleLangChange = async (nextLang: string) => {
    setLanguage(nextLang);
    await updateOwnPreferences(profile.uid, { preferredLang: nextLang });
  };

  return (
    <div className="max-w-2xl mx-auto space-y-6 kd-enter">
      <h1 className="text-2xl font-semibold text-[#0C3B56]">{t('profile.title')}</h1>

      <section className="kd-card p-5 flex items-center gap-4">
        <AvatarIcon avatarId={profile.avatarId} size={64} />
        <div>
          <h2 className="text-xl font-semibold text-[#0C3B56]">{profile.displayName}</h2>
          <p className="text-sm text-[#4E626E]">{profile.email}</p>
          <p className="text-xs text-[#4E626E] mt-1">
            {t('profile.role')}:{' '}
            {profile.role === 'kid'
              ? t('invite.roleKid')
              : profile.role === 'home_manager'
                ? t('invite.roleManager')
                : '—'}
            {isSystemAdmin ? ' • System Admin' : ''}
            {household ? ` • ${t('profile.household')}: ${household.name}` : ''}
          </p>
        </div>
      </section>

      <section className="kd-card p-5 space-y-3">
        <h2 className="text-base font-semibold text-[#0C3B56]">{t('profile.avatar')}</h2>
        <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
          {AVATARS.map((av) => {
            const active = profile.avatarId === av.id;
            return (
              <button
                key={av.id}
                type="button"
                onClick={() => handleAvatarChange(av.id)}
                className={`p-1.5 rounded-[12px] border flex items-center justify-center ${
                  active
                    ? 'border-[#0C3B56] bg-[#E3F9F9] ring-2 ring-[#38C9C9]'
                    : 'border-[#DCE7E7] bg-white hover:bg-[#EEF5F5]'
                }`}
              >
                <AvatarIcon avatarId={av.id} size={40} />
              </button>
            );
          })}
        </div>
      </section>

      <section className="kd-card p-5 space-y-3">
        <h2 className="text-base font-semibold text-[#0C3B56]">{t('profile.language')}</h2>
        <div className="flex flex-wrap gap-2">
          {availableLanguages.map((l) => (
            <Button
              key={l.langCode}
              type="button"
              variant={lang === l.langCode ? 'primary' : 'secondary'}
              onClick={() => handleLangChange(l.langCode)}
            >
              {l.name}
            </Button>
          ))}
        </div>
      </section>

      <section className="kd-card p-5 flex items-start gap-3">
        <Smartphone className="w-5 h-5 text-[#38C9C9] shrink-0 mt-0.5" />
        <div>
          <h2 className="text-base font-semibold text-[#0C3B56]">{t('profile.pwaTitle')}</h2>
          <p className="text-sm text-[#4E626E] mt-0.5">{t('profile.pwaBody')}</p>
        </div>
      </section>

      <Button type="button" variant="danger" fullWidth onClick={() => signOut()}>
        <LogOut className="w-4 h-4" />
        <span>{t('profile.signOut')}</span>
      </Button>
    </div>
  );
}
