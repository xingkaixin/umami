'use client';
import { lazy, Suspense } from 'react';
import type { WorldMapProps } from './WorldMapCanvas';

export type { WorldMapProps };

const WorldMapCanvas = lazy(() => import('./WorldMapCanvas'));

export function WorldMap(props: WorldMapProps) {
  return (
    <Suspense fallback={null}>
      <WorldMapCanvas {...props} />
    </Suspense>
  );
}
