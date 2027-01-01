import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

const addedListeners: Array<{
  target: EventTarget;
  type: string;
  listener: EventListenerOrEventListenerObject;
  options?: boolean | AddEventListenerOptions;
}> = [];

const originalPushState = history.pushState.bind(history);
const originalReplaceState = history.replaceState.bind(history);

function trackEventListeners(target: EventTarget) {
  const orig = target.addEventListener.bind(target);
  return vi.spyOn(target, 'addEventListener').mockImplementation((type, listener, options) => {
    addedListeners.push({ target, type, listener, options });
    return orig(type, listener, options);
  });
}

async function mountTracker(options?: {
  beforeSendName?: string;
  performance?: boolean;
  readyState?: DocumentReadyState;
  fetchImpl?: (...args: any[]) => any;
}) {
  const script = document.createElement('script');
  script.src = 'https://analytics.example.com/script.js';
  script.dataset.websiteId = 'website-1';
  if (options?.beforeSendName) {
    script.dataset.beforeSend = options.beforeSendName;
  }
  if (options?.performance) {
    script.dataset.performance = 'true';
  }

  Object.defineProperties(document, {
    currentScript: { configurable: true, value: script },
    readyState: { configurable: true, value: options?.readyState ?? 'complete' },
  });

  const fetchMock = vi.fn(
    options?.fetchImpl ?? (() => Promise.resolve({ json: () => Promise.resolve({}) })),
  );
  vi.stubGlobal('fetch', fetchMock);

  await import('./index');
  return { fetchMock };
}

beforeEach(() => {
  vi.resetModules();
  trackEventListeners(window);
  trackEventListeners(document);
  history.replaceState(null, '', '/');
});

afterEach(() => {
  for (const { target, type, listener, options } of addedListeners.splice(0)) {
    target.removeEventListener(type, listener, options);
  }
  history.pushState = originalPushState;
  history.replaceState = originalReplaceState;
  delete (window as Window & { umami?: unknown; __testBeforeSend?: unknown }).umami;
  delete (window as Window & { __testBeforeSend?: unknown }).__testBeforeSend;
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('tracker link clicks', () => {
  test('does not block link navigation waiting for the collector response', async () => {
    const sent: Array<{ name?: string; keepalive?: boolean }> = [];
    await mountTracker({
      fetchImpl: (_url, init) => {
        const body = JSON.parse(init.body);
        sent.push({ name: body.payload?.name, keepalive: init.keepalive });
        return new Promise(() => {});
      },
    });

    const link = document.createElement('a');
    link.href = '#buy';
    link.setAttribute('data-umami-event', 'buy-click');
    document.body.appendChild(link);

    let held = false;
    link.addEventListener('click', e => (held = e.defaultPrevented), { once: true });
    link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    link.remove();

    await vi.waitFor(() => expect(sent.some(item => item.name === 'buy-click')).toBe(true));
    expect(held).toBe(false);
    expect(sent.find(item => item.name === 'buy-click')).toMatchObject({ keepalive: true });
  });

  test('holds link navigation for promise-like beforeSend hooks without waiting on collector', async () => {
    const resolvers: Array<(payload: any) => void> = [];
    const beforeSend = vi.fn((_type, _payload) => ({
      // biome-ignore lint/suspicious/noThenProperty: intentionally test non-Promise thenable hooks
      then: (onFulfilled: (value: any) => void) => {
        resolvers.push(onFulfilled);
      },
    }));
    (window as any).__testBeforeSend = beforeSend;

    const sent: string[] = [];
    await mountTracker({
      beforeSendName: '__testBeforeSend',
      fetchImpl: (_url, init) => {
        const body = JSON.parse(init.body);
        if (body.payload?.name) sent.push(body.payload.name);
        return new Promise(() => {});
      },
    });

    // Resolve the initial pageview's beforeSend hook first.
    resolvers.shift()?.({ website: 'website-1', url: location.href });

    const link = document.createElement('a');
    link.href = '#checkout';
    link.setAttribute('data-umami-event', 'checkout-click');
    document.body.appendChild(link);

    let held = false;
    link.addEventListener('click', e => (held = e.defaultPrevented), { once: true });
    link.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
    link.remove();

    expect(held).toBe(true);
    expect(sent).toEqual([]);
    await vi.waitFor(() => expect(resolvers).toHaveLength(1));

    resolvers.shift()?.({ website: 'website-1', url: location.href, name: 'checkout-click' });
    await vi.waitFor(() => expect(sent).toEqual(['checkout-click']));
    await vi.waitFor(() => expect(location.hash).toBe('#checkout'));
  });
});

describe('tracker popstate navigation', () => {
  test('tracks page views on popstate, preserves referrer, and ignores hash-only changes', async () => {
    vi.useFakeTimers();
    const { fetchMock } = await mountTracker();

    const pageviews = () =>
      fetchMock.mock.calls
        .map(([, init]) => JSON.parse(init.body))
        .filter(req => req.type === 'event' && req.payload?.url && !req.payload?.name)
        .map(req => ({ url: req.payload.url as string, referrer: req.payload.referrer as string }));

    expect(pageviews()).toHaveLength(1);

    history.pushState(null, '', '/pricing');
    vi.advanceTimersByTime(350);
    expect(pageviews()).toHaveLength(2);

    // Simulate browser back navigation firing popstate after the URL changes.
    originalReplaceState(null, '', '/');
    window.dispatchEvent(new PopStateEvent('popstate'));
    vi.advanceTimersByTime(350);

    expect(pageviews()).toHaveLength(3);
    expect(pageviews()[2]).toMatchObject({
      url: 'http://localhost:3000/',
      referrer: '/pricing',
    });

    // Hash-only popstate changes must not record a new pageview.
    originalReplaceState(null, '', '/#section');
    window.dispatchEvent(new PopStateEvent('popstate'));
    vi.advanceTimersByTime(350);
    expect(pageviews()).toHaveLength(3);
  });

  test('captures each navigation URL and referrer and omits stale title when popstate fires within 300ms of pushState', async () => {
    vi.useFakeTimers();
    document.title = 'Home';
    const { fetchMock } = await mountTracker();

    const pageviews = () =>
      fetchMock.mock.calls
        .map(([, init]) => JSON.parse(init.body))
        .filter(req => req.type === 'event' && req.payload?.url && !req.payload?.name)
        .map(req => ({
          url: req.payload.url as string,
          referrer: req.payload.referrer as string,
          title: req.payload.title as string | undefined,
        }));

    history.pushState(null, '', '/pricing');
    document.title = 'Pricing';
    vi.advanceTimersByTime(100);

    originalReplaceState(null, '', '/');
    document.title = 'Home';
    window.dispatchEvent(new PopStateEvent('popstate'));
    vi.advanceTimersByTime(400);

    expect(pageviews()).toEqual([
      { url: 'http://localhost:3000/', referrer: '', title: 'Home' },
      { url: 'http://localhost:3000/pricing', referrer: '/', title: undefined },
      { url: 'http://localhost:3000/', referrer: '/pricing', title: 'Home' },
    ]);
  });

  test('omits stale title when a hash-only popstate changes location within 300ms of pushState', async () => {
    vi.useFakeTimers();
    originalReplaceState(null, '', '/#/home');
    document.title = 'Home';
    const { fetchMock } = await mountTracker();

    const pageviews = () =>
      fetchMock.mock.calls
        .map(([, init]) => JSON.parse(init.body))
        .filter(req => req.type === 'event' && req.payload?.url && !req.payload?.name)
        .map(req => ({
          url: req.payload.url as string,
          title: req.payload.title as string | undefined,
        }));

    history.pushState(null, '', '/#/pricing');
    document.title = 'Pricing';
    vi.advanceTimersByTime(100);

    originalReplaceState(null, '', '/#/home');
    document.title = 'Home';
    window.dispatchEvent(new PopStateEvent('popstate'));
    vi.advanceTimersByTime(400);

    expect(pageviews()).toEqual([
      { url: 'http://localhost:3000/#/home', title: 'Home' },
      { url: 'http://localhost:3000/#/pricing', title: undefined },
    ]);
  });

  test('tracks resolved location.href and title for relative pushState URLs', async () => {
    vi.useFakeTimers();
    originalReplaceState(null, '', '/catalog/');
    document.title = 'Catalog';
    const { fetchMock } = await mountTracker();

    const pageviews = () =>
      fetchMock.mock.calls
        .map(([, init]) => JSON.parse(init.body))
        .filter(req => req.type === 'event' && req.payload?.url && !req.payload?.name)
        .map(req => ({
          url: req.payload.url as string,
          referrer: req.payload.referrer as string,
          title: req.payload.title as string | undefined,
        }));

    history.pushState(null, '', 'pricing/');
    document.title = 'Pricing';
    vi.advanceTimersByTime(350);

    expect(pageviews()).toEqual([
      { url: 'http://localhost:3000/catalog/', referrer: '', title: 'Catalog' },
      { url: 'http://localhost:3000/catalog/pricing/', referrer: '/catalog/', title: 'Pricing' },
    ]);
  });
});

describe('tracker CLS performance', () => {
  function setupPerformanceEnv({
    supportedEntryTypes,
    paintEntries = [],
    pendingShifts = [],
  }: {
    supportedEntryTypes: string[];
    paintEntries?: Array<Record<string, any>>;
    pendingShifts?: Array<Record<string, any>>;
  }) {
    class MockPerformanceObserver {
      static supportedEntryTypes = supportedEntryTypes;
      type = '';
      observe(init: { type?: string }) {
        this.type = init.type ?? '';
      }
      takeRecords() {
        return this.type === 'layout-shift' ? pendingShifts : [];
      }
    }
    vi.stubGlobal('PerformanceObserver', MockPerformanceObserver);
    vi.spyOn(window.performance, 'getEntriesByType').mockImplementation((type: string) =>
      type === 'paint' ? (paintEntries as any) : [],
    );
  }

  function flushVisibility() {
    vi.spyOn(document, 'visibilityState', 'get').mockReturnValue('hidden');
    document.dispatchEvent(new Event('visibilitychange'));
  }

  function performancePayloads(fetchMock: ReturnType<typeof vi.fn>) {
    return fetchMock.mock.calls
      .map(([, init]) => JSON.parse(init.body))
      .filter(req => req.type === 'performance')
      .map(req => req.payload);
  }

  test('reports cls 0 for a stable painted page when layout-shift is supported', async () => {
    vi.useFakeTimers();
    setupPerformanceEnv({
      supportedEntryTypes: ['layout-shift'],
      paintEntries: [{ name: 'first-contentful-paint', startTime: 50 }],
    });
    const { fetchMock } = await mountTracker({ performance: true });

    flushVisibility();

    expect(performancePayloads(fetchMock)).toMatchObject([{ cls: 0 }]);
  });

  test('skips cls when layout-shift is unsupported or page was never painted', async () => {
    vi.useFakeTimers();
    setupPerformanceEnv({
      supportedEntryTypes: [],
      paintEntries: [{ name: 'first-contentful-paint', startTime: 50 }],
    });
    const { fetchMock: safariFetch } = await mountTracker({ performance: true });
    flushVisibility();
    expect(performancePayloads(safariFetch)[0]).not.toHaveProperty('cls');

    vi.resetModules();
    vi.restoreAllMocks();
    trackEventListeners(window);
    trackEventListeners(document);
    setupPerformanceEnv({ supportedEntryTypes: ['layout-shift'], paintEntries: [] });
    const { fetchMock: backgroundFetch } = await mountTracker({ performance: true });
    flushVisibility();
    expect(performancePayloads(backgroundFetch)[0]).not.toHaveProperty('cls');
  });

  test('counts pending layout shifts from takeRecords before sending', async () => {
    vi.useFakeTimers();
    setupPerformanceEnv({
      supportedEntryTypes: ['layout-shift'],
      paintEntries: [{ name: 'first-contentful-paint', startTime: 50 }],
      pendingShifts: [{ hadRecentInput: false, startTime: 100, duration: 0, value: 0.12 }],
    });
    const { fetchMock } = await mountTracker({ performance: true });

    flushVisibility();

    expect(performancePayloads(fetchMock)).toMatchObject([{ cls: 0.12 }]);
  });
});

test('tracks a route change after DOMContentLoaded while images are loading', async () => {
  vi.useFakeTimers();
  const { fetchMock } = await mountTracker({ readyState: 'interactive' });
  expect(fetchMock).not.toHaveBeenCalled();
  document.dispatchEvent(new Event('DOMContentLoaded'));
  history.replaceState(null, '', '/next');
  await vi.advanceTimersByTimeAsync(1000);
  expect(
    fetchMock.mock.calls.map(([, init]) => new URL(JSON.parse(init.body).payload.url).pathname),
  ).toEqual(['/', '/next']);
});
