import crypto from 'node:crypto';

export const API_TOKEN_PREFIX = 'umk_';

const API_TOKEN_PREFIX_DISPLAY_LENGTH = 12;

const READ_ONLY_POST_PATHS = new Set([
  '/api/auth/verify',
  '/api/reports/attribution',
  '/api/reports/breakdown',
  '/api/reports/funnel',
  '/api/reports/goal',
  '/api/reports/heatmap',
  '/api/reports/journey',
  '/api/reports/performance',
  '/api/reports/retention',
  '/api/reports/revenue',
  '/api/reports/utm',
]);

export function isApiToken(token?: string | null): token is string {
  return typeof token === 'string' && token.startsWith(API_TOKEN_PREFIX);
}

export function hashApiToken(token: string): string {
  return crypto.createHash('sha256').update(token).digest('hex');
}

export function generateApiToken() {
  const token = `${API_TOKEN_PREFIX}${crypto.randomBytes(32).toString('hex')}`;
  return {
    token,
    tokenPrefix: token.slice(0, API_TOKEN_PREFIX_DISPLAY_LENGTH),
    tokenHash: hashApiToken(token),
  };
}

function toPrefix(value: string): string {
  const trimmed = value.replace(/^\/+|\/+$/g, '').toLowerCase();
  return trimmed ? `/${trimmed}` : '/';
}

// request.url keeps the raw path sent by the client, which can be percent-encoded,
// use repeated slashes or different casing, or go through basePath/team/API_URL rewrites.
function normalizeApiPathname(url: string): string | null {
  const basePath = toPrefix(process.env.basePath || process.env.BASE_PATH || '');
  let decoded: string;
  try {
    let raw = new URL(url).pathname;
    if (basePath !== '/' && raw.toLowerCase().startsWith(`${basePath}/`)) {
      raw = raw.slice(basePath.length);
    }
    // The team rewrite matches a single raw segment even when it contains an encoded slash.
    decoded = decodeURIComponent(raw.replace(/^\/teams\/[^/]+(?=\/)/i, ''));
  } catch {
    return null;
  }

  const segments: string[] = [];
  for (const segment of decoded.replace(/[\\/]+/g, '/').split('/')) {
    if (!segment || segment === '.') continue;
    if (segment === '..') {
      segments.pop();
      continue;
    }
    segments.push(segment);
  }

  let path = `/${segments.join('/')}`.toLowerCase();

  if (basePath !== '/' && (path === basePath || path.startsWith(`${basePath}/`))) {
    path = path.slice(basePath.length) || '/';
  }

  path = path.replace(/^\/teams\/[^/]+(?=\/|$)/, '') || '/';

  const apiUrl = process.env.API_URL || process.env.apiUrl || '';
  if (apiUrl && !/^https?:\/\//i.test(apiUrl)) {
    const prefix = toPrefix(apiUrl);
    if (prefix !== '/' && prefix !== '/api' && (path === prefix || path.startsWith(`${prefix}/`))) {
      path = `/api${path.slice(prefix.length)}`;
    }
  }

  return path;
}

export function isReadOnlyApiRequest(request: Request): boolean {
  const method = request.method.toUpperCase();
  const pathname = normalizeApiPathname(request.url);

  if (pathname === null) {
    return false;
  }

  // Token management routes require an interactive login session.
  if (pathname === '/api/me/tokens' || pathname.startsWith('/api/me/tokens/')) {
    return false;
  }

  if (method === 'GET' || method === 'HEAD') {
    return true;
  }

  return method === 'POST' && READ_ONLY_POST_PATHS.has(pathname);
}
