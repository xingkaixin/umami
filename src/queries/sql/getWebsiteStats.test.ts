import { afterEach, describe, expect, test, vi } from 'vitest';

const parseFiltersResult = {
  queryParams: { websiteId: 'website-1' },
  filterQuery: 'and website_event.url_path = {{path}}',
  joinSessionQuery: 'join session on session.session_id = website_event.session_id',
  cohortQuery: 'join cohort on cohort.session_id = website_event.session_id',
  excludeBounceQuery: 'join excludeBounce on excludeBounce.visit_id = website_event.visit_id',
};

async function loadModule() {
  vi.resetModules();

  const rawQueryMock = vi.fn().mockResolvedValue([{}]);
  const parseFiltersMock = vi.fn().mockReturnValue(parseFiltersResult);
  const getTimestampDiffSQL = vi.fn().mockReturnValue('ts_diff(t.min_time, t.max_time)');
  vi.doMock('@/db/query', () => ({ rawQuery: rawQueryMock }));
  vi.doMock('@/db/filters', () => ({ parseFilters: parseFiltersMock }));
  vi.doMock('@/db/dates', () => ({ getTimestampDiffSQL }));

  const mod = await import('./getWebsiteStats');

  return {
    getWebsiteStats: mod.getWebsiteStats,
    rawQueryMock,
  };
}

afterEach(() => {
  vi.resetModules();
  vi.clearAllMocks();
});

describe('getWebsiteStats single-pass bounce and duration', () => {
  test('uses one grouped pass that includes custom events in duration and bounce checks', async () => {
    const { getWebsiteStats, rawQueryMock } = await loadModule();

    await getWebsiteStats('website-1', {});

    const [query] = rawQueryMock.mock.calls[0];

    expect(query).toContain('t.c = 1 and t.has_custom_event = 0');
    expect(query).toContain('min(website_event.created_at) as "min_time"');
    expect(query).toContain('max(website_event.created_at) as "max_time"');
    expect(query).toContain(
      'max(case when website_event.event_type = 2 then 1 else 0 end) as "has_custom_event"',
    );
    expect(query).toContain(
      'having sum(case when website_event.event_type NOT IN (2, 5) then 1 else 0 end) > 0',
    );
    expect(query).not.toContain('left join (');
  });

  test('joins visit-level custom events and duration when event filters are present', async () => {
    const { getWebsiteStats, rawQueryMock } = await loadModule();

    await getWebsiteStats('website-1', { referrer: 'google.com' } as any);

    const [query] = rawQueryMock.mock.calls[0];

    expect(query).toContain('t.c = 1 and v.has_custom_event = 0');
    expect(query).toContain('join (');
    expect(query).toContain('min(created_at) as "min_time"');
    expect(query).toContain('max(created_at) as "max_time"');
    expect(query).toContain('and event_type != 5');
  });

  test('joins visit-level custom events and duration when eventType filter is present', async () => {
    const { getWebsiteStats, rawQueryMock } = await loadModule();

    await getWebsiteStats('website-1', { eventType: 1 } as any);

    const [query] = rawQueryMock.mock.calls[0];

    expect(query).toContain('t.c = 1 and v.has_custom_event = 0');
    expect(query).toContain('join (');
  });
});

describe('getWebsiteStats excludeBounce path', () => {
  test('returns 0 bounces when excludeBounce is enabled', async () => {
    const { getWebsiteStats, rawQueryMock } = await loadModule();

    await getWebsiteStats('website-1', { excludeBounce: true, path: '/pricing' } as any);

    const [query] = rawQueryMock.mock.calls[0];

    expect(query).toContain('0 as "bounces"');
  });
});
