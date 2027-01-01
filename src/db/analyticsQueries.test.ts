import { afterAll, beforeAll, expect, test } from 'vitest';
import * as q from '@/queries/sql';
import { getAttribution } from '@/queries/sql/reports/getAttribution';
import { getGoal } from '@/queries/sql/reports/getGoal';
import { getPerformance } from '@/queries/sql/reports/getPerformance';
import { getPerformanceMetrics } from '@/queries/sql/reports/getPerformanceMetrics';
import { getRevenueChart } from '@/queries/sql/reports/getRevenueChart';
import { getRevenueMetrics } from '@/queries/sql/reports/getRevenueMetrics';
import { getRevenueSessions } from '@/queries/sql/reports/getRevenueSessions';
import { getRevenueStats } from '@/queries/sql/reports/getRevenueStats';
import { env } from '@/test/cloudflare';
import { createTestDatabase } from '@/test/database';
import { getDatabase } from './client';
import { website } from './schema';

const site = crypto.randomUUID();
const session = crypto.randomUUID();
const visit = crypto.randomUUID();
const dates = { startDate: new Date('2026-08-01'), endDate: new Date('2026-08-31') };
const filters = { ...dates, unit: 'day', timezone: 'America/New_York' };
const revenueParams = { ...filters, currency: 'USD' };
const performanceParams = { ...filters, metric: 'lcp' };
let worker: Awaited<ReturnType<typeof createTestDatabase>>;

beforeAll(async () => {
  worker = await createTestDatabase();
  env.LOG_QUERY = '1';
  await getDatabase().insert(website).values({ id: site, name: 'Test', domain: 'example.com' });
  await q.createSession({
    id: session,
    websiteId: site,
    browser: 'Chrome',
    language: 'en-US',
    country: 'US',
    region: 'CA',
    city: 'Oakland',
    createdAt: new Date('2026-08-10'),
  });
  const base = {
    websiteId: site,
    sessionId: session,
    visitId: visit,
    hostname: 'example.com',
    referrerDomain: 'google.com',
    urlQuery: 'utm_source=test',
    utmSource: 'test',
    eventData: { plan: 'pro', amount: 10, tags: ['a', 'b'], birthday: '1990-01-01T00:00:00Z' },
  };
  await q.saveEvent({
    ...base,
    eventType: 1,
    urlPath: '/',
    createdAt: new Date('2026-08-10T12:00:00Z'),
  });
  await q.saveEvent({
    ...base,
    eventType: 1,
    urlPath: '/buy',
    createdAt: new Date('2026-08-10T12:01:00Z'),
  });
  await q.saveEvent({
    ...base,
    eventType: 2,
    urlPath: '/buy',
    eventName: 'purchase',
    createdAt: new Date('2026-08-10T12:02:00Z'),
    eventData: { ...base.eventData, revenue: 10, currency: 'USD' },
  });
  await q.saveEvent({
    ...base,
    eventType: 5,
    urlPath: '/buy',
    lcp: 100,
    createdAt: new Date('2026-08-10T12:03:00Z'),
  });
  await q.saveSessionData({
    websiteId: site,
    sessionId: session,
    distinctId: 'buyer',
    sessionData: base.eventData,
    createdAt: new Date('2026-08-10T12:00:00Z'),
  });
  await q.saveSessionLink({ websiteId: site, sessionId: session, distinctId: 'buyer' });
  await q.saveRecording({
    websiteId: site,
    sessionId: session,
    visitId: visit,
    chunkIndex: 0,
    events: [{ type: 2, timestamp: 1786363200000 }],
    eventCount: 1,
    startedAt: new Date('2026-08-10T12:00:00Z'),
    endedAt: new Date('2026-08-10T12:02:00Z'),
  });
  await q.saveHeatmapEvents(
    [1, 2].map(eventType => ({
      websiteId: site,
      sessionId: session,
      visitId: visit,
      eventType,
      urlPath: '/',
      x: 10,
      y: 20,
      pageX: 10,
      pageY: 20,
      pageW: 1024,
      pageH: 2000,
      viewportW: 1024,
      viewportH: 768,
      scrollPct: 80,
      createdAt: new Date('2026-08-10T12:00:00Z'),
    })),
  );
}, 30_000);
afterAll(async () => {
  env.LOG_QUERY = undefined;
  await worker?.dispose();
});

const reads: Record<string, () => Promise<unknown>> = {
  'active visitors': () => q.getActiveVisitors(site),
  channels: () => q.getChannelMetrics(site, filters),
  'expanded channels': () => q.getChannelExpandedMetrics(site, filters),
  'realtime activity': () => q.getRealtimeActivity(site, filters),
  'realtime data': () => q.getRealtimeData(site, filters),
  values: () => q.getValues(site, 'browser', filters),
  'date range': () => q.getWebsiteDateRange(site),
  'site charts': () => q.getWebsiteListCharts([site], filters),
  'site stats': () => q.getWebsiteStats(site, filters),
  weekly: () => q.getWeeklyTraffic(site, filters),
  'event arrays': () => q.getEventDataArraySeries(site, 'purchase', 'tags', filters),
  'event dates': () => q.getEventDataDateSeries(site, 'purchase', 'birthday', filters),
  'event fields': () => q.getEventDataFields(site, 'purchase', filters),
  'event names': () => q.getEventDataEvents(site, filters),
  'event numbers': () => q.getEventDataNumericSeries(site, 'purchase', 'amount', 'sum', filters),
  'event pivot': () => q.getEventDataPivot(site, 'purchase', filters),
  'event properties': () => q.getEventDataProperties(site, filters),
  'event property series': () => q.getEventDataPropertySeries(site, 'purchase', 'plan', filters),
  'event property stats': () => q.getEventDataStats(site, filters),
  'event property usage': () => q.getEventDataUsage([site], filters),
  'event property values': () =>
    q.getEventDataValues(site, 'purchase', { ...filters, propertyName: 'plan' }),
  'event metrics': () => q.getEventMetrics(site, { type: 'event' }, filters),
  'event expanded': () => q.getEventExpandedMetrics(site, { type: 'event' }, filters),
  'event stats': () => q.getEventStats(site, {}, filters),
  'event usage': () => q.getEventUsage([site], filters),
  events: () => q.getWebsiteEvents(site, filters),
  'page paths': () => q.getPageviewMetrics(site, { type: 'path' }, filters),
  'page entry': () => q.getPageviewMetrics(site, { type: 'entry' }, filters),
  'page exit': () => q.getPageviewMetrics(site, { type: 'exit' }, filters),
  'page expanded': () => q.getPageviewExpandedMetrics(site, { type: 'path' }, filters),
  performance: () => q.getPerformanceStats(site, filters),
  'performance report': () => getPerformance(site, performanceParams, {}),
  'performance metrics': () => getPerformanceMetrics(site, performanceParams, {}, 'browser'),
  'replay chunks': () => q.getReplayChunks(site, visit),
  replays: () => q.getSessionReplays(site, filters),
  attribution: () =>
    getAttribution(site, { ...dates, model: 'first-click', type: 'event', step: 'purchase' }, {}),
  breakdown: () => q.getBreakdown(site, { ...dates, fields: ['path', 'browser'] }, {}),
  funnel: () =>
    q.getFunnel(
      site,
      {
        ...dates,
        window: 30,
        steps: [
          { type: 'path', value: '/' },
          { type: 'event', value: 'purchase' },
        ],
      },
      {},
    ),
  goal: () => getGoal(site, { ...dates, type: 'event', value: 'purchase' }, {}),
  journey: () => q.getJourney(site, { ...dates, steps: 2 }, {}),
  retention: () => q.getRetention(site, filters, {}),
  'revenue chart': () => getRevenueChart(site, revenueParams, {}),
  'revenue stats': () => getRevenueStats(site, revenueParams, {}),
  'revenue country': () => getRevenueMetrics(site, revenueParams, {}, 'country'),
  'revenue channel': () => getRevenueMetrics(site, revenueParams, {}, 'channel'),
  'revenue sessions': () => getRevenueSessions(site, 'USD', filters),
  utm: () => q.getUTM(site, { ...dates, column: 'utm_source' }, {}),
  'linked identities': () => q.getLinkedDistinctIds(site, session),
  'linked sessions': () => q.getLinkedSessionIds(site, 'buyer'),
  activity: () => q.getSessionActivity(site, [session], filters),
  'session data': () => q.getSessionData(site, session),
  'session property activity': () => q.getSessionDataActivityStats(site, 'plan', filters),
  'session arrays': () => q.getSessionDataArraySeries(site, 'tags', filters),
  'session dates': () => q.getSessionDataDateSeries(site, 'birthday', filters),
  'session numbers': () => q.getSessionDataNumericSeries(site, 'amount', 'sum', filters),
  'session numeric stats': () => q.getSessionDataNumericStats(site, 'amount', filters),
  'session pivot': () => q.getSessionDataPivot(site, 'plan', filters),
  'session properties': () => q.getSessionDataProperties(site, filters),
  'session property series': () => q.getSessionDataPropertySeries(site, 'plan', filters),
  'session values': () => q.getSessionDataValues(site, { ...filters, propertyName: 'plan' }),
  'session metrics': () => q.getSessionMetrics(site, { type: 'language' }, filters),
  'session expanded': () => q.getSessionExpandedMetrics(site, { type: 'language' }, filters),
  'session stats': () => q.getSessionStats(site, filters),
  'session detail': () => q.getWebsiteSession(site, session),
  'session detail stats': () => q.getWebsiteSessionStats(site, filters),
  sessions: () => q.getWebsiteSessions(site, filters),
  'heatmap clicks': () => q.getHeatmap(site, { ...filters, urlPath: '/', mode: 'click' }),
  'heatmap scroll': () => q.getHeatmap(site, { ...filters, urlPath: '/', mode: 'scroll' }),
};

test.each(Object.entries(reads))('executes %s against D1', async (_name, read) => {
  expect(await read()).toBeDefined();
});

test('returns entry and exit pages, a complete funnel and scroll depth', async () => {
  expect(await reads['page entry']()).toEqual([{ x: '/', y: 1 }]);
  expect(await reads['page exit']()).toEqual([{ x: '/buy', y: 1 }]);
  expect(await reads.funnel()).toEqual([
    expect.objectContaining({ visitors: 1 }),
    expect.objectContaining({ visitors: 1, remaining: 1 }),
  ]);
  expect(await reads['heatmap scroll']()).toMatchObject({
    scroll: { totalSessions: 1, buckets: [expect.objectContaining({ depth: 80 })] },
  });
});

test('keeps custom-event duration and non-bounce under referrer filter and breakdown, and classifies null-source revenue as direct', async () => {
  const isolatedSite = crypto.randomUUID();
  const s1 = crypto.randomUUID();
  const v1 = crypto.randomUUID();
  const s2 = crypto.randomUUID();
  const v2 = crypto.randomUUID();
  const s3 = crypto.randomUUID();
  const v3 = crypto.randomUUID();

  await getDatabase()
    .insert(website)
    .values({ id: isolatedSite, name: 'Isolated', domain: 'isolated.example.com' });
  await q.createSession({
    id: s1,
    websiteId: isolatedSite,
    browser: 'Chrome',
    createdAt: new Date('2026-08-12T10:00:00Z'),
  });
  await q.createSession({
    id: s2,
    websiteId: isolatedSite,
    browser: 'Chrome',
    createdAt: new Date('2026-08-12T11:00:00Z'),
  });
  await q.createSession({
    id: s3,
    websiteId: isolatedSite,
    browser: 'Chrome',
    createdAt: new Date('2026-08-12T12:00:00Z'),
  });

  // Single-page search landing followed 12s later by a custom event with no referrer.
  await q.saveEvent({
    websiteId: isolatedSite,
    sessionId: s1,
    visitId: v1,
    eventType: 1,
    hostname: 'isolated.example.com',
    urlPath: '/landing',
    referrerDomain: 'google.com',
    createdAt: new Date('2026-08-12T10:00:00Z'),
  });
  await q.saveEvent({
    websiteId: isolatedSite,
    sessionId: s1,
    visitId: v1,
    eventType: 2,
    hostname: 'isolated.example.com',
    urlPath: '/landing',
    eventName: 'signup',
    createdAt: new Date('2026-08-12T10:00:12Z'),
  });

  // Direct visit (null referrer_domain and url_query in D1) with revenue.
  await q.saveEvent({
    websiteId: isolatedSite,
    sessionId: s2,
    visitId: v2,
    eventType: 1,
    hostname: 'isolated.example.com',
    urlPath: '/checkout',
    createdAt: new Date('2026-08-12T11:00:00Z'),
  });
  await q.saveEvent({
    websiteId: isolatedSite,
    sessionId: s2,
    visitId: v2,
    eventType: 2,
    hostname: 'isolated.example.com',
    urlPath: '/checkout',
    eventName: 'purchase',
    eventData: { revenue: 42, currency: 'USD' },
    createdAt: new Date('2026-08-12T11:00:05Z'),
  });

  // UTM-only email visit (null referrer_domain and url_query in D1) with revenue.
  await q.saveEvent({
    websiteId: isolatedSite,
    sessionId: s3,
    visitId: v3,
    eventType: 1,
    hostname: 'isolated.example.com',
    urlPath: '/promo',
    utmMedium: 'email',
    createdAt: new Date('2026-08-12T12:00:00Z'),
  });
  await q.saveEvent({
    websiteId: isolatedSite,
    sessionId: s3,
    visitId: v3,
    eventType: 2,
    hostname: 'isolated.example.com',
    urlPath: '/promo',
    eventName: 'purchase',
    eventData: { revenue: 18, currency: 'USD' },
    createdAt: new Date('2026-08-12T12:00:03Z'),
  });

  const filteredStats = (await q.getWebsiteStats(isolatedSite, {
    ...filters,
    referrer: 'google.com',
  })) as unknown as q.WebsiteStatsData;
  expect(filteredStats).toMatchObject({
    pageviews: 1,
    visitors: 1,
    visits: 1,
    bounces: 0,
    totaltime: 12,
  });

  const eventTypeStats = (await q.getWebsiteStats(isolatedSite, {
    ...filters,
    eventType: 1,
  } as any)) as unknown as q.WebsiteStatsData;
  expect(eventTypeStats).toMatchObject({
    pageviews: 3,
    visitors: 3,
    visits: 3,
    bounces: 0,
    totaltime: 20,
  });

  const breakdown = await q.getBreakdown(isolatedSite, { ...dates, fields: ['referrer'] }, {});
  expect(breakdown).toEqual(
    expect.arrayContaining([
      expect.objectContaining({
        referrer: 'google.com',
        views: 1,
        visits: 1,
        bounces: 0,
        totaltime: 12,
      }),
    ]),
  );

  expect(await q.getChannelMetrics(isolatedSite, filters)).toContainEqual({ x: 'email', y: 1 });
  const revenueChannels = await getRevenueMetrics(isolatedSite, revenueParams, {}, 'channel');
  expect(revenueChannels).toEqual([
    { name: 'direct', value: 42 },
    { name: 'email', value: 18 },
  ]);
});

test('repeated journey steps do not displace the next page', async () => {
  const visitId = crypto.randomUUID();
  const startDate = new Date('2026-09-01');
  for (const [index, urlPath] of ['/', '/', '/buy'].entries()) {
    await q.saveEvent({
      websiteId: site,
      sessionId: session,
      visitId,
      eventType: 1,
      urlPath,
      createdAt: new Date(+startDate + index * 1000),
    });
  }
  const rows = await q.getJourney(
    site,
    { startDate, endDate: new Date('2026-09-02'), steps: 2 },
    {},
  );
  expect(rows[0]).toMatchObject({ items: expect.arrayContaining(['/', '/buy']), count: 1 });
});

test('a later referral does not replace a direct entry', async () => {
  const startDate = new Date('2026-09-03');
  const range = { startDate, endDate: new Date('2026-09-04') };
  const base = {
    websiteId: site,
    sessionId: session,
    visitId: crypto.randomUUID(),
    eventType: 1,
    hostname: 'example.com',
    urlPath: '/',
  };
  await q.saveEvent({ ...base, createdAt: startDate });
  await q.saveEvent({
    ...base,
    referrerDomain: 'google.com',
    createdAt: new Date(+startDate + 1000),
  });
  expect(await q.getChannelMetrics(site, range)).toEqual([{ x: 'direct', y: 1 }]);
  expect(await q.getChannelExpandedMetrics(site, range)).toMatchObject([
    { name: 'direct', pageviews: 2 },
  ]);
});
