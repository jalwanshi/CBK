export interface PinchEventTargetLike {
  addEventListener: (
    type: string,
    listener: EventListenerOrEventListenerObject,
    options?: AddEventListenerOptions | boolean,
  ) => void;
  removeEventListener: (type: string, listener: EventListenerOrEventListenerObject) => void;
}

/**
 * Prevents iOS Safari / WebKit two-finger pinch-zoom gestures while leaving
 * single-finger scrolling, tapping, and form interactions untouched.
 */
export function installPinchZoomPrevention(target?: PinchEventTargetLike): () => void {
  const host: PinchEventTargetLike | undefined =
    target ?? (typeof document !== 'undefined' ? document : undefined);
  if (!host) return () => {};

  const preventGesture: EventListener = (e) => {
    if (e.cancelable !== false) e.preventDefault();
  };

  const preventMultiTouch: EventListener = (e) => {
    const touchEvent = e as TouchEvent;
    if (
      typeof Element !== 'undefined' &&
      e.target instanceof Element &&
      e.target.closest('input,select,textarea,[contenteditable=true],.sb-geo-map')
    )
      return;
    if (touchEvent.touches && touchEvent.touches.length === 2) {
      if (e.cancelable !== false) e.preventDefault();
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
