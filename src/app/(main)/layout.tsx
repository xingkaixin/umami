import type { Metadata } from 'next';
import { Suspense } from 'react';
import { getAppConfig } from '@/lib/config';
import { App } from './App';

export const dynamic = 'force-dynamic';

export default function ({ children }) {
  return (
    <Suspense>
      <App initialConfig={getAppConfig()}>{children}</App>
    </Suspense>
  );
}

export const metadata: Metadata = {
  title: {
    template: '%s | Umami',
    default: 'Umami',
  },
};
