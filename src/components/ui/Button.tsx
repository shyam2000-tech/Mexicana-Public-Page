import type { ButtonHTMLAttributes, ReactNode } from 'react';
import { Link } from '@/src/lib/router';

type ButtonVariant = 'primary' | 'secondary' | 'ghost';
type ButtonSize = 'sm' | 'md';

interface BaseProps {
  variant?: ButtonVariant;
  size?: ButtonSize;
  children: ReactNode;
  className?: string;
}

type LinkButtonProps = BaseProps & {
  to: string;
  onClick?: () => void;
};

type NativeButtonProps = BaseProps &
  ButtonHTMLAttributes<HTMLButtonElement> & {
    to?: undefined;
  };

export type ButtonProps = LinkButtonProps | NativeButtonProps;

const VARIANT_CLASSES: Record<ButtonVariant, string> = {
  primary:
    'bg-[#E64C36] text-[#F5F3EC] hover:bg-[#F05A45] active:scale-[0.98] border border-transparent',
  secondary:
    'bg-[#181818]/80 text-[#F5F3EC] hover:bg-[#242424] active:scale-[0.98] border border-[#292929] hover:border-[#3D3D3D]',
  ghost:
    'bg-transparent text-[#A3A3A3] hover:text-[#F5F3EC] border border-transparent',
};

const SIZE_CLASSES: Record<ButtonSize, string> = {
  sm: 'min-h-[40px] px-4 py-2 text-[13px] font-medium gap-1.5',
  md: 'min-h-[44px] px-5 py-2.5 text-sm font-medium gap-2',
};

function isLinkButtonProps(props: ButtonProps): props is LinkButtonProps {
  return typeof (props as LinkButtonProps).to === 'string';
}

export function Button(props: ButtonProps) {
  const { variant = 'primary', size = 'md', children, className = '' } = props;

  const classes = [
    'inline-flex items-center justify-center rounded-md transition-all duration-150 ease-out whitespace-nowrap shrink-0 cursor-pointer select-none',
    VARIANT_CLASSES[variant],
    SIZE_CLASSES[size],
    className,
  ].join(' ');

  if (isLinkButtonProps(props)) {
    const linkClick = props.onClick;
    return (
      <Link
        to={props.to}
        onClick={linkClick ? () => linkClick() : undefined}
        className={classes}
      >
        {children}
      </Link>
    );
  }

  const { variant: _v, size: _s, className: _c, children: _ch, to: _to, ...rest } = props;
  return (
    <button type={rest.type ?? 'button'} className={classes} {...rest}>
      {children}
    </button>
  );
}
