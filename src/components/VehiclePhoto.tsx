import { useState } from 'react';
import { useSignedMediaUrls } from '../lib/useSignedMedia';
import { usePreferences } from '../context/PreferencesContext';
import { Icon } from './Icon';

interface PhotoProps {
  name?: string;
  url?: string | null;
  banner?: boolean;
}

// A model illustration is only relevant when the vehicle name matches.
function modelImage(name: string) {
  if (/\bertiga\b|अर्टिगा|एर्टिगा/i.test(name)) return '/brand/generated/hero-suv.webp';
  if (/\bswift\b|स्विफ्ट/i.test(name) && !/dzire|desire|डिजायर|डिज़ायर/i.test(name))
    return '/brand/generated/swift.webp';
  return null;
}

export function VehiclePhoto({ name = '', url, banner }: PhotoProps) {
  const { t } = usePreferences();
  const [failed, setFailed] = useState<string | null>(null);
  const [failedModel, setFailedModel] = useState<string | null>(null);
  const original = url && url !== failed ? url : null;
  const sample = modelImage(name);
  const src = original || (sample !== failedModel ? sample : null);

  return (
    <span className={banner ? 'vehicle-art vehicle-banner' : 'vehicle-art'}>
      {src ? (
        <>
          <img
            src={src}
            alt={original ? name : ''}
            loading={banner ? 'lazy' : 'eager'}
            onError={() => (original ? setFailed(original) : setFailedModel(sample))}
          />
          {banner && !original && <small>{t.vehicles.sampleImage}</small>}
        </>
      ) : (
        <Icon name="car" size={24} aria-hidden="true" />
      )}
    </span>
  );
}

export function BookingVehiclePhoto({
  vehicle,
}: {
  vehicle?: { name?: string; photo_path?: string | null } | null;
}) {
  const path = vehicle?.photo_path;
  const { signedUrls } = useSignedMediaUrls([path]);
  return <VehiclePhoto name={vehicle?.name} url={path ? signedUrls[path] : null} />;
}
