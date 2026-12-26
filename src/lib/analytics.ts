import { startOfMinute, subMinutes } from 'date-fns';
import { REALTIME_RANGE } from '@/lib/constants';
import { getQueryFilters } from '@/lib/request';
import type { QueryFilters } from '@/lib/types';
import { getAllUserWebsitesIncludingTeamAccess, getUserWebsites } from '@/queries/drizzle/website';
import { getRealtimeData, getWebsiteEvents } from '@/queries/sql';

export async function getAnalyticsWebsites(
  userId: string,
  includeTeams: boolean,
  filters: QueryFilters,
) {
  const list = includeTeams ? getAllUserWebsitesIncludingTeamAccess : getUserWebsites;
  const { data, count, page, pageSize } = await list(userId, filters);
  return {
    data: data.map(({ id, name, domain, teamId }) => ({ id, name, domain, teamId })),
    count,
    page,
    pageSize,
  };
}

export async function getAnalyticsEvents(websiteId: string, filters: QueryFilters) {
  const { data, count, page, pageSize } = await getWebsiteEvents(websiteId, filters);
  return {
    data: data.map(row => ({
      id: row.id,
      createdAt: row.createdAt,
      urlPath: row.urlPath,
      urlQuery: row.urlQuery,
      referrerDomain: row.referrerDomain,
      country: row.country,
      device: row.device,
      browser: row.browser,
      eventType: row.eventType,
      eventName: row.eventName,
    })),
    count,
    page,
    pageSize,
  };
}

export async function getRealtime(websiteId: string, query: Record<string, unknown>) {
  const now = new Date();
  const filters = await getQueryFilters(
    { ...query, startAt: +subMinutes(startOfMinute(now), REALTIME_RANGE), endAt: +now },
    websiteId,
  );
  return getRealtimeData(websiteId, filters);
}

export async function getAnalyticsRealtime(websiteId: string, query: Record<string, unknown>) {
  const { countries, referrers, urls, totals, timestamp } = await getRealtime(websiteId, query);
  return { countries, referrers, urls, totals, timestamp };
}
