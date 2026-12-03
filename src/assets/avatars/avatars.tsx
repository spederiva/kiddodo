import React from 'react';

export interface AvatarDefinition {
  id: string;
  bg: string;
  render: () => React.ReactNode;
}

export const AVATARS: AvatarDefinition[] = [
  {
    id: 'bear',
    bg: '#FDE68A',
    render: () => (
      <g>
        <circle cx="14" cy="14" r="5" fill="#92400E" />
        <circle cx="34" cy="14" r="5" fill="#92400E" />
        <circle cx="24" cy="25" r="13" fill="#B45309" />
        <ellipse cx="24" cy="29" rx="6" ry="4.5" fill="#FEF3C7" />
        <circle cx="19.5" cy="23" r="1.8" fill="#1F2937" />
        <circle cx="28.5" cy="23" r="1.8" fill="#1F2937" />
        <ellipse cx="24" cy="27.5" rx="2.3" ry="1.6" fill="#451A03" />
      </g>
    ),
  },
  {
    id: 'fox',
    bg: '#FFEDD5',
    render: () => (
      <g>
        <polygon points="12,10 20,18 11,24" fill="#EA580C" />
        <polygon points="36,10 28,18 37,24" fill="#EA580C" />
        <circle cx="24" cy="26" r="12" fill="#F97316" />
        <path d="M13 28 Q24 38 35 28 Q29 36 24 36 Q19 36 13 28Z" fill="#FFF7ED" />
        <circle cx="19.5" cy="24" r="1.8" fill="#1F2937" />
        <circle cx="28.5" cy="24" r="1.8" fill="#1F2937" />
        <circle cx="24" cy="30" r="2" fill="#1F2937" />
      </g>
    ),
  },
  {
    id: 'cat',
    bg: '#FCE7F3',
    render: () => (
      <g>
        <polygon points="13,11 20,19 12,23" fill="#EC4899" />
        <polygon points="35,11 28,19 36,23" fill="#EC4899" />
        <circle cx="24" cy="26" r="12" fill="#F472B6" />
        <circle cx="19.5" cy="24" r="1.8" fill="#1F2937" />
        <circle cx="28.5" cy="24" r="1.8" fill="#1F2937" />
        <polygon points="22.5,27 25.5,27 24,29" fill="#831843" />
        <path d="M21 31 Q24 33.5 27 31" stroke="#831843" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      </g>
    ),
  },
  {
    id: 'owl',
    bg: '#E0F2FE',
    render: () => (
      <g>
        <circle cx="24" cy="25" r="13" fill="#0369A1" />
        <circle cx="19" cy="23" r="5" fill="#FFFFFF" />
        <circle cx="29" cy="23" r="5" fill="#FFFFFF" />
        <circle cx="19" cy="23" r="2.2" fill="#0F172A" />
        <circle cx="29" cy="23" r="2.2" fill="#0F172A" />
        <polygon points="22,26 26,26 24,30" fill="#F59E0B" />
      </g>
    ),
  },
  {
    id: 'dino',
    bg: '#DCFCE7',
    render: () => (
      <g>
        <circle cx="24" cy="12" r="2.5" fill="#15803D" />
        <circle cx="18" cy="14" r="2.2" fill="#15803D" />
        <circle cx="30" cy="14" r="2.2" fill="#15803D" />
        <circle cx="24" cy="26" r="12" fill="#22C55E" />
        <circle cx="19.5" cy="24" r="1.8" fill="#052E16" />
        <circle cx="28.5" cy="24" r="1.8" fill="#052E16" />
        <path d="M19 30 Q24 34 29 30" stroke="#052E16" strokeWidth="1.8" fill="none" strokeLinecap="round" />
      </g>
    ),
  },
  {
    id: 'panda',
    bg: '#F1F5F9',
    render: () => (
      <g>
        <circle cx="14" cy="15" r="4.5" fill="#1E293B" />
        <circle cx="34" cy="15" r="4.5" fill="#1E293B" />
        <circle cx="24" cy="26" r="12.5" fill="#FFFFFF" stroke="#CBD5E1" strokeWidth="1.2" />
        <ellipse cx="19" cy="24" rx="3.4" ry="4" fill="#1E293B" />
        <ellipse cx="29" cy="24" rx="3.4" ry="4" fill="#1E293B" />
        <circle cx="19" cy="24" r="1.2" fill="#FFFFFF" />
        <circle cx="29" cy="24" r="1.2" fill="#FFFFFF" />
        <ellipse cx="24" cy="29" rx="2" ry="1.4" fill="#1E293B" />
      </g>
    ),
  },
  {
    id: 'bunny',
    bg: '#EDE9FE',
    render: () => (
      <g>
        <ellipse cx="18" cy="14" rx="3.4" ry="8" fill="#A78BFA" />
        <ellipse cx="30" cy="14" rx="3.4" ry="8" fill="#A78BFA" />
        <circle cx="24" cy="28" r="11.5" fill="#C4B5FD" />
        <circle cx="20" cy="26" r="1.7" fill="#1E1B4B" />
        <circle cx="28" cy="26" r="1.7" fill="#1E1B4B" />
        <circle cx="24" cy="29.5" r="1.6" fill="#EC4899" />
      </g>
    ),
  },
  {
    id: 'lion',
    bg: '#FEF3C7',
    render: () => (
      <g>
        <circle cx="24" cy="25" r="14.5" fill="#D97706" />
        <circle cx="24" cy="25" r="10.5" fill="#FBBF24" />
        <circle cx="20" cy="23.5" r="1.7" fill="#451A03" />
        <circle cx="28" cy="23.5" r="1.7" fill="#451A03" />
        <polygon points="22.5,26.5 25.5,26.5 24,28.5" fill="#78350F" />
        <path d="M21 30.5 Q24 32.5 27 30.5" stroke="#78350F" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      </g>
    ),
  },
  {
    id: 'koala',
    bg: '#E2E8F0',
    render: () => (
      <g>
        <circle cx="13" cy="21" r="5.5" fill="#94A3B8" />
        <circle cx="35" cy="21" r="5.5" fill="#94A3B8" />
        <circle cx="24" cy="26" r="12" fill="#CBD5E1" />
        <circle cx="19" cy="24.5" r="1.7" fill="#0F172A" />
        <circle cx="29" cy="24.5" r="1.7" fill="#0F172A" />
        <ellipse cx="24" cy="27.5" rx="2.6" ry="3.6" fill="#334155" />
      </g>
    ),
  },
  {
    id: 'rocket',
    bg: '#DBEAFE',
    render: () => (
      <g>
        <path d="M24 10 C30 16 31 25 29 32 L19 32 C17 25 18 16 24 10Z" fill="#0C3B56" />
        <circle cx="24" cy="22" r="3.5" fill="#38C9C9" />
        <polygon points="18,26 14,33 19,31" fill="#F97316" />
        <polygon points="30,26 34,33 29,31" fill="#F97316" />
        <polygon points="21,32 27,32 24,38" fill="#FBBF24" />
      </g>
    ),
  },
  {
    id: 'star',
    bg: '#FEF9C3',
    render: () => (
      <g>
        <polygon
          points="24,10 28,19 38,20 30.5,26.5 32.5,36 24,31 15.5,36 17.5,26.5 10,20 20,19"
          fill="#EAB308"
        />
        <circle cx="21" cy="23.5" r="1.5" fill="#422006" />
        <circle cx="27" cy="23.5" r="1.5" fill="#422006" />
        <path d="M21.5 27.5 Q24 29.5 26.5 27.5" stroke="#422006" strokeWidth="1.6" fill="none" strokeLinecap="round" />
      </g>
    ),
  },
  {
    id: 'sun',
    bg: '#FFEDD5',
    render: () => (
      <g>
        <circle cx="24" cy="24" r="10" fill="#F59E0B" />
        <circle cx="24" cy="24" r="7.5" fill="#FBBF24" />
        <circle cx="21.5" cy="23" r="1.4" fill="#451A03" />
        <circle cx="26.5" cy="23" r="1.4" fill="#451A03" />
        <path d="M21 26.5 Q24 29 27 26.5" stroke="#451A03" strokeWidth="1.5" fill="none" strokeLinecap="round" />
      </g>
    ),
  },
  {
    id: 'flower',
    bg: '#FCE7F3',
    render: () => (
      <g>
        <circle cx="24" cy="14" r="5" fill="#F472B6" />
        <circle cx="33" cy="21" r="5" fill="#F472B6" />
        <circle cx="30" cy="31" r="5" fill="#F472B6" />
        <circle cx="18" cy="31" r="5" fill="#F472B6" />
        <circle cx="15" cy="21" r="5" fill="#F472B6" />
        <circle cx="24" cy="24" r="6" fill="#FACC15" />
      </g>
    ),
  },
  {
    id: 'butterfly',
    bg: '#CCFBF1',
    render: () => (
      <g>
        <ellipse cx="17" cy="20" rx="7" ry="6" fill="#14B8A6" />
        <ellipse cx="31" cy="20" rx="7" ry="6" fill="#14B8A6" />
        <ellipse cx="18" cy="29" rx="5.5" ry="5" fill="#2DD4BF" />
        <ellipse cx="30" cy="29" rx="5.5" ry="5" fill="#2DD4BF" />
        <rect x="22.5" y="15" width="3" height="19" rx="1.5" fill="#0F172A" />
      </g>
    ),
  },
  {
    id: 'whale',
    bg: '#CFFAFE',
    render: () => (
      <g>
        <path d="M12 26 C12 18 20 15 28 16 C34 17 37 22 36 28 C34 32 29 33 22 33 C15 33 12 30 12 26Z" fill="#0284C7" />
        <path d="M16 28 Q24 32 33 28" stroke="#E0F2FE" strokeWidth="3" fill="none" strokeLinecap="round" />
        <circle cx="20" cy="23" r="1.7" fill="#082F49" />
      </g>
    ),
  },
  {
    id: 'robot',
    bg: '#E0E7FF',
    render: () => (
      <g>
        <line x1="24" y1="10" x2="24" y2="15" stroke="#4F46E5" strokeWidth="2.5" strokeLinecap="round" />
        <circle cx="24" cy="10" r="2.5" fill="#38C9C9" />
        <rect x="13" y="15" width="22" height="20" rx="5" fill="#4F46E5" />
        <circle cx="19" cy="23" r="2.3" fill="#A5F3FC" />
        <circle cx="29" cy="23" r="2.3" fill="#A5F3FC" />
        <rect x="18" y="29" width="12" height="2.6" rx="1.3" fill="#E0E7FF" />
      </g>
    ),
  },
];

export function getDefaultAvatarId(seed: string): string {
  let hash = 0;
  for (let i = 0; i < seed.length; i++) {
    hash = (hash * 31 + seed.charCodeAt(i)) >>> 0;
  }
  return AVATARS[hash % AVATARS.length].id;
}

export function AvatarIcon({
  avatarId,
  size = 40,
  className = '',
}: {
  avatarId?: string | null;
  size?: number;
  className?: string;
}) {
  const def = AVATARS.find((a) => a.id === avatarId) ?? AVATARS[0];
  return (
    <svg
      width={size}
      height={size}
      viewBox="0 0 48 48"
      className={`shrink-0 rounded-full ${className}`}
      aria-hidden="true"
    >
      <circle cx="24" cy="24" r="24" fill={def.bg} />
      {def.render()}
    </svg>
  );
}
