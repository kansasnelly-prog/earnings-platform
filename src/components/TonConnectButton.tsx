import React from 'react';
import { TonConnectButton as TonConnectButtonBase } from '@tonconnect/ui-react';
import { cn } from '../lib/utils';

type TonConnectButtonProps = {
  size?: 'sm' | 'md' | 'lg';
  variant?: 'default' | 'outline';
  className?: string;
  style?: React.CSSProperties;
};

const sizeClasses: Record<string, string> = {
  sm: 'h-8 px-3 text-xs',
  md: 'h-10 px-4 text-sm',
  lg: 'h-12 px-6 text-base',
};

const variantClasses: Record<string, string> = {
  default: '',
  outline: 'border border-border bg-transparent',
};

const TonConnectButton: React.FC<TonConnectButtonProps> = ({
  size = 'md',
  variant = 'default',
  className,
  style,
}) => {
  return (
    <TonConnectButtonBase
      className={cn(sizeClasses[size], variantClasses[variant], className)}
      style={style}
    />
  );
};

export default TonConnectButton;