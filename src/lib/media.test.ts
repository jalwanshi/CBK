import { describe, expect, it } from 'vitest';
import {
  buildMediaPath,
  formatKbLabel,
  MAX_MEDIA_BYTES,
  resolveTargetDimensions,
  TARGET_MEDIA_BYTES,
} from './media';

describe('media helpers', () => {
  it('places uploaded files inside the owner userId folder', () => {
    const logoPath = buildMediaPath('user-123', 'logo', 'webp', 1700000000000, 'abc123');
    const vehiclePath = buildMediaPath('user-123', 'vehicle', 'JPG', 1700000000001, 'xyz789');

    expect(logoPath).toBe('user-123/logo-1700000000000-abc123.webp');
    expect(vehiclePath).toBe('user-123/vehicle-1700000000001-xyz789.jpg');
    expect(logoPath.split('/')[0]).toBe('user-123');
  });

  it('scales image dimensions proportionally while preserving smaller images', () => {
    expect(resolveTargetDimensions(800, 600, 1280)).toEqual({ width: 800, height: 600 });
    expect(resolveTargetDimensions(2560, 1440, 1280)).toEqual({ width: 1280, height: 720 });
    expect(resolveTargetDimensions(1500, 3000, 1000)).toEqual({ width: 500, height: 1000 });
  });

  it('enforces compression limits strictly under 300 KB and formats KB labels', () => {
    expect(TARGET_MEDIA_BYTES).toBeLessThan(MAX_MEDIA_BYTES);
    expect(MAX_MEDIA_BYTES).toBe(307200);
    expect(formatKbLabel(153600)).toBe('150 KB');
  });
});

