import { getDateSQL } from '@/db/dates';
import { parseFilters } from '@/db/filters';
import { type BoundRawQuery, rawQuery } from '@/db/query';
import type { QueryFilters } from '@/lib/types';

export async function getPageviewStats(websiteId: string, filters: QueryFilters) {
  const { timezone = 'utc', unit = 'day' } = filters;
  const { filterQuery, cohortQuery, excludeBounceQuery, joinSessionQuery, queryParams } =
    await parseFilters({
      ...filters,
      websiteId,
    });

  return rawQuery(
    `
    select
      ${getDateSQL('website_event.created_at', unit, timezone, queryParams)} x,
      count(*) y
    from website_event
    ${cohortQuery}
    ${excludeBounceQuery}
    ${joinSessionQuery}  
    where website_event.website_id = {{websiteId}}
      and website_event.created_at between {{startDate}} and {{endDate}}
      and website_event.event_type NOT IN (2, 5)
      ${filterQuery}
    group by 1
    order by 1
    `,
    queryParams,
  );
}

export async function buildPageviewAndSessionStatsQuery(
  websiteId: string,
  filters: QueryFilters,
): Promise<BoundRawQuery> {
  const { timezone = 'utc', unit = 'day' } = filters;
  const { filterQuery, cohortQuery, excludeBounceQuery, joinSessionQuery, queryParams } =
    await parseFilters({
      ...filters,
      websiteId,
    });

  return {
    sql: `
    select
      ${getDateSQL('website_event.created_at', unit, timezone, queryParams)} x,
      count(*) pageviews,
      count(distinct website_event.session_id) sessions
    from website_event
    ${cohortQuery}
    ${excludeBounceQuery}
    ${joinSessionQuery}
    where website_event.website_id = {{websiteId}}
      and website_event.created_at between {{startDate}} and {{endDate}}
      and website_event.event_type NOT IN (2, 5)
      ${filterQuery}
    group by 1
    order by 1
    `,
    params: queryParams,
  };
}

export function formatPageviewAndSessionStats(
  rows: { x: string; pageviews: number; sessions: number }[],
) {
  const pageviews: { x: string; y: number }[] = [];
  const sessions: { x: string; y: number }[] = [];

  for (const row of rows) {
    pageviews.push({ x: row.x, y: row.pageviews });
    sessions.push({ x: row.x, y: row.sessions });
  }

  return { pageviews, sessions };
}

export async function getPageviewAndSessionStats(websiteId: string, filters: QueryFilters) {
  const { sql, params } = await buildPageviewAndSessionStatsQuery(websiteId, filters);
  const rows = await rawQuery<{ x: string; pageviews: number; sessions: number }[]>(sql, params);
  return formatPageviewAndSessionStats(rows);
}
