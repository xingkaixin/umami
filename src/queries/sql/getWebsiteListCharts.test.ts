import { afterEach, expect, test, vi } from 'vitest';
import { getWebsiteListCharts } from './getWebsiteListCharts';

vi.mock('@/db/query', () => ({ rawQuery: async () => [] }));

afterEach(() => vi.useRealTimers());

test('list charts skip future half-days and preserve completed ranges', async () => {
  vi.useFakeTimers();
  vi.setSystemTime(new Date('2026-10-23T07:46:00Z'));
  const chart = (endDate: Date) =>
    getWebsiteListCharts(['site'], {
      startDate: new Date('2026-10-21T22:00:00Z'),
      endDate,
      timezone: 'Europe/Berlin',
    });

  expect((await chart(new Date('2026-10-23T21:59:59Z'))).site.values).toHaveLength(3);
  expect((await chart(new Date('2026-10-22T21:59:59Z'))).site.values).toHaveLength(2);
});
