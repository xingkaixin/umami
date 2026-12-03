'use client';
import { lazy, Suspense } from 'react';
import type { ChartProps } from './ChartCanvas';

export type { ChartProps };

const ChartCanvas = lazy(() => import('./ChartCanvas'));

export function Chart(props: ChartProps) {
  return (
    <Suspense fallback={null}>
      <ChartCanvas {...props} />
    </Suspense>
  );
}
