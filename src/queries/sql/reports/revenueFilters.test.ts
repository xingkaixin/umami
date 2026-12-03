import { beforeEach, expect, test, vi } from 'vitest';
import { getRevenueChart } from './getRevenueChart';
import { getRevenueMetrics } from './getRevenueMetrics';
import { getRevenueStats } from './getRevenueStats';

const { rawQueryMock, parseFiltersMock, getDateSQLMock } = vi.hoisted(() => ({
  rawQueryMock: vi.fn(),
  parseFiltersMock: vi.fn(),
  getDateSQLMock: vi.fn(),
}));
vi.mock('@/db/query', () => ({ rawQuery: rawQueryMock }));
vi.mock('@/db/filters', () => ({ parseFilters: parseFiltersMock }));
vi.mock('@/db/dates', () => ({ getDateSQL: getDateSQLMock }));

const parameters = {
  startDate: new Date('2026-05-18T00:00:00.000Z'),
  endDate: new Date('2026-05-19T00:00:00.000Z'),
  currency: 'EUR',
  unit: 'day',
  timezone: 'utc',
};

beforeEach(() => {
  rawQueryMock.mockReset();
  parseFiltersMock.mockReset();
  getDateSQLMock.mockReset();

  parseFiltersMock.mockReturnValue({
    queryParams: {},
    filterQuery: 'and website_event.utm_source = {{utmSource}}',
    cohortQuery: '',
    joinSessionQuery: '',
    dateQuery: 'and created_at between {{startDate}} and {{endDate}}',
  });

  getDateSQLMock.mockReturnValue('bucketed_date');
});

test('getRevenueStats aggregates revenue from filtered sessions', async () => {
  rawQueryMock.mockResolvedValue([
    {
      sum: 0,
      count: 0,
      unique_count: 0,
      total_sessions: 0,
    },
  ]);

  await getRevenueStats('website-1', parameters, {});

  const [query] = rawQueryMock.mock.calls[0];

  expect(query).toContain('filtered_sessions as');
  expect(query).toContain('join filtered_sessions');
  expect(query).toContain('(select count(*) from filtered_sessions) as total_sessions');
  expect(query).not.toContain('and website_event.event_id = revenue.event_id');
});

test('getRevenueChart buckets filtered revenue instead of revenue rows joined by event id', async () => {
  rawQueryMock.mockResolvedValue([]);

  await getRevenueChart('website-1', parameters, {});

  const [query] = rawQueryMock.mock.calls[0];

  expect(query).toContain('filtered_sessions as');
  expect(query).toContain('filtered_revenue as');
  expect(query).toContain('from filtered_revenue');
  expect(query).toContain('bucketed_date');
  expect(query).not.toContain('and website_event.event_id = revenue.event_id');
});

test('getRevenueMetrics uses the filtered session set for screen-load breakdowns', async () => {
  rawQueryMock.mockResolvedValue([]);

  await getRevenueMetrics('website-1', parameters, {}, 'country');

  const [query] = rawQueryMock.mock.calls[0];

  expect(query).toContain('filtered_sessions as');
  expect(query).toContain('filtered_revenue as');
  expect(query).toContain('sum(filtered_revenue.revenue) as "value"');
  expect(query).not.toContain('and website_event.event_id = revenue.event_id');
});

test('getRevenueMetrics deduplicates first events and prefers events matching traffic-source filters', async () => {
  rawQueryMock.mockResolvedValue([]);

  await getRevenueMetrics(
    'website-1',
    parameters,
    { utmSource: 'newsletter', country: 'US' } as any,
    'referrer',
  );

  const [query] = rawQueryMock.mock.calls[0];

  expect(query).toContain('row_number() over (');
  expect(query).toContain('where row_num = 1');
  expect(query).toContain('and website_event.utm_source = {{utmSource}}');
  expect(parseFiltersMock).toHaveBeenCalledTimes(2);
  expect(parseFiltersMock).toHaveBeenNthCalledWith(2, {
    utmSource: 'newsletter',
    websiteId: 'website-1',
    startDate: parameters.startDate,
    endDate: parameters.endDate,
  });
});
