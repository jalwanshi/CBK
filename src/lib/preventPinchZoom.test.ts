import { describe, expect, it } from 'vitest';
import {
  installPinchZoomPrevention,
  type PinchEventTargetLike,
} from './preventPinchZoom';

function createFakeTarget() {
  const listeners = new Map<string, Set<EventListener>>();

  const target: PinchEventTargetLike = {
    addEventListener(type, listener) {
      if (typeof listener !== 'function') return;
      if (!listeners.has(type)) listeners.set(type, new Set());
      listeners.get(type)!.add(listener);
    },
    removeEventListener(type, listener) {
      if (typeof listener !== 'function') return;
      listeners.get(type)?.delete(listener);
    },
  };

  function dispatch(type: string, touchCount?: number) {
    let prevented = false;
    const event = {
      touches:
        touchCount !== undefined ? { length: touchCount } : undefined,
      preventDefault() {
        prevented = true;
      },
    } as unknown as Event;

    for (const fn of listeners.get(type) ?? []) {
      fn(event);
    }
    return prevented;
  }

  return { target, listeners, dispatch };
}

describe('installPinchZoomPrevention', () => {
  it('blocks multi-touch and Safari gesture events while allowing 1-finger touch', () => {
    const fake = createFakeTarget();
    const cleanup = installPinchZoomPrevention(fake.target);

    expect(fake.dispatch('touchstart', 1)).toBe(false);
    expect(fake.dispatch('touchmove', 1)).toBe(false);
    expect(fake.dispatch('touchstart', 2)).toBe(true);
    expect(fake.dispatch('touchmove', 2)).toBe(true);
    expect(fake.dispatch('gesturestart')).toBe(true);
    expect(fake.dispatch('gesturechange')).toBe(true);
    expect(fake.dispatch('gestureend')).toBe(true);

    cleanup();
    expect(fake.dispatch('touchstart', 2)).toBe(false);
    expect(fake.dispatch('gesturestart')).toBe(false);
  });
});

