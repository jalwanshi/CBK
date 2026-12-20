import { usePreferences } from '../context/PreferencesContext';

export function BrandLogo({ className = 'h-8 w-auto' }: { className?: string }) {
  const { theme } = usePreferences();
  const src =
    theme === 'dark'
      ? '/brand/generated/logo-dark.png'
      : '/brand/generated/logo-light.png';

  return (
    <img
      src={src}
      alt="SafarBook"
      width={800}
      height={178}
      className={`max-w-full shrink-0 object-contain select-none ${className}`}
    />
  );
}

export function BrandIcon({ className = 'h-11 w-11' }: { className?: string }) {
  return (
    <img
      src="/brand/generated/icon-192.png"
      alt="SafarBook"
      width={192}
      height={192}
      className={`shrink-0 rounded-xl object-contain select-none ${className}`}
    />
  );
}
