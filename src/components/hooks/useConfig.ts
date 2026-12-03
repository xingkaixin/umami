import { useEffect } from 'react';
import { useApi } from '@/components/hooks/useApi';
import type { AppConfig } from '@/lib/config';
import { setConfig, useApp } from '@/store/app';

export type Config = AppConfig;

export function useConfig(initialConfig?: Config): Config {
  const config = useApp(state => state.config);
  const { get } = useApi();

  useEffect(() => {
    if (!config) {
      if (initialConfig) {
        setConfig(initialConfig);
      } else {
        get('/config').then(setConfig);
      }
    }
  }, [config, initialConfig, get]);

  return config ?? initialConfig;
}
