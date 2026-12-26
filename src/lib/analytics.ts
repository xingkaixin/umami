import { startOfMinute, subMinutes } from 'date-fns';
import { EVENT_COLUMNS, EVENT_TYPE, REALTIME_RANGE, SESSION_COLUMNS } from '@/lib/constants';
import { getCompareDate } from '@/lib/date';
import { addSearchFilter } from '@/lib/params';
import { getQueryFilters } from '@/lib/request';
import type { QueryFilters } from '@/lib/types';
import { getAllUserWebsitesIncludingTeamAccess, getUserWebsites } from '@/queries/drizzle/website';
import {
  getChannelExpandedMetrics,
  getChannelMetrics,
  getEventExpandedMetrics,
  getEventMetrics,
  getPageviewExpandedMetrics,
  getPageviewMetrics,
  getRealtimeData,
  getSessionExpandedMetrics,
  getSessionMetrics,
  getWebsiteEvents,
  getWebsiteStats,
} from '@/queries/sql';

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

export async function getStatsWithComparison(
  websiteId: string,
  filters: QueryFilters,
  compareTimezone = filters.timezone,
) {
  const { startDate, endDate } = getCompareDate(
    filters.compare ?? 'prev',
    filters.startDate,
    filters.endDate,
    new Date(),
    compareTimezone,
  );

  const [data, comparison] = await Promise.all([
    getWebsiteStats(websiteId, filters),
    getWebsiteStats(websiteId, {
      ...filters,
      startDate,
      endDate,
    }),
  ]);

  return { ...data, comparison };
}

export async function getMetricRows(
  websiteId: string,
  filters: QueryFilters,
  {
    type,
    limit,
    offset,
    search,
    expanded,
  }: {
    type: string;
    limit?: number;
    offset?: number;
    search?: string;
    expanded?: boolean;
  },
) {
  if (search) addSearchFilter(filters, type, search);

  const params = { type, limit, offset };
  if (SESSION_COLUMNS.includes(type)) {
    const query = expanded ? getSessionExpandedMetrics : getSessionMetrics;
    return query(websiteId, params, filters);
  }
  if (type === 'event') {
    const query = expanded ? getEventExpandedMetrics : getEventMetrics;
    return query(websiteId, params, { ...filters, eventType: EVENT_TYPE.customEvent });
  }
  if (EVENT_COLUMNS.includes(type)) {
    const query = expanded ? getPageviewExpandedMetrics : getPageviewMetrics;
    return query(websiteId, params, filters);
  }
  if (type === 'channel') {
    const query = expanded ? getChannelExpandedMetrics : getChannelMetrics;
    return query(websiteId, filters);
  }
  return null;
}
