import React from 'react';

type ButtonVariant = 'primary' | 'secondary' | 'ghost' | 'danger' | 'teal';

interface ButtonProps extends React.ButtonHTMLAttributes<HTMLButtonElement> {
  variant?: ButtonVariant;
  size?: 'md' | 'lg';
  fullWidth?: boolean;
}

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[#0C3B56] text-white hover:bg-[#092e44] border border-[#0C3B56] disabled:opacity-50',
  teal:
    'bg-[#38C9C9] text-[#0C3B56] hover:bg-[#2bb8b8] border border-[#2bb8b8] font-semibold disabled:opacity-50',
  secondary:
    'bg-white text-[#0C3B56] hover:bg-[#EEF5F5] border border-[#DCE7E7] disabled:opacity-50',
  ghost:
    'bg-transparent text-[#0C3B56] hover:bg-[#EEF5F5] border border-transparent disabled:opacity-50',
  danger:
    'bg-[#FEE2E2] text-[#991B1B] hover:bg-[#FECACA] border border-[#FCA5A5] disabled:opacity-50',
};

export function Button({
  variant = 'primary',
  size = 'md',
  fullWidth = false,
  className = '',
  children,
  ...rest
}: ButtonProps) {
  const heightCls = size === 'lg' ? 'min-h-[48px] px-5' : 'min-h-[44px] px-4';
  const widthCls = fullWidth ? 'w-full' : '';
  return (
    <button
      className={`kd-btn inline-flex items-center justify-center gap-2 whitespace-nowrap ${heightCls} ${widthCls} ${VARIANT_CLASSES[variant]} ${className}`}
      {...rest}
    >
      {children}
    </button>
  );
}
