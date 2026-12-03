import { useWebsiteOverviewContext } from '@/components/hooks/context/WebsiteOverviewContext';
import { useFilterParameters } from '@/components/hooks/useFilterParameters';
import { useApi } from '../useApi';
import { useDateParameters } from '../useDateParameters';
import { useModified } from '../useModified';

export function useWeeklyTrafficQuery(websiteId: string, params?: Record<string, string | number>) {
  const { get, useQuery } = useApi();
  const { modified } = useModified(`sessions`);
  const { startAt, endAt, timezone } = useDateParameters();
  const filters = useFilterParameters();
  const overview = useWebsiteOverviewContext();
  const managedByOverview = Boolean(overview && overview.websiteId === websiteId && !params);
  const deferredByOverview = Boolean(
    managedByOverview && (overview.isFetching || overview.error),
  );

  const result = useQuery({
    queryKey: [
      'sessions',
      { websiteId, modified, startAt, endAt, timezone, ...params, ...filters },
    ],
    queryFn: () => {
      return get(`/websites/${websiteId}/sessions/weekly`, {
        startAt,
        endAt,
        timezone,
        ...params,
        ...filters,
      });
    },
    enabled: Boolean(websiteId) && !deferredByOverview,
  });

  if (managedByOverview && overview.error && !result.data) {
    return { ...result, error: overview.error, isLoading: false, isFetching: false };
  }

  if (managedByOverview && overview.isFetching) {
    return { ...result, isLoading: !result.data || result.isLoading, isFetching: true };
  }

  return result;
}
