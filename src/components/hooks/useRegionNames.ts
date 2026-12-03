import { useEffect, useState } from 'react';
import { httpGet } from '@/lib/fetch';
import { useCountryNames } from './useCountryNames';

const EMPTY_REGIONS: Record<string, string> = {};
let cachedRegions: Record<string, string> | null = null;
let pendingRegions: Promise<Record<string, string>> | null = null;

function loadRegions(): Promise<Record<string, string>> {
  if (cachedRegions) {
    return Promise.resolve(cachedRegions);
  }

  if (!pendingRegions) {
    pendingRegions = httpGet(`${process.env.basePath || ''}/iso-3166-2.json`, {}, {}, 'default')
      .then(({ data }) => {
        cachedRegions = data || EMPTY_REGIONS;
        return cachedRegions;
      })
      .catch(() => {
        pendingRegions = null;
        return EMPTY_REGIONS;
      });
  }

  return pendingRegions;
}

export function useRegionNames(locale: string, enabled = true) {
  const { countryNames } = useCountryNames(locale);
  const [regions, setRegions] = useState<Record<string, string>>(cachedRegions || EMPTY_REGIONS);
  const [isLoaded, setIsLoaded] = useState(Boolean(cachedRegions));

  useEffect(() => {
    if (!enabled) {
      return;
    }

    if (cachedRegions) {
      if (regions !== cachedRegions) {
        setRegions(cachedRegions);
      }
      if (!isLoaded) {
        setIsLoaded(true);
      }
      return;
    }

    let cancelled = false;
    loadRegions().then(data => {
      if (!cancelled) {
        setRegions(data);
        setIsLoaded(true);
      }
    });

    return () => {
      cancelled = true;
    };
  }, [enabled]);

  const getRegionName = (regionCode: string, countryCode?: string) => {
    if (!countryCode) {
      return regions[regionCode];
    }

    if (!regionCode) {
      return null;
    }

    const region = regionCode?.includes('-') ? regionCode : `${countryCode}-${regionCode}`;

    return regions[region] ? `${regions[region]}, ${countryNames[countryCode]}` : region;
  };

  return { regionNames: regions, isLoaded, getRegionName };
}
