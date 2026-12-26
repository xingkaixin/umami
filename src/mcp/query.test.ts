import { describe, expect, it } from 'vitest';
import { matchWebsite, resolveWindow } from './query';

describe('MCP analytics arguments', () => {
  it('prefers an exact site and reports ambiguous matches instead of guessing', () => {
    const sites = [
      { id: 'one', name: 'Shop', domain: 'shop.example.com', teamId: null },
      { id: 'two', name: 'Docs', domain: 'docs.example.com', teamId: 'team' },
    ];
    expect(matchWebsite(sites, 'HTTPS://SHOP.EXAMPLE.COM/')).toBe(sites[0]);
    expect(matchWebsite(sites, 'two')).toBe(sites[1]);
    expect(matchWebsite(sites, 'doc')).toBe(sites[1]);
    expect(() => matchWebsite(sites, 'example.com')).toThrow(/Multiple websites/);
  });

  it('uses inclusive local calendar days across daylight saving changes', () => {
    const timezone = 'America/New_York';
    const now = Date.parse('2026-03-09T04:30:00Z');
    const yesterday = resolveWindow({ timezone, range: 'yesterday' }, now);
    expect(yesterday).toMatchObject({
      startAt: Date.parse('2026-03-08T05:00:00Z'),
      endAt: Date.parse('2026-03-09T03:59:59.999Z'),
      unit: 'hour',
    });
    const day = resolveWindow({ timezone, from: '2026-03-08', to: '2026-03-08' }, now);
    expect(day).toEqual({ ...yesterday, range: '2026-03-08..2026-03-08' });
    expect(resolveWindow({ timezone, range: '24h' }, now).startAt).toBe(now - 86400000);
    expect(resolveWindow({ timezone, range: '1d' }, now).startAt).toBe(now - 23 * 3600000);
  });
});
