import { keepPreviousData } from '@tanstack/react-query';
import { useWebsiteOverviewContext } from '@/components/hooks/context/WebsiteOverviewContext';
import type { ReactQueryOptions } from '@/lib/types';
import { useApi } from '../useApi';
import { useDateParameters } from '../useDateParameters';
import { useFilterParameters } from '../useFilterParameters';

export type WebsiteMetricsData = {
  x: string;
  y: number;
}[];

const OVERVIEW_TOP_TYPES = new Set(['path', 'referrer', 'browser']);

export function useWebsiteMetricsQuery(
  websiteId: string,
  params: { type: string; limit?: number; search?: string },
  options?: ReactQueryOptions<WebsiteMetricsData>,
) {
  const { get, useQuery } = useApi();
  const { startAt, endAt, timezone } = useDateParameters();
  const filters = useFilterParameters();
  const overview = useWebsiteOverviewContext();
  const hasExtraParams = Object.keys(params).some(
    key => key !== 'type' && key !== 'limit' && params[key] !== undefined,
  );
  const isOverviewMetric =
    !filters.search &&
    !hasExtraParams &&
    ((params.type === 'country' && !params.limit) ||
      (OVERVIEW_TOP_TYPES.has(params.type) && params.limit === 10));
  const managedByOverview = Boolean(
    overview && overview.websiteId === websiteId && isOverviewMetric,
  );
  const deferredByOverview = Boolean(managedByOverview && (overview.isFetching || overview.error));

  const result = useQuery<WebsiteMetricsData>({
    queryKey: [
      'websites:metrics',
      {
        websiteId,
        startAt,
        endAt,
        timezone,
        ...filters,
        ...params,
      },
    ],
    queryFn: async () =>
      get(`/websites/${websiteId}/metrics`, {
        startAt,
        endAt,
        timezone,
        ...filters,
        ...params,
      }),
    placeholderData: keepPreviousData,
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
