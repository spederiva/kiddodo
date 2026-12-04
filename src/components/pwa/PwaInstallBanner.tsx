import { useEffect, useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import {
  BeforeInstallPromptEvent,
  getDeferredInstallPrompt,
  isIosDevice,
  isRunningAsPwa,
  subscribeAppInstalled,
  subscribeInstallPrompt,
  triggerPwaInstall,
} from '../../utils/pwa';
import { Button } from '../ui/Button';

const DISMISS_STORAGE_KEY = 'kiddodo_pwa_prompt_dismissed';

function readDismissed(): boolean {
  try {
    return typeof sessionStorage !== 'undefined' && sessionStorage.getItem(DISMISS_STORAGE_KEY) === '1';
  } catch {
    return false;
  }
}

function saveDismissed(): void {
  try {
    if (typeof sessionStorage !== 'undefined') {
      sessionStorage.setItem(DISMISS_STORAGE_KEY, '1');
    }
  } catch {
    // Ignore storage errors (e.g. private browsing restrictions)
  }
}

export function PwaInstallBanner() {
  const { t } = useI18n();
  const [isPwa, setIsPwa] = useState<boolean>(() => isRunningAsPwa());
  const [dismissed, setDismissed] = useState<boolean>(() => readDismissed());
  const [deferredPrompt, setDeferredPrompt] = useState<BeforeInstallPromptEvent | null>(() =>
    getDeferredInstallPrompt()
  );

  useEffect(() => {
    setIsPwa(isRunningAsPwa());
    setDeferredPrompt(getDeferredInstallPrompt());

    const unsubPrompt = subscribeInstallPrompt((prompt) => {
      setDeferredPrompt(prompt);
    });
    const unsubInstalled = subscribeAppInstalled(() => {
      setIsPwa(true);
      setDeferredPrompt(null);
    });

    const mediaQuery =
      typeof window.matchMedia === 'function'
        ? window.matchMedia('(display-mode: standalone)')
        : null;
    const handleDisplayModeChange = () => {
      setIsPwa(isRunningAsPwa());
    };
    mediaQuery?.addEventListener?.('change', handleDisplayModeChange);

    return () => {
      unsubPrompt();
      unsubInstalled();
      mediaQuery?.removeEventListener?.('change', handleDisplayModeChange);
    };
  }, []);

  if (isPwa || dismissed) {
    return null;
  }

  const handleDismiss = () => {
    saveDismissed();
    setDismissed(true);
  };

  const handleInstall = async () => {
    const outcome = await triggerPwaInstall();
    if (outcome === 'accepted') {
      setIsPwa(true);
    }
  };

  const bodyText = deferredPrompt
    ? t('pwa.installBody')
    : isIosDevice()
      ? t('pwa.installIosBody')
      : t('pwa.installFallbackBody');

  return (
    <section
      role="region"
      aria-label={t('pwa.installTitle')}
      onClick={deferredPrompt ? handleInstall : undefined}
      className={`mb-4 rounded-[14px] border border-[#99F6E4] bg-[#E3F9F9] px-4 py-3 flex items-center justify-between gap-3 ${
        deferredPrompt ? 'cursor-pointer' : ''
      }`}
    >
      <div className="flex items-start sm:items-center gap-3 min-w-0">
        <div className="w-9 h-9 rounded-[10px] bg-white border border-[#99F6E4] flex items-center justify-center shrink-0">
          <Smartphone className="w-5 h-5 text-[#0C3B56]" />
        </div>
        <div className="min-w-0">
          <h2 className="text-sm font-semibold text-[#0C3B56]">{t('pwa.installTitle')}</h2>
          <p className="text-xs sm:text-sm text-[#4E626E]">{bodyText}</p>
        </div>
      </div>

      <div className="flex items-center gap-2 shrink-0">
        {deferredPrompt && (
          <Button
            type="button"
            variant="teal"
            onClick={(e) => {
              e.stopPropagation();
              handleInstall();
            }}
          >
            <Download className="w-4 h-4" />
            <span>{t('pwa.installAction')}</span>
          </Button>
        )}
        <button
          type="button"
          onClick={(e) => {
            e.stopPropagation();
            handleDismiss();
          }}
          aria-label={t('common.close')}
          className="w-9 h-9 rounded-[10px] inline-flex items-center justify-center text-[#4E626E] hover:bg-white/70 hover:text-[#0C3B56] transition-colors"
        >
          <X className="w-4 h-4" />
        </button>
      </div>
    </section>
  );
}
