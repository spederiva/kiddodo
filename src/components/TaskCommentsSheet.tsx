import React, { useEffect, useState } from 'react';
import { Send } from 'lucide-react';
import { AvatarIcon } from '../assets/avatars/avatars';
import { Button } from './ui/Button';
import { Modal } from './ui/Modal';
import { useAuth } from '../contexts/AuthContext';
import { useI18n } from '../i18n/I18nContext';
import { addTaskComment, subscribeCommentsForDate } from '../services/taskService';
import { TaskComment } from '../types/models';

export function TaskCommentsSheet({
  open,
  onClose,
  householdId,
  taskId,
  taskTitle,
  date,
}: {
  open: boolean;
  onClose: () => void;
  householdId: string;
  taskId: string | null;
  taskTitle: string;
  date: string;
}) {
  const { profile } = useAuth();
  const { t, lang } = useI18n();
  const [comments, setComments] = useState<TaskComment[]>([]);
  const [text, setText] = useState('');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!open || !householdId || !date) return;
    return subscribeCommentsForDate(householdId, date, setComments);
  }, [open, householdId, date]);

  const taskComments = comments.filter((c) => c.taskId === taskId);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!profile || !taskId || !text.trim()) return;
    setSending(true);
    try {
      await addTaskComment({
        householdId,
        taskId,
        date,
        author: {
          uid: profile.uid,
          displayName: profile.displayName,
          avatarId: profile.avatarId,
        },
        text,
      });
      setText('');
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title={`${t('comments.title')} — ${taskTitle}`}>
      <div className="space-y-4">
        {taskComments.length === 0 ? (
          <p className="text-[15px] text-[#4E626E] py-4 text-center">{t('comments.empty')}</p>
        ) : (
          <ul className="space-y-3 max-h-64 overflow-y-auto pe-1">
            {taskComments.map((c) => (
              <li
                key={c.id}
                className="flex items-start gap-3 p-3 rounded-[12px] bg-[#F7FAFA] border border-[#DCE7E7]"
              >
                <AvatarIcon avatarId={c.authorAvatarId} size={34} />
                <div className="min-w-0 flex-1">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-semibold text-sm text-[#0C3B56]">{c.authorName}</span>
                    <span className="text-[13px] text-[#4E626E]">
                      {new Intl.DateTimeFormat(lang === 'he' ? 'he-IL' : 'en-US', {
                        hour: '2-digit',
                        minute: '2-digit',
                      }).format(new Date(c.createdAt))}
                    </span>
                  </div>
                  <p className="text-[15px] text-[#0C3B56] mt-1 break-words">{c.text}</p>
                </div>
              </li>
            ))}
          </ul>
        )}

        <form onSubmit={handleSubmit} className="flex items-center gap-2 pt-2 border-t border-[#DCE7E7]">
          <input
            type="text"
            value={text}
            onChange={(e) => setText(e.target.value)}
            maxLength={500}
            placeholder={t('comments.placeholder')}
            className="flex-1 min-h-[44px] px-3.5 rounded-[12px] border border-[#DCE7E7] bg-white text-[16px] text-[#0C3B56]"
          />
          <Button type="submit" disabled={sending || !text.trim()}>
            <Send className="w-4 h-4" />
            <span>{t('comments.send')}</span>
          </Button>
        </form>
      </div>
    </Modal>
  );
}
