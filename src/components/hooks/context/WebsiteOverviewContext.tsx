'use client';
import { useQueryClient } from '@tanstack/react-query';
import { createContext, type ReactNode, useContext, useMemo } from 'react';
import { useApi } from '../useApi';
import { useDateParameters } from '../useDateParameters';
import { useFilterParameters } from '../useFilterParameters';
import { useModified } from '../useModified';

interface WebsiteOverviewContextValue {
  websiteId: string;
  isFetching: boolean;
  error: Error | null;
}

const WebsiteOverviewContext = createContext<WebsiteOverviewContextValue | null>(null);

export function useWebsiteOverviewContext() {
  return useContext(WebsiteOverviewContext);
}

export function WebsiteOverviewProvider({
  websiteId,
  children,
}: {
  websiteId: string;
  children: ReactNode;
}) {
  const { get, useQuery } = useApi();
  const queryClient = useQueryClient();
  const { modified } = useModified('sessions');
  const { startAt, endAt, unit, timezone } = useDateParameters();
  const filters = useFilterParameters();
  const { search, ...overviewFilters } = filters;

  const { isFetching, error } = useQuery({
    queryKey: [
      'websites:overview',
      { websiteId, modified, startAt, endAt, unit, timezone, ...overviewFilters },
    ],
    queryFn: async () => {
      const data = await get(`/websites/${websiteId}/overview`, {
        startAt,
        endAt,
        unit,
        timezone,
        ...overviewFilters,
      });

      queryClient.setQueryData(
        ['websites:stats', { websiteId, compare: undefined, startAt, endAt, timezone, ...filters }],
        data.stats,
      );
      queryClient.setQueryData(
        [
          'websites:pageviews',
          { websiteId, compare: undefined, startAt, endAt, unit, timezone, ...filters },
        ],
        data.pageviews,
      );
      queryClient.setQueryData(
        ['sessions', { websiteId, modified, startAt, endAt, timezone, ...filters }],
        data.weekly,
      );

      // Only hydrate metrics cache when no URL search term is active; /metrics applies search per type.
      if (!search) {
        queryClient.setQueryData(
          [
            'websites:metrics',
            { websiteId, startAt, endAt, timezone, ...filters, type: 'path', limit: 10 },
          ],
          data.metrics.path,
        );
        queryClient.setQueryData(
          [
            'websites:metrics',
            { websiteId, startAt, endAt, timezone, ...filters, type: 'referrer', limit: 10 },
          ],
          data.metrics.referrer,
        );
        queryClient.setQueryData(
          [
            'websites:metrics',
            { websiteId, startAt, endAt, timezone, ...filters, type: 'browser', limit: 10 },
          ],
          data.metrics.browser,
        );
        queryClient.setQueryData(
          [
            'websites:metrics',
            { websiteId, startAt, endAt, timezone, ...filters, type: 'country' },
          ],
          data.metrics.country,
        );
      }

      return data;
    },
    enabled: Boolean(websiteId),
  });

  const value = useMemo(
    () => ({ websiteId, isFetching, error: (error as Error) ?? null }),
    [websiteId, isFetching, error],
  );

  return (
    <WebsiteOverviewContext.Provider value={value}>{children}</WebsiteOverviewContext.Provider>
  );
}
