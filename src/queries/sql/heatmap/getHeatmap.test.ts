import { describe, expect, it } from 'vitest';
import { buildHeatmapPageUrl } from './getHeatmap';

describe('buildHeatmapPageUrl', () => {
  it("resolves a page path against the website's domain", () => {
    expect(buildHeatmapPageUrl('example.com', '/pricing')).toBe('https://example.com/pricing');
    expect(buildHeatmapPageUrl('localhost:3000', '/')).toBe('http://localhost:3000/');
  });

  // Page paths come from visitors, so the snapshot iframe must never be pointed at another site.
  it.each([
    '//evil.example/x',
    '/\\evil.example/x',
    '\\\\evil.example/x',
    'https://evil.example/x',
  ])('returns no url for %s, which leaves the website origin', urlPath => {
    expect(buildHeatmapPageUrl('example.com', urlPath)).toBeNull();
  });
});
