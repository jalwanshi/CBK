import type { LucideProps } from 'lucide-react';
import type { SVGProps } from 'react';
import { Icon } from './Icon';

type SvgProps = Omit<LucideProps, 'name' | 'size'>;

export function HomeIcon({ className = 'h-6 w-6', ...props }: SvgProps) {
  return <Icon name="home" size={24} className={className} {...props} />;
}

export function CalendarIcon({ className = 'h-6 w-6', ...props }: SvgProps) {
  return <Icon name="calendar" size={24} className={className} {...props} />;
}

export function BookingsIcon({ className = 'h-6 w-6', ...props }: SvgProps) {
  return <Icon name="bookings" size={24} className={className} {...props} />;
}

export function BillsIcon({ className = 'h-6 w-6', ...props }: SvgProps) {
  return <Icon name="bills" size={24} className={className} {...props} />;
}

export function MoreIcon({ className = 'h-6 w-6', ...props }: SvgProps) {
  return <Icon name="more" size={24} className={className} {...props} />;
}

export function SunIcon({ className = 'h-5 w-5', ...props }: SvgProps) {
  return <Icon name="sun" size={20} className={className} {...props} />;
}

export function MoonIcon({ className = 'h-5 w-5', ...props }: SvgProps) {
  return <Icon name="moon" size={20} className={className} {...props} />;
}

export function MonitorIcon({ className = 'h-5 w-5', ...props }: SvgProps) {
  return <Icon name="monitor" size={20} className={className} {...props} />;
}

export function LanguageIcon({ className = 'h-5 w-5', ...props }: SvgProps) {
  return <Icon name="language" size={20} className={className} {...props} />;
}

export function CarIcon({ className = 'h-6 w-6', ...props }: SvgProps) {
  return <Icon name="car" size={24} className={className} {...props} />;
}

export function UsersIcon({ className = 'h-6 w-6', ...props }: SvgProps) {
  return <Icon name="users" size={24} className={className} {...props} />;
}

export function UserIcon({ className = 'h-6 w-6', ...props }: SvgProps) {
  return <Icon name="user" size={24} className={className} {...props} />;
}

export function LogoutIcon({ className = 'h-5 w-5', ...props }: SvgProps) {
  return <Icon name="logout" size={20} className={className} {...props} />;
}

export function PlusIcon({ className = 'h-5 w-5', ...props }: SvgProps) {
  return <Icon name="plus" size={20} className={className} {...props} />;
}

export function ArrowLeftIcon({ className = 'h-5 w-5', ...props }: SvgProps) {
  return <Icon name="arrowLeft" size={20} className={className} {...props} />;
}

export function SearchIcon({ className = 'h-5 w-5', ...props }: SvgProps) {
  return <Icon name="search" size={20} className={className} {...props} />;
}

export function PhoneIcon({ className = 'h-5 w-5', ...props }: SvgProps) {
  return <Icon name="phone" size={20} className={className} {...props} />;
}

export function RouteIcon({ className = 'h-6 w-6', ...props }: SvgProps) {
  return <Icon name="route" size={24} className={className} {...props} />;
}

export function ChevronRightIcon({ className = 'h-5 w-5', ...props }: SvgProps) {
  return <Icon name="chevronRight" size={20} className={className} {...props} />;
}

export function WalletIcon({ className = 'h-5 w-5', ...props }: SvgProps) {
  return <Icon name="wallet" size={20} className={className} {...props} />;
}

export function SettingsIcon({ className = 'h-5 w-5', ...props }: SvgProps) {
  return <Icon name="settings" size={20} className={className} {...props} />;
}

/** Official 4-color Google "G" mark required for Sign in with Google button */
export function GoogleIcon({ className = 'h-5 w-5', ...props }: SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true" {...props}>
      <path
        fill="#4285F4"
        d="M23.49 12.27c0-.79-.07-1.54-.21-2.27H12v4.51h6.47a5.53 5.53 0 0 1-2.4 3.63v3.02h3.88c2.27-2.09 3.54-5.17 3.54-8.89Z"
      />
      <path
        fill="#34A853"
        d="M12 24c3.24 0 5.96-1.07 7.95-2.91l-3.88-3.02c-1.08.72-2.46 1.15-4.07 1.15-3.12 0-5.77-2.11-6.72-4.95H1.27v3.11A12 12 0 0 0 12 24Z"
      />
      <path
        fill="#FBBC05"
        d="M5.28 14.27A7.2 7.2 0 0 1 4.9 12c0-.79.14-1.56.38-2.27V6.62H1.27A12 12 0 0 0 0 12c0 1.94.46 3.77 1.27 5.38l4.01-3.11Z"
      />
      <path
        fill="#EA4335"
        d="M12 4.78c1.76 0 3.35.61 4.59 1.8l3.44-3.44C17.95 1.19 15.23 0 12 0A12 12 0 0 0 1.27 6.62l4.01 3.11c.95-2.84 3.6-4.95 6.72-4.95Z"
      />
    </svg>
  );
}
