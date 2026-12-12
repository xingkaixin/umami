import { afterEach, beforeEach, expect, test, vi } from 'vitest';
import { getQueryFilters, parseRequest } from '@/lib/request';
import { canViewWebsiteSection } from '@/permissions';
import { getWebsiteEventStats } from '@/queries/sql/events/getWebsiteEventStats';
import { GET } from './route';

vi.mock('@/lib/request', () => ({
  parseRequest: vi.fn(),
  getQueryFilters: vi.fn(),
}));

vi.mock('@/permissions', () => ({
  canViewWebsiteSection: vi.fn(),
}));

vi.mock('@/queries/sql/events/getWebsiteEventStats', () => ({
  getWebsiteEventStats: vi.fn(),
}));

const getQueryFiltersMock = vi.mocked(getQueryFilters);
const canViewMock = vi.mocked(canViewWebsiteSection);
const statsMock = vi.mocked(getWebsiteEventStats);

const startDate = new Date('2026-01-08T00:00:00.000Z');
const endDate = new Date('2026-01-14T23:59:59.999Z');

function request(filters: Record<string, any>) {
  getQueryFiltersMock.mockResolvedValue(filters as any);

  return GET(new Request('http://localhost/api/websites/website-1/events/stats'), {
    params: Promise.resolve({ websiteId: 'website-1' }),
  });
}

beforeEach(() => {
  vi.useFakeTimers({ toFake: ['Date'] });
  vi.setSystemTime(new Date('2026-12-01T12:00:00.000Z'));
  vi.mocked(parseRequest).mockReset();
  getQueryFiltersMock.mockReset();
  canViewMock.mockReset();
  statsMock.mockReset();
  vi.mocked(parseRequest).mockResolvedValue({ auth: {}, query: {}, error: undefined } as any);
  canViewMock.mockResolvedValue(true);
});

afterEach(() => {
  vi.useRealTimers();
});

test('uses the comparison timezone without changing date property filters', async () => {
  vi.mocked(parseRequest).mockResolvedValue({
    auth: {},
    query: { compareTimezone: 'America/Los_Angeles' },
  });
  statsMock.mockResolvedValue({} as any);
  await request({
    startDate: new Date('2026-11-01T07:00:00Z'),
    endDate: new Date('2026-11-02T07:59:59.999Z'),
  });

  expect(statsMock).toHaveBeenCalledWith('website-1', {
    startDate: new Date('2026-10-31T07:00:00Z'),
    endDate: new Date('2026-11-01T06:59:59.999Z'),
  });
});

test('starts the comparison query without waiting for the current period', async () => {
  let resolveCurrent: (value: any) => void = () => {};
  statsMock
    .mockReturnValueOnce(new Promise(resolve => (resolveCurrent = resolve)) as any)
    .mockResolvedValueOnce({ events: 1 } as any);

  const response = request({ startDate, endDate });

  await vi.waitFor(() => expect(statsMock).toHaveBeenCalledTimes(2));
  resolveCurrent({ events: 2 });

  expect(await (await response).json()).toEqual({
    data: { events: 2, comparison: { events: 1 } },
  });
});
