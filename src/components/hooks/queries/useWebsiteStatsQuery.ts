import type { UseQueryOptions } from '@tanstack/react-query';
import { useWebsiteOverviewContext } from '@/components/hooks/context/WebsiteOverviewContext';
import { useDateParameters } from '@/components/hooks/useDateParameters';
import { useApi } from '../useApi';
import { useFilterParameters } from '../useFilterParameters';

export interface WebsiteStatsData {
  pageviews: number;
  visitors: number;
  visits: number;
  bounces: number;
  totaltime: number;
  comparison: {
    pageviews: number;
    visitors: number;
    visits: number;
    bounces: number;
    totaltime: number;
  };
}

export function useWebsiteStatsQuery(
  { websiteId, compare }: { websiteId: string; compare?: string },
  options?: UseQueryOptions<WebsiteStatsData, Error, WebsiteStatsData>,
) {
  const { get, useQuery } = useApi();
  const { startAt, endAt, timezone } = useDateParameters();
  const filters = useFilterParameters();
  const overview = useWebsiteOverviewContext();
  const managedByOverview = Boolean(overview && overview.websiteId === websiteId && !compare);
  const deferredByOverview = Boolean(managedByOverview && (overview.isFetching || overview.error));

  const result = useQuery<WebsiteStatsData>({
    queryKey: ['websites:stats', { websiteId, compare, startAt, endAt, timezone, ...filters }],
    queryFn: () =>
      get(`/websites/${websiteId}/stats`, {
        compare,
        startAt,
        endAt,
        compareTimezone: timezone,
        ...filters,
      }),
    ...options,
    enabled: (options?.enabled ?? Boolean(websiteId)) && !deferredByOverview,
  });

  if (managedByOverview && overview.error && !result.data) {
    return { ...result, error: overview.error, isLoading: false, isFetching: false };
  }

  if (managedByOverview && overview.isFetching) {
    return { ...result, isLoading: !result.data || result.isLoading, isFetching: true };
  }

  return result;
}
