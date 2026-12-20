import { describe, expect, it } from 'vitest';
import {
  dismissNotificationPrompt,
  isNotificationPromptDismissed,
  markDailyAlertSent,
  shouldSendDailyAlert,
  type StorageLike,
} from './notifications';

function createMemoryStorage(): StorageLike {
  const map = new Map<string, string>();
  return {
    getItem: (key) => map.get(key) ?? null,
    setItem: (key, value) => {
      map.set(key, value);
    },
  };
}

describe('notifications daily dedupe and dismissal helpers', () => {
  it('sends each reminder tag once per day and resets on next date', () => {
    const storage = createMemoryStorage();
    expect(shouldSendDailyAlert('today_trips', '2026-12-15', storage)).toBe(
      true,
    );
    markDailyAlertSent('today_trips', '2026-12-15', storage);
    expect(shouldSendDailyAlert('today_trips', '2026-12-15', storage)).toBe(
      false,
    );
    // Different tag on same day is still allowed
    expect(shouldSendDailyAlert('overdue_bills', '2026-12-15', storage)).toBe(
      true,
    );
    // Next day resets
    expect(shouldSendDailyAlert('today_trips', '2026-12-16', storage)).toBe(
      true,
    );
  });

  it('persists prompt dismissal cleanly', () => {
    const storage = createMemoryStorage();
    expect(isNotificationPromptDismissed(storage)).toBe(false);
    dismissNotificationPrompt(storage);
    expect(isNotificationPromptDismissed(storage)).toBe(true);
  });
});

