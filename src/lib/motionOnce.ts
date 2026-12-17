const animatedKeys = new Set<string>();

/**
 * Tracks session-level one-time entrance keys (e.g. count-ups, chart draw, list stagger)
 * so refetching, filtering, window refocus, or theme toggles never replay entrance motion.
 */
export function hasAnimatedOnce(key: string): boolean {
  return animatedKeys.has(key);
}

export function markAnimatedOnce(key: string): void {
  animatedKeys.add(key);
}

export function resetAnimatedOnceForTests(): void {
  animatedKeys.clear();
}

