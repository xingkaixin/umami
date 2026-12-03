import { beforeEach, expect, test, vi } from 'vitest';
import { getQueryFilters, parseRequest } from '@/lib/request';
import { canViewWebsiteSection } from '@/permissions';
import { getWebsiteOverview } from '@/queries/sql';
import { GET } from './route';

vi.mock('@/lib/request', () => ({
  parseRequest: vi.fn(),
  getQueryFilters: vi.fn(),
}));

vi.mock('@/permissions', () => ({
  canViewWebsiteSection: vi.fn(),
}));

vi.mock('@/queries/sql', () => ({
  getWebsiteOverview: vi.fn(),
}));

const parseRequestMock = vi.mocked(parseRequest);
const getQueryFiltersMock = vi.mocked(getQueryFilters);
const canViewWebsiteSectionMock = vi.mocked(canViewWebsiteSection);
const getWebsiteOverviewMock = vi.mocked(getWebsiteOverview);

beforeEach(() => {
  vi.clearAllMocks();
  parseRequestMock.mockResolvedValue({
    auth: { shareToken: { websiteId: 'site-1', parameters: { compare: true, overview: false } } },
    query: { startAt: 1000, endAt: 2000, unit: 'day', timezone: 'UTC' },
    error: undefined,
  });
  getQueryFiltersMock.mockResolvedValue({
    startDate: new Date(1000),
    endDate: new Date(2000),
    unit: 'day',
    timezone: 'UTC',
  });
  getWebsiteOverviewMock.mockResolvedValue({
    stats: { pageviews: 0, visitors: 0, visits: 0, bounces: 0, totaltime: 0, comparison: {} },
    pageviews: { pageviews: [], sessions: [] },
    weekly: [],
    metrics: { path: [], referrer: [], browser: [], country: [] },
  } as any);
});

test('GET requires overview permission and rejects compare-only shares', async () => {
  canViewWebsiteSectionMock.mockResolvedValue(false);

  const response = await GET(new Request('http://localhost/api/websites/site-1/overview'), {
    params: Promise.resolve({ websiteId: 'site-1' }),
  });

  expect(canViewWebsiteSectionMock).toHaveBeenCalledWith(expect.anything(), 'site-1', 'overview');
  expect(response.status).toBe(401);
  expect(getWebsiteOverviewMock).not.toHaveBeenCalled();
});

test('GET returns overview payload when overview permission is granted', async () => {
  canViewWebsiteSectionMock.mockResolvedValue(true);

  const response = await GET(new Request('http://localhost/api/websites/site-1/overview'), {
    params: Promise.resolve({ websiteId: 'site-1' }),
  });

  expect(canViewWebsiteSectionMock).toHaveBeenCalledWith(expect.anything(), 'site-1', 'overview');
  expect(response.status).toBe(200);
  expect(getWebsiteOverviewMock).toHaveBeenCalledTimes(1);
});
