import { CategoryColor } from '../types/models';

export interface CategoryColorTokens {
  id: CategoryColor;
  swatch: string;
  surfaceBg: string;
  border: string;
  badgeBg: string;
  badgeText: string;
  accentBar: string;
}

export const CATEGORY_COLORS: Record<CategoryColor, CategoryColorTokens> = {
  blue: {
    id: 'blue',
    swatch: '#2563EB',
    surfaceBg: '#F4F8FF',
    border: '#BFDBFE',
    badgeBg: '#DBEAFE',
    badgeText: '#1E40AF',
    accentBar: '#3B82F6',
  },
  green: {
    id: 'green',
    swatch: '#16A34A',
    surfaceBg: '#F3FBF6',
    border: '#BBF7D0',
    badgeBg: '#DCFCE7',
    badgeText: '#166534',
    accentBar: '#22C55E',
  },
  orange: {
    id: 'orange',
    swatch: '#EA580C',
    surfaceBg: '#FFF8F3',
    border: '#FED7AA',
    badgeBg: '#FFEDD5',
    badgeText: '#9A3412',
    accentBar: '#F97316',
  },
  pink: {
    id: 'pink',
    swatch: '#DB2777',
    surfaceBg: '#FDF4F8',
    border: '#FBCFE8',
    badgeBg: '#FCE7F3',
    badgeText: '#9D174D',
    accentBar: '#EC4899',
  },
  purple: {
    id: 'purple',
    swatch: '#7C3AED',
    surfaceBg: '#F8F5FF',
    border: '#DDD6FE',
    badgeBg: '#EDE9FE',
    badgeText: '#5B21B6',
    accentBar: '#8B5CF6',
  },
  red: {
    id: 'red',
    swatch: '#DC2626',
    surfaceBg: '#FEF5F5',
    border: '#FECACA',
    badgeBg: '#FEE2E2',
    badgeText: '#991B1B',
    accentBar: '#EF4444',
  },
  teal: {
    id: 'teal',
    swatch: '#0D9488',
    surfaceBg: '#F2FBFB',
    border: '#99F6E4',
    badgeBg: '#CCFBF1',
    badgeText: '#115E59',
    accentBar: '#14B8A6',
  },
  yellow: {
    id: 'yellow',
    swatch: '#CA8A04',
    surfaceBg: '#FEFCE8',
    border: '#FDE68A',
    badgeBg: '#FEF3C7',
    badgeText: '#854D0E',
    accentBar: '#EAB308',
  },
};

export const CATEGORY_COLOR_LIST: CategoryColor[] = [
  'teal',
  'blue',
  'green',
  'orange',
  'pink',
  'purple',
  'red',
  'yellow',
];

export const CATEGORY_ICONS = [
  'home',
  'book-open',
  'sparkles',
  'heart',
  'utensils',
  'bed',
  'music',
  'dumbbell',
  'palette',
  'dog',
  'backpack',
  'sun',
] as const;

export type CategoryIconName = (typeof CATEGORY_ICONS)[number];
