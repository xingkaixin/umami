import { rawBatchQuery } from '@/db/query';
import { getCompareDate } from '@/lib/date';
import type { QueryFilters } from '@/lib/types';
import { buildWebsiteStatsQuery } from './getWebsiteStats';
import { buildWeeklyTrafficQuery, formatWeeklyTrafficResults } from './getWeeklyTraffic';
import { buildPageviewMetricsQuery } from './pageviews/getPageviewMetrics';
import {
  buildPageviewAndSessionStatsQuery,
  formatPageviewAndSessionStats,
} from './pageviews/getPageviewStats';
import { buildSessionMetricsQuery } from './sessions/getSessionMetrics';

const EMPTY_STATS = {
  pageviews: 0,
  visitors: 0,
  visits: 0,
  bounces: 0,
  totaltime: 0,
};

export async function getWebsiteOverview(websiteId: string, filters: QueryFilters) {
  const { startDate, endDate } = filters;
  const isEmptyRange =
    !startDate ||
    !endDate ||
    !Number.isFinite(+startDate) ||
    !Number.isFinite(+endDate) ||
    +startDate > +endDate;

  if (isEmptyRange) {
    return {
      stats: {
        ...EMPTY_STATS,
        comparison: { ...EMPTY_STATS },
      },
      pageviews: { pageviews: [], sessions: [] },
      weekly: formatWeeklyTrafficResults([]),
      metrics: {
        path: [],
        referrer: [],
        browser: [],
        country: [],
      },
    };
  }

  // Standalone /stats and /metrics do not receive the dashboard timezone, so date-typed
  // property filters use UTC there; match that exact semantics here for cache parity.
  const utcFilters: QueryFilters = { ...filters, timezone: undefined };

  const { startDate: compareStartDate, endDate: compareEndDate } = getCompareDate(
    filters.compare ?? 'prev',
    startDate,
    endDate,
    new Date(),
  );
  const hasCompareRange =
    Boolean(compareStartDate && compareEndDate) && +compareStartDate <= +compareEndDate;

  const [
    statsQuery,
    comparisonQuery,
    pageviewQuery,
    weeklyQuery,
    pathQuery,
    referrerQuery,
    browserQuery,
    countryQuery,
  ] = await Promise.all([
    buildWebsiteStatsQuery(websiteId, utcFilters),
    hasCompareRange
      ? buildWebsiteStatsQuery(websiteId, {
          ...utcFilters,
          startDate: compareStartDate,
          endDate: compareEndDate,
        })
      : null,
    buildPageviewAndSessionStatsQuery(websiteId, filters),
    buildWeeklyTrafficQuery(websiteId, filters),
    buildPageviewMetricsQuery(websiteId, { type: 'path', limit: 10 }, utcFilters),
    buildPageviewMetricsQuery(websiteId, { type: 'referrer', limit: 10 }, utcFilters),
    buildSessionMetricsQuery(websiteId, { type: 'browser', limit: 10 }, utcFilters),
    buildSessionMetricsQuery(websiteId, { type: 'country' }, utcFilters),
  ]);

  const batchQueries = [
    statsQuery,
    ...(comparisonQuery ? [comparisonQuery] : []),
    pageviewQuery,
    weeklyQuery,
    pathQuery,
    referrerQuery,
    browserQuery,
    countryQuery,
  ];

  const results = await rawBatchQuery(batchQueries);
  let i = 0;
  const statsRows = results[i++];
  const comparisonRows = comparisonQuery ? results[i++] : [EMPTY_STATS];
  const pageviewRows = results[i++];
  const weeklyRows = results[i++];
  const path = results[i++];
  const referrer = results[i++];
  const browser = results[i++];
  const country = results[i++];

  return {
    stats: {
      ...statsRows?.[0],
      comparison: comparisonRows?.[0],
    },
    pageviews: formatPageviewAndSessionStats(pageviewRows),
    weekly: formatWeeklyTrafficResults(weeklyRows),
    metrics: {
      path,
      referrer,
      browser,
      country,
    },
  };
}
