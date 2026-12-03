import { createContext, useContext, useEffect } from 'react';
import { useApi } from '@/components/hooks/useApi';
import type { AppConfig } from '@/lib/config';
import { setConfig, useApp } from '@/store/app';

export type Config = AppConfig;

export const ConfigContext = createContext<Config | null>(null);

export function useConfig(initialConfig?: Config): Config {
  const contextConfig = useContext(ConfigContext);
  const storeConfig = useApp(state => state.config);
  const { get } = useApi();
  const config = storeConfig ?? contextConfig ?? initialConfig;

  useEffect(() => {
    if (!storeConfig && !useApp.getState().config) {
      if (config) {
        setConfig(config);
      } else {
        get('/config').then(setConfig);
      }
    }
  }, [storeConfig, config, get]);

  return config;
}
