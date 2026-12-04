import { useEffect, useState } from 'react';
import { Download, Smartphone, X } from 'lucide-react';
import { useI18n } from '../../i18n/I18nContext';
import {
  BeforeInstallPromptEvent,
  getDeferredInstallPrompt,
  isAndroidDevice,
  isIosDevice,
  isRunningAsPwa,
  subscribeAppInstalled,
  subscribeInstallPrompt,
  triggerPwaInstall,
} from '../../utils/pwa';
import { Button } from '../ui/Button';
import { Modal } from '../ui/Modal';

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
  const [showInstructions, setShowInstructions] = useState(false);

  useEffect(() => {
    setIsPwa(isRunningAsPwa());
    setDeferredPrompt(getDeferredInstallPrompt());

    const unsubPrompt = subscribeInstallPrompt((prompt) => {
      setDeferredPrompt(prompt);
    });
    const unsubInstalled = subscribeAppInstalled(() => {
      setIsPwa(true);
      setDeferredPrompt(null);
      setShowInstructions(false);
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
    setShowInstructions(false);
  };

  const handleInstallClick = async () => {
    const prompt = deferredPrompt ?? getDeferredInstallPrompt();
    if (prompt) {
      const outcome = await triggerPwaInstall();
      if (outcome === 'accepted') {
        setIsPwa(true);
      }
      return;
    }
    setShowInstructions(true);
  };

  const ios = isIosDevice();
  const android = isAndroidDevice();

  const bodyText = deferredPrompt
    ? t('pwa.installBody')
    : ios
      ? t('pwa.installIosBody')
      : t('pwa.installFallbackBody');

  const steps = ios
    ? [t('pwa.iosStep1'), t('pwa.iosStep2'), t('pwa.iosStep3')]
    : android
      ? [t('pwa.androidStep1'), t('pwa.androidStep2'), t('pwa.androidStep3')]
      : [t('pwa.desktopStep1'), t('pwa.desktopStep2')];

  return (
    <>
      <section
        role="region"
        aria-label={t('pwa.installTitle')}
        onClick={handleInstallClick}
        className="mb-4 rounded-[14px] border border-[#99F6E4] bg-[#E3F9F9] px-4 py-3 flex items-center justify-between gap-3 cursor-pointer select-none transition-transform active:scale-[0.99]"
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

        <div className="flex items-center gap-1.5 shrink-0">
          <Button
            type="button"
            variant="teal"
            className="min-h-[38px] px-3 text-sm"
            onClick={(e) => {
              e.stopPropagation();
              handleInstallClick();
            }}
          >
            <Download className="w-4 h-4" />
            <span>{t('pwa.installAction')}</span>
          </Button>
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

      <Modal
        open={showInstructions}
        onClose={() => setShowInstructions(false)}
        title={t('pwa.modalTitle')}
      >
        <div className="space-y-4">
          <p className="text-sm text-[#4E626E]">{t('pwa.modalIntro')}</p>
          <ol className="space-y-3">
            {steps.map((step, index) => (
              <li key={index} className="flex items-start gap-3 text-[15px] text-[#0C3B56]">
                <span className="w-6 h-6 rounded-full bg-[#E3F9F9] border border-[#99F6E4] text-[#0C3B56] text-xs font-semibold inline-flex items-center justify-center shrink-0 mt-0.5">
                  {index + 1}
                </span>
                <span>{step}</span>
              </li>
            ))}
          </ol>
          <p className="text-xs text-[#4E626E] bg-[#F7FAFA] border border-[#DCE7E7] rounded-[12px] p-3">
            {t('pwa.alreadyInstalledNote')}
          </p>
          <Button
            type="button"
            variant="primary"
            fullWidth
            onClick={() => setShowInstructions(false)}
          >
            {t('pwa.gotIt')}
          </Button>
        </div>
      </Modal>
    </>
  );
}
