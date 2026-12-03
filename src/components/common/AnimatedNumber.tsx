'use client';
import { useEffect, useRef } from 'react';

const STIFFNESS = 170;
const DAMPING = 26;
const EPSILON = 0.01;

export interface AnimatedNumberProps {
  value: number;
  format: (value: number) => string;
  animate?: boolean;
  initialValue?: number;
  title?: string;
}

export function AnimatedNumber({
  value,
  format,
  animate = true,
  initialValue = 0,
  title,
}: AnimatedNumberProps) {
  const ref = useRef<HTMLDivElement>(null);
  const currentRef = useRef(animate ? initialValue : value);
  const velocityRef = useRef(0);
  const formatRef = useRef(format);
  formatRef.current = format;

  useEffect(() => {
    const el = ref.current;
    if (!el) return;

    if (!animate || typeof requestAnimationFrame === 'undefined') {
      currentRef.current = value;
      velocityRef.current = 0;
      el.textContent = formatRef.current(value);
      return;
    }

    let frameId = 0;
    let lastTime = performance.now();

    const step = (now: number) => {
      const dt = Math.min((now - lastTime) / 1000, 0.05);
      lastTime = now;

      const displacement = currentRef.current - value;
      const acceleration = -STIFFNESS * displacement - DAMPING * velocityRef.current;
      velocityRef.current += acceleration * dt;
      currentRef.current += velocityRef.current * dt;

      if (Math.abs(value - currentRef.current) <= EPSILON && Math.abs(velocityRef.current) <= EPSILON) {
        currentRef.current = value;
        velocityRef.current = 0;
        el.textContent = formatRef.current(value);
        return;
      }

      el.textContent = formatRef.current(currentRef.current);
      frameId = requestAnimationFrame(step);
    };

    frameId = requestAnimationFrame(step);

    return () => cancelAnimationFrame(frameId);
  }, [value, animate, format]);

  return (
    <div ref={ref} title={title}>
      {format(animate ? currentRef.current : value)}
    </div>
  );
}
