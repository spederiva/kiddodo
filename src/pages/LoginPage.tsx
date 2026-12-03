import { useState } from 'react';
import { Globe, Smartphone } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { useAuth } from '../contexts/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { isEmulatorMode } from '../lib/firebase';

export function LoginPage() {
  const { signIn } = useAuth();
  const { t, lang, setLanguage } = useI18n();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSignIn = async () => {
    setBusy(true);
    setError(null);
    try {
      await signIn();
    } catch (err) {
      setError((err as Error).message || 'Sign in failed');
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7FAFA] flex flex-col items-center justify-center p-4 sm:p-6">
      <div className="w-full max-w-md kd-enter">
        <div className="flex justify-end mb-3">
          <button
            type="button"
            onClick={() => setLanguage(lang === 'en' ? 'he' : 'en')}
            className="h-10 px-3.5 rounded-[10px] border border-[#DCE7E7] bg-white hover:bg-[#EEF5F5] inline-flex items-center gap-2 text-sm font-medium text-[#0C3B56]"
          >
            <Globe className="w-4 h-4 text-[#4E626E]" />
            <span>{lang === 'en' ? 'עברית' : 'English'}</span>
          </button>
        </div>

        <div className="kd-card p-6 sm:p-8 text-center space-y-6">
          <div className="flex justify-center">
            <img
              src="/brand/kiddodo-logo.png"
              alt="KiddoDo"
              className="h-14 w-auto object-contain"
            />
          </div>

          <div className="space-y-2">
            <h1 className="text-2xl sm:text-[28px] font-semibold text-[#0C3B56] tracking-tight">
              {t('login.title')}
            </h1>
            <p className="text-[16px] text-[#4E626E] leading-relaxed">{t('login.subtitle')}</p>
          </div>

          {error && (
            <div className="p-3 rounded-[12px] bg-[#FEE2E2] text-[#991B1B] text-sm text-start">
              {error}
            </div>
          )}

          <Button
            type="button"
            variant="primary"
            size="lg"
            fullWidth
            onClick={handleSignIn}
            disabled={busy}
          >
            <svg className="w-5 h-5" viewBox="0 0 24 24" aria-hidden="true">
              <path
                fill="#EA4335"
                d="M12 5c1.6 0 3.1.6 4.2 1.7l3.1-3.1C17.4 1.8 14.9 1 12 1 7.4 1 3.5 3.6 1.6 7.4l3.7 2.8C6.2 7.2 8.9 5 12 5z"
              />
              <path
                fill="#4285F4"
                d="M23.5 12.3c0-.8-.1-1.6-.2-2.3H12v4.5h6.5c-.3 1.5-1.1 2.8-2.4 3.6l3.7 2.9c2.2-2 3.7-5 3.7-8.7z"
              />
              <path
                fill="#FBBC05"
                d="M5.3 14.8c-.2-.8-.4-1.8-.4-2.8s.2-2 .4-2.8L1.6 6.4C.6 8.2 0 10 0 12s.6 3.8 1.6 5.6l3.7-2.8z"
              />
              <path
                fill="#34A853"
                d="M12 23c3.2 0 6-1.1 8-3l-3.7-2.9c-1.1.7-2.5 1.2-4.3 1.2-3.1 0-5.8-2.1-6.7-5l-3.7 2.8C3.5 20.4 7.4 23 12 23z"
              />
            </svg>
            <span>{t('login.signInGoogle')}</span>
          </Button>

          <div className="flex items-start gap-2.5 p-3.5 rounded-[12px] bg-[#F7FAFA] border border-[#DCE7E7] text-start text-sm text-[#4E626E]">
            <Smartphone className="w-5 h-5 text-[#38C9C9] shrink-0 mt-0.5" />
            <span>{t('login.pwaHint')}</span>
          </div>

          {isEmulatorMode && (
            <div className="p-3.5 rounded-[12px] bg-[#E3F9F9] border border-[#99F6E4] text-start text-xs text-[#0C3B56] space-y-1">
              <div className="font-semibold">{t('login.emulatorTitle')}</div>
              <div>{t('login.emulatorBody')}</div>
              <ul className="list-disc ps-4 space-y-0.5 font-mono">
                <li>parent1@kiddodo.local (Admin + Manager)</li>
                <li>parent2@kiddodo.local (Manager)</li>
                <li>daniel@kiddodo.local (Kid)</li>
                <li>maya@kiddodo.local (Kid)</li>
              </ul>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
