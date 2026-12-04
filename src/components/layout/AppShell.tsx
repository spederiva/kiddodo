import React from 'react';
import {
  CheckSquare,
  Globe,
  History,
  Settings,
  ShieldCheck,
  Users,
  WifiOff,
} from 'lucide-react';
import { NavLink } from 'react-router-dom';
import { AvatarIcon } from '../../assets/avatars/avatars';
import { useAuth } from '../../contexts/AuthContext';
import { useHousehold } from '../../contexts/HouseholdContext';
import { useI18n } from '../../i18n/I18nContext';
import { updateOwnPreferences } from '../../services/authService';
import { PwaInstallBanner } from '../pwa/PwaInstallBanner';

export function AppShell({ children }: { children: React.ReactNode }) {
  const { profile, isSystemAdmin } = useAuth();
  const { household, isOnline } = useHousehold();
  const { t, lang, availableLanguages, setLanguage } = useI18n();

  const hasHousehold = Boolean(profile?.householdId);
  const isManager = profile?.role === 'home_manager';

  const navItems = [
    ...(hasHousehold
      ? [
          { to: '/today', label: t('nav.today'), icon: CheckSquare },
          { to: '/dashboard', label: t('nav.family'), icon: Users },
          { to: '/history', label: t('nav.history'), icon: History },
        ]
      : []),
    ...(hasHousehold && isManager
      ? [{ to: '/manage', label: t('nav.manage'), icon: Settings }]
      : []),
    ...(isSystemAdmin ? [{ to: '/admin', label: t('nav.admin'), icon: ShieldCheck }] : []),
  ];

  const handleToggleLang = async () => {
    const idx = availableLanguages.findIndex((l) => l.langCode === lang);
    const next = availableLanguages[(idx + 1) % availableLanguages.length] ?? availableLanguages[0];
    if (!next) return;
    setLanguage(next.langCode);
    if (profile) {
      updateOwnPreferences(profile.uid, { preferredLang: next.langCode }).catch(() => {});
    }
  };

  return (
    <div className="min-h-screen flex flex-col bg-[#F7FAFA] text-[#0C3B56]">
      <header className="sticky top-0 z-30 bg-white border-b border-[#DCE7E7]">
        <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <NavLink to={hasHousehold ? '/today' : '/admin'} className="flex items-center shrink-0">
              <img
                src="/brand/kiddodo-logo.png"
                alt="KiddoDo"
                className="h-9 w-auto object-contain"
              />
            </NavLink>
            {household && (
              <span className="hidden md:inline-block text-sm font-medium text-[#4E626E] border-s border-[#DCE7E7] ps-3 truncate">
                {household.name}
              </span>
            )}
          </div>

          <nav className="hidden md:flex items-center gap-1" aria-label="Primary">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `inline-flex items-center gap-2 px-3.5 py-2 rounded-[10px] text-[15px] font-medium transition-colors ${
                      isActive
                        ? 'bg-[#E3F9F9] text-[#0C3B56]'
                        : 'text-[#4E626E] hover:bg-[#EEF5F5] hover:text-[#0C3B56]'
                    }`
                  }
                >
                  <Icon className="w-4 h-4" />
                  <span>{item.label}</span>
                </NavLink>
              );
            })}
          </nav>

          <div className="flex items-center gap-2">
            {availableLanguages.length > 1 && (
              <button
                type="button"
                onClick={handleToggleLang}
                className="h-10 px-3 rounded-[10px] border border-[#DCE7E7] bg-white hover:bg-[#EEF5F5] inline-flex items-center gap-1.5 text-[14px] font-medium text-[#0C3B56]"
                title={t('profile.language')}
              >
                <Globe className="w-4 h-4 text-[#4E626E]" />
                <span className="uppercase">{lang}</span>
              </button>
            )}
            <NavLink
              to="/profile"
              className="flex items-center gap-2 p-1 pe-2.5 rounded-full border border-[#DCE7E7] bg-white hover:bg-[#EEF5F5] transition-colors"
              aria-label={t('nav.profile')}
            >
              <AvatarIcon avatarId={profile?.avatarId} size={32} />
              <span className="hidden sm:inline text-sm font-medium text-[#0C3B56] max-w-[110px] truncate">
                {profile?.displayName ?? ''}
              </span>
            </NavLink>
          </div>
        </div>
        {!isOnline && (
          <div className="bg-[#FEF3C7] border-t border-[#FDE68A] text-[#854D0E] text-sm px-4 py-2 flex items-center justify-center gap-2">
            <WifiOff className="w-4 h-4 shrink-0" />
            <span>{t('common.offlineBanner')}</span>
          </div>
        )}
      </header>

      <main className="flex-1 w-full max-w-6xl mx-auto px-4 sm:px-6 py-5 pb-24 md:pb-8">
        <PwaInstallBanner />
        {children}
      </main>

      {navItems.length > 0 && (
        <nav
          className="md:hidden fixed bottom-0 inset-x-0 z-30 bg-white border-t border-[#DCE7E7] pb-[env(safe-area-inset-bottom)]"
          aria-label="Mobile navigation"
        >
          <div className="flex items-center justify-around h-16 px-1">
            {navItems.map((item) => {
              const Icon = item.icon;
              return (
                <NavLink
                  key={item.to}
                  to={item.to}
                  className={({ isActive }) =>
                    `flex flex-col items-center justify-center gap-1 flex-1 h-full text-[12px] font-medium ${
                      isActive ? 'text-[#0C3B56]' : 'text-[#4E626E]'
                    }`
                  }
                >
                  {({ isActive }) => (
                    <>
                      <span
                        className={`px-3 py-1 rounded-full ${
                          isActive ? 'bg-[#E3F9F9]' : ''
                        }`}
                      >
                        <Icon className="w-5 h-5" />
                      </span>
                      <span className="truncate max-w-[72px]">{item.label}</span>
                    </>
                  )}
                </NavLink>
              );
            })}
          </div>
        </nav>
      )}
    </div>
  );
}
