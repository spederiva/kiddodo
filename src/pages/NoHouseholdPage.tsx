import React, { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Link2, LogOut } from 'lucide-react';
import { Button } from '../components/ui/Button';
import { useAuth } from '../contexts/AuthContext';
import { useI18n } from '../i18n/I18nContext';

export function NoHouseholdPage() {
  const { signOut } = useAuth();
  const { t } = useI18n();
  const navigate = useNavigate();
  const [input, setInput] = useState('');

  const handleOpenInvite = (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = input.trim();
    if (!trimmed) return;
    const match = trimmed.match(/\/invite\/([A-Za-z0-9]+)/);
    const token = match ? match[1] : trimmed;
    navigate(`/invite/${token}`);
  };

  return (
    <div className="max-w-md mx-auto py-8 kd-enter">
      <div className="kd-card p-6 sm:p-8 text-center space-y-5">
        <div className="w-12 h-12 rounded-full bg-[#E3F9F9] text-[#0C3B56] inline-flex items-center justify-center mx-auto">
          <Link2 className="w-6 h-6" />
        </div>
        <div className="space-y-2">
          <h1 className="text-xl font-semibold text-[#0C3B56]">{t('noHousehold.title')}</h1>
          <p className="text-[15px] text-[#4E626E] leading-relaxed">{t('noHousehold.body')}</p>
        </div>

        <form onSubmit={handleOpenInvite} className="space-y-3">
          <input
            type="text"
            value={input}
            onChange={(e) => setInput(e.target.value)}
            placeholder={t('noHousehold.tokenPlaceholder')}
            className="w-full min-h-[44px] px-3.5 rounded-[12px] border border-[#DCE7E7] bg-white text-[16px]"
          />
          <Button type="submit" fullWidth disabled={!input.trim()}>
            {t('noHousehold.joinBtn')}
          </Button>
        </form>

        <Button type="button" variant="secondary" fullWidth onClick={() => signOut()}>
          <LogOut className="w-4 h-4" />
          <span>{t('noHousehold.signOut')}</span>
        </Button>
      </div>
    </div>
  );
}
