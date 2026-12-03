import React, { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { CheckCircle2, Globe } from 'lucide-react';
import { AVATARS, AvatarIcon, getDefaultAvatarId } from '../assets/avatars/avatars';
import { Button } from '../components/ui/Button';
import { useAuth } from '../contexts/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { acceptInviteBatch, getInvite } from '../services/inviteService';
import { Invite } from '../types/models';

export function InvitePage() {
  const { token } = useParams<{ token: string }>();
  const navigate = useNavigate();
  const { authUser, profile, isSystemAdmin, signIn, signOut } = useAuth();
  const { t, lang, setLanguage } = useI18n();

  const [invite, setInvite] = useState<Invite | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [loadingInvite, setLoadingInvite] = useState(true);

  const [displayName, setDisplayName] = useState('');
  const [avatarId, setAvatarId] = useState('bear');
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    if (profile?.householdId) {
      navigate('/today', { replace: true });
    }
  }, [profile?.householdId, navigate]);

  useEffect(() => {
    if (!authUser || !token) {
      setLoadingInvite(false);
      return;
    }
    setLoadingInvite(true);
    getInvite(token)
      .then((inv) => {
        if (!inv) {
          setStatusError(t('invite.notFound'));
        } else if (inv.status === 'accepted') {
          setStatusError(t('invite.used'));
        } else if (inv.status === 'revoked') {
          setStatusError(t('invite.revoked'));
        } else if (inv.expiresAt <= Date.now()) {
          setStatusError(t('invite.expired'));
        } else if (
          inv.targetEmail &&
          authUser.email &&
          inv.targetEmail.toLowerCase() !== authUser.email.toLowerCase()
        ) {
          setStatusError(t('invite.wrongEmail'));
        } else {
          setInvite(inv);
          setStatusError(null);
          setDisplayName(
            inv.invitedLabel || authUser.displayName?.split(' ')[0] || ''
          );
          setAvatarId(getDefaultAvatarId(authUser.uid));
        }
      })
      .catch(() => {
        setStatusError(t('invite.notFound'));
      })
      .finally(() => setLoadingInvite(false));
  }, [authUser, token, t]);

  const handleJoin = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!invite || !authUser || !displayName.trim()) return;
    setSubmitting(true);
    try {
      await acceptInviteBatch({
        invite,
        authUser,
        displayName,
        avatarId,
        preferredLang: lang,
        isSystemAdmin,
        hasExistingUserDoc: Boolean(profile),
      });
      navigate('/today', { replace: true });
    } catch (err) {
      setStatusError((err as Error).message);
      setSubmitting(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#F7FAFA] flex items-center justify-center p-4">
      <div className="w-full max-w-lg kd-enter">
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

        <div className="kd-card p-6 sm:p-8 space-y-5">
          <div className="flex justify-center">
            <img src="/brand/kiddodo-logo.png" alt="KiddoDo" className="h-12 w-auto" />
          </div>

          {!authUser ? (
            <div className="text-center space-y-4">
              <p className="text-[16px] text-[#4E626E]">{t('invite.signInPrompt')}</p>
              <Button type="button" size="lg" fullWidth onClick={() => signIn()}>
                {t('login.signInGoogle')}
              </Button>
            </div>
          ) : loadingInvite ? (
            <p className="text-center text-[#4E626E] py-6">{t('invite.loading')}</p>
          ) : statusError ? (
            <div className="space-y-4 text-center">
              <div className="p-4 rounded-[12px] bg-[#FEE2E2] text-[#991B1B] text-[15px]">
                {statusError}
              </div>
              <div className="flex gap-2 justify-center">
                <Button variant="secondary" onClick={() => signOut()}>
                  {t('noHousehold.signOut')}
                </Button>
              </div>
            </div>
          ) : invite ? (
            <form onSubmit={handleJoin} className="space-y-5">
              <div className="text-center space-y-1">
                <h1 className="text-2xl font-semibold text-[#0C3B56]">
                  {t('invite.title', { household: invite.householdName })}
                </h1>
                <p className="text-[15px] text-[#4E626E]">
                  {t('invite.subtitle', {
                    role:
                      invite.targetRole === 'kid'
                        ? t('invite.roleKid')
                        : t('invite.roleManager'),
                  })}
                </p>
              </div>

              <div>
                <label className="block text-sm font-medium text-[#0C3B56] mb-1.5">
                  {t('invite.nameLabel')}
                </label>
                <input
                  type="text"
                  required
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder={t('invite.namePlaceholder')}
                  className="w-full min-h-[44px] px-3.5 rounded-[12px] border border-[#DCE7E7] bg-white text-[16px] text-[#0C3B56]"
                />
              </div>

              <div>
                <label className="block text-sm font-medium text-[#0C3B56] mb-2">
                  {t('invite.avatarLabel')}
                </label>
                <div className="grid grid-cols-4 sm:grid-cols-8 gap-2">
                  {AVATARS.map((av) => {
                    const selected = avatarId === av.id;
                    return (
                      <button
                        key={av.id}
                        type="button"
                        onClick={() => setAvatarId(av.id)}
                        className={`p-1.5 rounded-[12px] border flex items-center justify-center transition-all ${
                          selected
                            ? 'border-[#0C3B56] bg-[#E3F9F9] ring-2 ring-[#38C9C9]'
                            : 'border-[#DCE7E7] bg-white hover:bg-[#EEF5F5]'
                        }`}
                      >
                        <AvatarIcon avatarId={av.id} size={40} />
                      </button>
                    );
                  })}
                </div>
              </div>

              <Button type="submit" size="lg" fullWidth disabled={submitting || !displayName.trim()}>
                <CheckCircle2 className="w-5 h-5" />
                <span>{submitting ? t('invite.joining') : t('invite.joinButton')}</span>
              </Button>
            </form>
          ) : null}
        </div>
      </div>
    </div>
  );
}
