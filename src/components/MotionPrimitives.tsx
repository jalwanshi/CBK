import { useEffect, useRef, useState, type ReactNode } from 'react';
import { m, useReducedMotion } from 'motion/react';
import { hasAnimatedOnce, markAnimatedOnce } from '../lib/motionOnce';

export function PageTransition({ children, routeKey }: { children: ReactNode; routeKey?: string }) {
  return (
    <div
      key={routeKey}
      className="page-enter flex min-w-0 flex-1 flex-col print:block print:transform-none print:opacity-100"
    >
      {children}
    </div>
  );
}

export function StaggerItem({
  index,
  children,
  className = '',
  onceKey,
}: {
  index: number;
  children: ReactNode;
  className?: string;
  onceKey?: string;
}) {
  const reduce = useReducedMotion();
  const alreadyDoneRef = useRef(onceKey ? hasAnimatedOnce(`stagger:${onceKey}:${index}`) : false);

  useEffect(() => {
    if (onceKey && !alreadyDoneRef.current) {
      markAnimatedOnce(`stagger:${onceKey}:${index}`);
    }
  }, [onceKey, index]);

  if (reduce || index >= 8 || alreadyDoneRef.current) {
    return <div className={className}>{children}</div>;
  }

  return (
    <m.div
      initial={{ opacity: 0, y: 8 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{
        duration: 0.22,
        delay: Math.min(index, 7) * 0.032,
        ease: [0.22, 1, 0.36, 1],
      }}
      onAnimationComplete={() => {
        alreadyDoneRef.current = true;
      }}
      className={className}
    >
      {children}
    </m.div>
  );
}

export function AnimatedNumber({
  value,
  format,
  animationKey,
}: {
  value: number;
  format: (n: number) => string;
  animationKey?: string;
}) {
  const reduce = useReducedMotion();
  const key = animationKey && `num:${animationKey}`;
  const [display, setDisplay] = useState(() =>
    reduce || document.hidden || (key && hasAnimatedOnce(key)) ? value : 0,
  );
  const started = useRef(false);

  useEffect(() => {
    if (reduce || document.hidden || !value || started.current || (key && hasAnimatedOnce(key))) {
      setDisplay(value);
      return;
    }

    // Mark on the first frame. StrictMode can cancel an effect before it paints.
    let start: number | undefined;
    let frame = requestAnimationFrame(tick);
    function tick(now: number) {
      if (start === undefined) {
        start = now;
        started.current = true;
        if (key) markAnimatedOnce(key);
      }
      const progress = Math.min(1, (now - start) / 300);
      if (document.hidden || progress === 1) {
        setDisplay(value);
        return;
      }
      setDisplay(Math.trunc(value * (1 - (1 - progress) ** 3)));
      frame = requestAnimationFrame(tick);
    }
    return () => cancelAnimationFrame(frame);
  }, [value, reduce, key]);

  return (
    <>
      <span className="sr-only">{format(value)}</span>
      <span className="tabular-nums" aria-hidden="true">
        {format(display)}
      </span>
    </>
  );
}
