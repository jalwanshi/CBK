export interface PinchEventTargetLike {
  addEventListener: (
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: AddEventListenerOptions | boolean,
  ) => void;
  removeEventListener: (
    type: string,
    listener: EventListenerOrEventListenerObject,
  ) => void;
}

/**
 * Prevents iOS Safari / WebKit two-finger pinch-zoom gestures while leaving
 * single-finger scrolling, tapping, and form interactions untouched.
 */
export function installPinchZoomPrevention(
  target?: PinchEventTargetLike,
): () => void {
  const host: PinchEventTargetLike | undefined =
    target ?? (typeof document !== 'undefined' ? document : undefined);
  if (!host) return () => {};

  const preventGesture: EventListener = (e) => {
    e.preventDefault();
  };

  const preventMultiTouch: EventListener = (e) => {
    const touchEvent = e as TouchEvent;
    if (touchEvent.touches && touchEvent.touches.length > 1) {
      e.preventDefault();
    }
  };

  host.addEventListener('gesturestart', preventGesture, { passive: false });
  host.addEventListener('gesturechange', preventGesture, { passive: false });
  host.addEventListener('gestureend', preventGesture, { passive: false });
  host.addEventListener('touchstart', preventMultiTouch, { passive: false });
  host.addEventListener('touchmove', preventMultiTouch, { passive: false });

  return () => {
    host.removeEventListener('gesturestart', preventGesture);
    host.removeEventListener('gesturechange', preventGesture);
    host.removeEventListener('gestureend', preventGesture);
    host.removeEventListener('touchstart', preventMultiTouch);
    host.removeEventListener('touchmove', preventMultiTouch);
  };
}
