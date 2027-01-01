import type { PageResult } from '@/lib/types';
import { useApi } from '../useApi';
import { useDateParameters } from '../useDateParameters';

export function useSessionReplaysQuery(websiteId: string, sessionId: string, page = 1) {
  const { get, useQuery } = useApi();
  const { startAt, endAt, unit, timezone } = useDateParameters();

  return useQuery<PageResult<any>>({
    queryKey: ['session-replays', { websiteId, sessionId, startAt, endAt, unit, timezone, page }],
    queryFn: () => {
      return get(`/websites/${websiteId}/sessions/${sessionId}/replays`, {
        startAt,
        endAt,
        unit,
        timezone,
        page,
      });
    },
  });
}
