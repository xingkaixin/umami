import { getDateWeeklySQL } from '@/db/dates';
import { parseFilters } from '@/db/filters';
import { type BoundRawQuery, rawQuery } from '@/db/query';
import type { QueryFilters } from '@/lib/types';

export async function buildWeeklyTrafficQuery(
  websiteId: string,
  filters: QueryFilters,
): Promise<BoundRawQuery> {
  const { timezone = 'utc' } = filters;
  const { filterQuery, joinSessionQuery, cohortQuery, excludeBounceQuery, queryParams } =
    await parseFilters({
      ...filters,
      websiteId,
    });

  return {
    sql: `
    select
      ${getDateWeeklySQL('website_event.created_at', timezone, queryParams)} as time,
      count(distinct website_event.session_id) as value
    from website_event
    ${cohortQuery}
    ${excludeBounceQuery}
    ${joinSessionQuery}
    where website_event.website_id = {{websiteId}}
      and website_event.created_at between {{startDate}} and {{endDate}}
      and website_event.event_type NOT IN (2, 5)
      ${filterQuery}
    group by time
    order by 1
    `,
    params: queryParams,
  };
}

export function formatWeeklyTrafficResults(data: { time: string; value: number }[]) {
  const lookup = new Map(data.map(({ time, value }) => [time, Number(value) || 0]));
  const days: number[][] = [];

  for (let i = 0; i < 7; i++) {
    const hours: number[] = [];

    for (let j = 0; j < 24; j++) {
      hours.push(lookup.get(`${i}:${j.toString().padStart(2, '0')}`) || 0);
    }

    days.push(hours);
  }

  return days;
}

export async function getWeeklyTraffic(websiteId: string, filters: QueryFilters) {
  const { sql, params } = await buildWeeklyTrafficQuery(websiteId, filters);
  return rawQuery(sql, params).then(formatWeeklyTrafficResults);
}
