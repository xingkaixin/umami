import { getDateSQL } from '@/db/dates';
import { parseFilters } from '@/db/filters';
import { rawQuery } from '@/db/query';
import type { QueryFilters } from '@/lib/types';

export async function getSessionStats(
  websiteId: string,
  filters: QueryFilters,
  includeTotal = false,
) {
  const { timezone = 'utc', unit = 'day' } = filters;
  const { filterQuery, joinSessionQuery, cohortQuery, excludeBounceQuery, queryParams } =
    await parseFilters({
      ...filters,
      websiteId,
    });

  return rawQuery(
    `
    with events as (
      select website_event.created_at, website_event.session_id
      from website_event
      ${cohortQuery}
      ${excludeBounceQuery}
      ${joinSessionQuery}
      where website_event.website_id = {{websiteId}}
        and website_event.created_at between {{startDate}} and {{endDate}}
        and website_event.event_type NOT IN (2, 5)
        ${filterQuery}
    )
    select
      ${getDateSQL('events.created_at', unit, timezone, queryParams)} x,
      count(distinct session_id) y
    from events
    group by 1
    ${includeTotal ? 'union all select null x, count(distinct session_id) y from events' : ''}
    order by 1
    `,
    queryParams,
  );
}
