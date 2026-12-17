import { parseFilters } from '@/db/filters';
import { rawQuery } from '@/db/query';
import {
  EMAIL_DOMAINS,
  EVENT_TYPE,
  LLM_DOMAINS,
  PAID_AD_PARAMS,
  SEARCH_DOMAINS,
  SHOPPING_DOMAINS,
  SOCIAL_DOMAINS,
  VIDEO_DOMAINS,
} from '@/lib/constants';
import type { QueryFilters } from '@/lib/types';
import type { RevenuParameters } from './getRevenueChart';

export interface RevenueMetricsResult {
  country: { name: string; value: number }[];
  region: { name: string; value: number; country: string }[];
  referrer: { name: string; value: number }[];
  channel: { name: string; value: number }[];
}

export type RevenueMetricType = keyof RevenueMetricsResult;

export async function getRevenueMetrics(
  websiteId: string,
  parameters: RevenuParameters,
  filters: QueryFilters,
  type: RevenueMetricType,
): Promise<RevenueMetricsResult[RevenueMetricType]> {
  const { startDate, endDate, currency } = parameters;
  const { queryParams, filterQuery, cohortQuery, joinSessionQuery, dateQuery } = await parseFilters(
    {
      ...filters,
      websiteId,
      startDate,
      endDate,
      currency,
    },
  );
  const filteredSessionsQuery = `
    filtered_sessions as (
      select distinct website_event.website_id, website_event.session_id
      from website_event
      ${cohortQuery}
      ${joinSessionQuery}
      where website_event.website_id = {{websiteId}}
        and website_event.event_type != ${EVENT_TYPE.performance}
      ${dateQuery}
      ${filterQuery}
    )
  `;
  const filteredRevenueQuery = `
    filtered_revenue as (
      select revenue.website_id, revenue.session_id, revenue.created_at, revenue.revenue
      from revenue
      join filtered_sessions
        on filtered_sessions.website_id = revenue.website_id
       and filtered_sessions.session_id = revenue.session_id
      where revenue.website_id = {{websiteId}}
        and revenue.created_at between {{startDate}} and {{endDate}}
        and upper(revenue.currency) = {{currency}}
    )
  `;

  if (type === 'country') {
    return rawQuery(
      `
      with
      ${filteredSessionsQuery},
      ${filteredRevenueQuery}
      select
        session.country as "name",
        sum(filtered_revenue.revenue) as "value"
      from filtered_revenue
      join session
        on session.website_id = filtered_revenue.website_id
          and session.session_id = filtered_revenue.session_id
      group by session.country
      order by value desc
      `,
      queryParams,
    );
  }

  if (type === 'region') {
    return rawQuery(
      `
      with
      ${filteredSessionsQuery},
      ${filteredRevenueQuery}
      select
        session.country,
        session.region as "name",
        sum(filtered_revenue.revenue) as "value"
      from filtered_revenue
      join session
        on session.website_id = filtered_revenue.website_id
          and session.session_id = filtered_revenue.session_id
      group by session.country, session.region
      order by value desc
      `,
      queryParams,
    );
  }

  const attributionMatch = await getAttributionMatch(filters, websiteId, startDate, endDate);

  // Credit revenue to one event per session, preferring the earliest event matching
  // traffic-source filters so filtered breakdowns agree with the active filter.
  const attributedQuery = `
    session_revenue as (
      select revenue.session_id, sum(revenue.revenue) as value
      from revenue
      join filtered_sessions
        on filtered_sessions.website_id = revenue.website_id
       and filtered_sessions.session_id = revenue.session_id
      where revenue.website_id = {{websiteId}}
        and revenue.created_at between {{startDate}} and {{endDate}}
        and upper(revenue.currency) = {{currency}}
      group by revenue.session_id
    ),
    first_event as (
      select
        session_id, referrer_domain, url_query, utm_medium, utm_source, hostname
      from (
        select
          session_id, referrer_domain, url_query, utm_medium, utm_source, hostname,
          row_number() over (
            partition by session_id
            order by case when ${attributionMatch} then 0 else 1 end, created_at, event_id
          ) as row_num
        from website_event
        where website_id = {{websiteId}}
          and created_at between {{startDate}} and {{endDate}}
          and session_id in (select session_id from session_revenue)
      ) as ranked_events
      where row_num = 1
    ),
    attributed as (
      select
        session_revenue.value,
        first_event.referrer_domain,
        first_event.url_query,
        first_event.utm_medium,
        first_event.utm_source,
        first_event.hostname
      from session_revenue
      join first_event
        on first_event.session_id = session_revenue.session_id
    )
  `;

  if (type === 'referrer') {
    return rawQuery(
      `
      with
      ${filteredSessionsQuery},
      ${attributedQuery}
      select
        referrer_domain as "name",
        sum(value) as "value"
      from attributed
      group by referrer_domain
      order by value desc
      `,
      queryParams,
    );
  }

  return rawQuery(
    `
    with
    ${filteredSessionsQuery},
    ${attributedQuery},
    revenue_prefix as (
      select
        case when utm_medium like '%cp%' OR
              utm_medium like '%ppc%' OR
              utm_medium like '%retargeting%' OR
              utm_medium like '%paid%' then 'paid' else 'organic' end AS prefix,
        coalesce(referrer_domain, '') as referrer_domain,
        coalesce(url_query, '') as url_query,
        utm_medium,
        utm_source,
        hostname,
        value
      from attributed),

    channels AS (
      select
        case
          when ${getContainsAnySQL('url_query', PAID_AD_PARAMS)} then 'paidAds'
          when ${getContainsAnySQL('utm_medium', ['referral', 'app', 'link'])} then 'referral'
          when utm_medium like '%affiliate%' then 'affiliate'
          when utm_medium like '%sms%' or utm_source like '%sms%' then 'sms'
          when ${getContainsAnySQL('referrer_domain', LLM_DOMAINS)} then 'llm'
          when ${getContainsAnySQL('referrer_domain', SEARCH_DOMAINS)} or utm_medium like '%organic%' then concat(prefix, 'Search')
          when ${getContainsAnySQL('referrer_domain', SOCIAL_DOMAINS)} then concat(prefix, 'Social')
          when ${getContainsAnySQL('referrer_domain', EMAIL_DOMAINS)} or utm_medium like '%mail%' then 'email'
          when ${getContainsAnySQL('referrer_domain', SHOPPING_DOMAINS)} or utm_medium like '%shop%' then concat(prefix, 'Shopping')
          when ${getContainsAnySQL('referrer_domain', VIDEO_DOMAINS)} or utm_medium like '%video%' then concat(prefix, 'Video')
          when referrer_domain != (case when substr(hostname, 1, 4) = 'www.' then substr(hostname, 5) else hostname end) and referrer_domain != '' then 'referral'
          when referrer_domain = '' and url_query = '' then 'direct'
          else 'Unknown' end AS "name",
        value
      from revenue_prefix)

    select name, sum(value) as value
    from channels
    group by name
    order by value desc
    `,
    queryParams,
  );
}

const ATTRIBUTION_FILTERS = [
  'referrer',
  'domain',
  'query',
  'utmSource',
  'utmMedium',
  'utmCampaign',
  'utmContent',
  'utmTerm',
];

async function getAttributionMatch(
  filters: QueryFilters,
  websiteId: string,
  startDate: Date,
  endDate: Date,
) {
  const attributionFilters = Object.fromEntries(
    Object.entries(filters).filter(
      ([key]) =>
        ['match', 'segmentKeys', 'segmentMatch'].includes(key) ||
        ATTRIBUTION_FILTERS.includes(key.replace(/\d+$/, '')),
    ),
  );
  const hasAttributionFilter = Object.keys(attributionFilters).some(key =>
    ATTRIBUTION_FILTERS.includes(key.replace(/\d+$/, '')),
  );

  if (!hasAttributionFilter) {
    return '(1 = 1)';
  }

  const { filterQuery } = await parseFilters({
    ...attributionFilters,
    websiteId,
    startDate,
    endDate,
  });

  return `(1 = 1 ${filterQuery})`;
}

function getContainsAnySQL(column: string, arr: string[]) {
  return arr.map(val => `${column} like '%${val.replace(/'/g, "''")}%'`).join(' OR\n  ');
}
