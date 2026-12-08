import { useI18n } from '../i18n/I18nContext';
import { TaskDifficulty } from '../types/models';

const FILLED_COUNT: Record<TaskDifficulty, number> = {
  easy: 1,
  medium: 2,
  hard: 3,
};

export function DifficultyIndicator({
  difficulty,
  showLabel = false,
  className = '',
}: {
  difficulty: TaskDifficulty;
  showLabel?: boolean;
  className?: string;
}) {
  const { t } = useI18n();
  const levelLabel = t(`difficulty.${difficulty}`);
  const filledCount = FILLED_COUNT[difficulty];
  const ariaLabel = t('difficulty.ariaLabel', { level: levelLabel });

  return (
    <span
      role="img"
      aria-label={ariaLabel}
      title={ariaLabel}
      className={`inline-flex items-center gap-1.5 text-[12px] font-medium text-[#475569] ${className}`.trim()}
    >
      <span className="inline-flex items-center gap-1" aria-hidden="true">
        {[0, 1, 2].map((index) => {
          const filled = index < filledCount;
          return (
            <span
              key={index}
              data-filled={filled ? 'true' : 'false'}
              className={`w-1.5 h-1.5 rounded-full ${
                filled ? 'bg-[#475569]' : 'bg-[#CBD5E1]'
              }`}
            />
          );
        })}
      </span>
      {showLabel && <span>{levelLabel}</span>}
    </span>
  );
}
