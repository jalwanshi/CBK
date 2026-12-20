import type { LucideProps } from 'lucide-react';
import { ICON_MAP, type IconName } from '../lib/iconMap';

export interface IconProps extends Omit<LucideProps, 'name'> {
  name: IconName;
  size?: 16 | 18 | 20 | 24;
}

export function Icon({
  name,
  size = 20,
  strokeWidth = 1.9,
  className = '',
  ...props
}: IconProps) {
  const LucideComponent = ICON_MAP[name];
  return (
    <LucideComponent
      size={size}
      strokeWidth={strokeWidth}
      aria-hidden="true"
      className={`pointer-events-none shrink-0 ${className}`.trim()}
      {...props}
    />
  );
}
