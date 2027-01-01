import { beforeEach, expect, test, vi } from 'vitest';
import { checkAuth } from '@/lib/auth';
import { fetchWebsite } from '@/lib/load';
import { getWebsiteSegment } from '@/queries/drizzle';
import { getQueryFilters, parseRequest, resolvePeriodDateRange } from './request';

vi.mock('@/lib/auth', () => ({
  checkAuth: vi.fn(),
}));

vi.mock('@/lib/load', () => ({
  fetchAccount: vi.fn(),
  fetchWebsite: vi.fn(),
}));

vi.mock('@/queries/drizzle', () => ({
  getWebsiteSegment: vi.fn(),
}));

const FILTERED_QUERY = {
  startAt: '100',
  endAt: '200',
  type: 'path',
  search: 'pricing',
  eventType: '2',
  path: 'eq./pricing',
  country1: 'eq.FR',
  distinctId: 'eq.user-1',
  segment: 'segment-1',
  cohort: 'cohort-1',
  excludeBounce: 'true',
  match: 'any',
  epf0: '1.eq.plan.pro',
  spf0: '1.eq.tier.team',
  pf_plan: 'eq.pro',
};

function parseFilteredQuery(options?: { keepParams?: string[] }) {
  const params = new URLSearchParams(FILTERED_QUERY);
  return parseRequest(
    new Request(`http://localhost/api/websites/website-1/metrics?${params}`),
    undefined,
    options,
  );
}

beforeEach(() => {
  vi.mocked(fetchWebsite).mockResolvedValue({ id: 'website-1' } as any);
});

test("combines a saved segment's session property filters with active filters", async () => {
  vi.mocked(getWebsiteSegment).mockResolvedValue({
    parameters: {
      sessionPropertyFilters: [{ propertyName: 'plan', dataType: 1, operator: 'eq', value: 'pro' }],
    },
  } as any);

  const filters = await getQueryFilters(
    {
      startAt: String(+new Date('2026-09-01T00:00:00.000Z')),
      endAt: String(+new Date('2026-09-02T00:00:00.000Z')),
      segment: 'segment-1',
      spf0: '1.eq.country.US',
    },
    'website-1',
  );

  expect(filters.sessionPropertyFilters).toEqual([
    { propertyName: 'country', dataType: 1, operator: 'eq', value: 'US' },
    { propertyName: 'plan', dataType: 1, operator: 'eq', value: 'pro' },
  ]);
});

test('ignores saved segment filters that are not filter columns', async () => {
  vi.mocked(getWebsiteSegment).mockResolvedValue({
    parameters: {
      filters: [
        { name: 'timezone', operator: 'eq', value: 'Invalid/Zone' },
        { name: 'browser', operator: 'eq', value: 'firefox' },
      ],
    },
  } as any);

  const filters = await getQueryFilters(
    {
      startAt: String(+new Date('2026-09-01T00:00:00.000Z')),
      endAt: String(+new Date('2026-09-02T00:00:00.000Z')),
      timezone: 'UTC',
      segment: 'segment-1',
    },
    'website-1',
  );

  expect(filters.timezone).toBe('UTC');
  expect(filters.browser).toBe('eq.firefox');
});

test('keeps active filters and match when combining with a saved segment on the same field', async () => {
  vi.mocked(getWebsiteSegment).mockResolvedValue({
    parameters: {
      filters: [{ name: 'browser', operator: 'eq', value: 'firefox' }],
      match: 'any',
    },
  } as any);

  const filters = await getQueryFilters(
    {
      startAt: String(+new Date('2026-09-01T00:00:00.000Z')),
      endAt: String(+new Date('2026-09-02T00:00:00.000Z')),
      browser: 'eq.chrome',
      match: 'all',
      segment: 'segment-1',
    },
    'website-1',
  );

  expect(filters.browser).toBe('eq.chrome');
  expect((filters as any).browser1).toBe('eq.firefox');
  expect(filters.match).toBe('all');
  expect(filters.segmentKeys).toEqual(['browser1']);
  expect(filters.segmentMatch).toBe('any');
});

test('leaves explicit date parameters unchanged without a period', () => {
  const params = { startAt: 100, endAt: 200, timezone: 'UTC' };

  expect(resolvePeriodDateRange(params)).toBe(params);
});

test('resolves a period in its timezone into UTC timestamps', () => {
  const params = resolvePeriodDateRange(
    { period: 'today', timezone: 'America/Los_Angeles' },
    new Date('2026-07-24T12:00:00.000Z'),
  );

  expect(params).toMatchObject({
    startAt: +new Date('2026-07-24T07:00:00.000Z'),
    endAt: +new Date('2026-07-25T06:59:59.999Z'),
    timezone: 'America/Los_Angeles',
  });
});

test('builds query filters from a period', async () => {
  const filters = await getQueryFilters({ period: '24h' });

  expect(+filters.endDate - +filters.startDate).toBe(24 * 60 * 60 * 1000);
  expect(filters.timezone).toBe('UTC');
});

test('parseRequest drops filter parameters when the share has filters turned off', async () => {
  vi.mocked(checkAuth).mockResolvedValue({
    shareToken: { parameters: { allowFilter: false } },
  } as any);

  const { query, error } = await parseFilteredQuery();

  expect(error).toBeUndefined();
  expect(query).toEqual({
    startAt: '100',
    endAt: '200',
    type: 'path',
    search: 'pricing',
  });
});

test('parseRequest keeps the filter parameters a route asks for', async () => {
  vi.mocked(checkAuth).mockResolvedValue({
    shareToken: { parameters: { allowFilter: false } },
  } as any);

  const { query } = await parseFilteredQuery({ keepParams: ['eventType'] });

  expect(query.eventType).toBe('2');
  expect(query).not.toHaveProperty('path');
  expect(query).not.toHaveProperty('distinctId');
});

test('parseRequest drops filter parameters for a signed-in user on such a share', async () => {
  vi.mocked(checkAuth).mockResolvedValue({
    user: { id: 'user-1' },
    shareToken: { parameters: { allowFilter: false } },
  } as any);

  const { query } = await parseFilteredQuery();

  expect(query).not.toHaveProperty('path');
  expect(query).not.toHaveProperty('distinctId');
});

test('parseRequest drops filters sent in the body when the share has filters turned off', async () => {
  vi.mocked(checkAuth).mockResolvedValue({
    shareToken: { parameters: { allowFilter: false } },
  } as any);

  const { body } = await parseRequest(
    new Request('http://localhost/api/reports/goal', {
      method: 'POST',
      body: JSON.stringify({
        websiteId: 'website-1',
        parameters: { type: 'path', value: '/signup' },
        filters: { country: 'eq.FR', segment: 'segment-1' },
      }),
    }),
  );

  expect(body).toEqual({
    websiteId: 'website-1',
    parameters: { type: 'path', value: '/signup' },
    filters: {},
  });
});

test('parseRequest keeps filters for shares that allow them and for signed-in users', async () => {
  for (const auth of [
    { shareToken: { parameters: { allowFilter: true } } },
    { shareToken: { parameters: {} } },
    { user: { id: 'user-1' }, shareToken: null },
  ]) {
    vi.mocked(checkAuth).mockResolvedValue(auth as any);

    expect((await parseFilteredQuery()).query).toEqual(FILTERED_QUERY);
  }
});

test('shares without Sessions cannot filter by visitor ID or session properties', async () => {
  vi.mocked(checkAuth).mockResolvedValue({ shareToken: { parameters: { overview: true } } } as any);
  const { query } = await parseFilteredQuery();
  expect(query).not.toHaveProperty('distinctId');
  expect(query).not.toHaveProperty('spf0');
  expect(query.epf0).toBe(FILTERED_QUERY.epf0);
  const { body } = await parseRequest(
    new Request('http://localhost/api/reports/goal', {
      method: 'POST',
      body: JSON.stringify({
        filters: { distinctId1: 'eq.alice', spf1: '1.eq.tier.paid', country: 'US' },
      }),
    }),
  );
  expect(body.filters).toEqual({ country: 'US' });
});

test('rejects an invalid saved cohort date range', async () => {
  vi.mocked(getWebsiteSegment).mockResolvedValue({ parameters: { dateRange: 'invalid' } } as any);
  await expect(
    getQueryFilters({ startAt: '100', endAt: '200', cohort: 'bad' }, 'website-1'),
  ).rejects.toThrow('invalid date range');
});
