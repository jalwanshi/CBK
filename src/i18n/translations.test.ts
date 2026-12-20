import { describe, expect, it } from 'vitest';
import { translations } from './translations';

function collectLeafEntries(
  value: unknown,
  prefix = '',
): Array<{ path: string; val: string }> {
  if (typeof value === 'string') {
    return [{ path: prefix, val: value }];
  }
  if (Array.isArray(value)) {
    return value.flatMap((item, idx) =>
      collectLeafEntries(item, `${prefix}[${idx}]`),
    );
  }
  if (value && typeof value === 'object') {
    return Object.entries(value as Record<string, unknown>)
      .sort(([a], [b]) => a.localeCompare(b))
      .flatMap(([k, v]) =>
        collectLeafEntries(v, prefix ? `${prefix}.${k}` : k),
      );
  }
  return [];
}

describe('i18n translations (English, Hindi & Hinglish)', () => {
  it('has matching non-empty keys across en, hi, and hinglish', () => {
    const enEntries = collectLeafEntries(translations.en);
    const hiEntries = collectLeafEntries(translations.hi);
    const hgEntries = collectLeafEntries(translations.hinglish);

    const enPaths = enEntries.map((e) => e.path);
    const hiPaths = hiEntries.map((e) => e.path);
    const hgPaths = hgEntries.map((e) => e.path);

    expect(hiPaths).toEqual(enPaths);
    expect(hgPaths).toEqual(enPaths);

    for (const entry of [...enEntries, ...hiEntries, ...hgEntries]) {
      expect(entry.val.trim().length, `Empty string at ${entry.path}`).toBeGreaterThan(0);
    }
  });

  it('uses Roman script across Hinglish copy (excluding the Hindi button label)', () => {
    const hgEntries = collectLeafEntries(translations.hinglish);
    const devanagari = /[\u0900-\u097F]/;
    for (const entry of hgEntries) {
      if (entry.path === 'controls.langHindi') continue;
      expect(
        devanagari.test(entry.val),
        `Unexpected Devanagari in Hinglish key ${entry.path}: ${entry.val}`,
      ).toBe(false);
    }
  });
});

