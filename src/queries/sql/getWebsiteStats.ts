import { getTimestampDiffSQL } from '@/db/dates';
import { parseFilters } from '@/db/filters';
import { type BoundRawQuery, rawQuery } from '@/db/query';
import { EVENT_COLUMNS, EVENT_TYPE } from '@/lib/constants';
import type { QueryFilters } from '@/lib/types';

export interface WebsiteStatsData {
  pageviews: number;
  visitors: number;
  visits: number;
  bounces: number;
  totaltime: number;
}

export async function buildWebsiteStatsQuery(
  websiteId: string,
  filters: QueryFilters,
): Promise<BoundRawQuery> {
  const { filterQuery, joinSessionQuery, cohortQuery, excludeBounceQuery, queryParams } =
    await parseFilters({
      ...filters,
      websiteId,
    });

  const { excludeBounce } = filters;
  const hasEventFilters =
    Object.keys(filters).some(key => {
      const base = key.replace(/\d+$/, '');
      return base === 'eventType' || EVENT_COLUMNS.includes(base);
    }) || !!filters.eventPropertyFilters?.length;

  if (!hasEventFilters) {
    return {
      sql: `
      select
        cast(coalesce(sum(t.c), 0) as bigint) as "pageviews",
        count(distinct t.session_id) as "visitors",
        count(distinct t.visit_id) as "visits",
        ${excludeBounce ? '0' : 'coalesce(sum(case when t.c = 1 and t.has_custom_event = 0 then 1 else 0 end), 0)'} as "bounces",
        cast(coalesce(sum(${getTimestampDiffSQL('t.min_time', 't.max_time')}), 0) as bigint) as "totaltime"
      from (
        select
          website_event.session_id,
          website_event.visit_id,
          sum(case when website_event.event_type NOT IN (2, 5) then 1 else 0 end) as "c",
          min(website_event.created_at) as "min_time",
          max(website_event.created_at) as "max_time",
          max(case when website_event.event_type = ${EVENT_TYPE.customEvent} then 1 else 0 end) as "has_custom_event"
        from website_event
        ${cohortQuery}
        ${excludeBounceQuery}
        ${joinSessionQuery}
        where website_event.website_id = {{websiteId}}
          and website_event.created_at between {{startDate}} and {{endDate}}
          and website_event.event_type != ${EVENT_TYPE.performance}
          ${filterQuery}
        group by 1, 2
        having sum(case when website_event.event_type NOT IN (2, 5) then 1 else 0 end) > 0
      ) as t
      `,
      params: queryParams,
    };
  }

  // Event filters can exclude a visit's custom events (e.g. different referrer/path),
  // so visit-level custom-event flags and duration are computed before event filtering.
  return {
    sql: `
    select
      cast(coalesce(sum(t.c), 0) as bigint) as "pageviews",
      count(distinct t.session_id) as "visitors",
      count(distinct t.visit_id) as "visits",
      ${excludeBounce ? '0' : 'coalesce(sum(case when t.c = 1 and v.has_custom_event = 0 then 1 else 0 end), 0)'} as "bounces",
      cast(coalesce(sum(${getTimestampDiffSQL('v.min_time', 'v.max_time')}), 0) as bigint) as "totaltime"
    from (
      select
        website_event.session_id,
        website_event.visit_id,
        count(*) as "c"
      from website_event
      ${cohortQuery}
      ${excludeBounceQuery}
      ${joinSessionQuery}
      where website_event.website_id = {{websiteId}}
        and website_event.created_at between {{startDate}} and {{endDate}}
        and website_event.event_type NOT IN (2, 5)
        ${filterQuery}
      group by 1, 2
    ) as t
    join (
      select
        session_id,
        visit_id,
        min(created_at) as "min_time",
        max(created_at) as "max_time",
        max(case when event_type = ${EVENT_TYPE.customEvent} then 1 else 0 end) as "has_custom_event"
      from website_event
      where website_id = {{websiteId}}
        and created_at between {{startDate}} and {{endDate}}
        and event_type != ${EVENT_TYPE.performance}
      group by 1, 2
    ) as v
      on v.session_id = t.session_id
      and v.visit_id = t.visit_id
    `,
    params: queryParams,
  };
}

export async function getWebsiteStats(
  websiteId: string,
  filters: QueryFilters,
): Promise<WebsiteStatsData[]> {
  const { sql, params } = await buildWebsiteStatsQuery(websiteId, filters);
  return rawQuery(sql, params).then(result => result?.[0]);
}
