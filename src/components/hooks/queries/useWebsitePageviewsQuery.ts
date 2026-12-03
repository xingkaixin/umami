import { useWebsiteOverviewContext } from '@/components/hooks/context/WebsiteOverviewContext';
import type { ReactQueryOptions } from '@/lib/types';
import { useApi } from '../useApi';
import { useDateParameters } from '../useDateParameters';
import { useFilterParameters } from '../useFilterParameters';

export interface WebsitePageviewsData {
  pageviews: { x: string; y: number }[];
  sessions: { x: string; y: number }[];
}

export function useWebsitePageviewsQuery(
  { websiteId, compare }: { websiteId: string; compare?: string },
  options?: ReactQueryOptions<WebsitePageviewsData>,
) {
  const { get, useQuery } = useApi();
  const { startAt, endAt, unit, timezone } = useDateParameters();
  const queryParams = useFilterParameters();
  const overview = useWebsiteOverviewContext();
  const managedByOverview = Boolean(overview && overview.websiteId === websiteId && !compare);
  const deferredByOverview = Boolean(
    managedByOverview && (overview.isFetching || overview.error),
  );

  const result = useQuery<WebsitePageviewsData>({
    queryKey: [
      'websites:pageviews',
      { websiteId, compare, startAt, endAt, unit, timezone, ...queryParams },
    ],
    queryFn: () =>
      get(`/websites/${websiteId}/pageviews`, {
        compare,
        startAt,
        endAt,
        unit,
        timezone,
        ...queryParams,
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
