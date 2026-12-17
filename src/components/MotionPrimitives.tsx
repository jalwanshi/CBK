import { useEffect, useRef, useState, type ReactNode } from 'react';
import { m, useReducedMotion } from 'motion/react';
import { hasAnimatedOnce, markAnimatedOnce } from '../lib/motionOnce';

export function PageTransition({
  children,
  routeKey,
}: {
  children: ReactNode;
  routeKey?: string;
}) {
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
  const alreadyDoneRef = useRef(
    onceKey ? hasAnimatedOnce(`stagger:${onceKey}:${index}`) : false,
  );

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
  const hasAnimatedRef = useRef(
    animationKey ? hasAnimatedOnce(`num:${animationKey}`) : false,
  );
  const [display, setDisplay] = useState(value);

  useEffect(() => {
    // Only animate count-up once per visit; subsequent updates (filter/refetch/theme) update directly
    if (reduce || hasAnimatedRef.current || (typeof document !== 'undefined' && document.hidden)) {
      hasAnimatedRef.current = true;
      setDisplay(value);
      return;
    }

    hasAnimatedRef.current = true;
    if (animationKey) {
      markAnimatedOnce(`num:${animationKey}`);
    }

    const startVal = 0;
    const endVal = value;
    const duration = 300;
    const startTime = performance.now();
    let raf = 0;

    function tick(now: number) {
      if (typeof document !== 'undefined' && document.hidden) {
        setDisplay(endVal);
        return;
      }
      const p = Math.min(1, (now - startTime) / duration);
      const eased = 1 - Math.pow(1 - p, 3);
      setDisplay(startVal + (endVal - startVal) * eased);
      if (p < 1) {
        raf = requestAnimationFrame(tick);
      } else {
        setDisplay(endVal);
      }
    }

    raf = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(raf);
  }, [value, reduce, animationKey]);

  return <span className="tabular-nums">{format(display)}</span>;
}
