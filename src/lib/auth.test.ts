import { beforeEach, describe, expect, test, vi } from 'vitest';
import { hashApiToken, isReadOnlyApiRequest } from '@/lib/api-token';
import {
  ENTITY_TYPE,
  PERMISSIONS,
  ROLES,
  SHARE_TOKEN_HEADER,
  SHARE_TOKEN_TYPE,
} from '@/lib/constants';
import { hash } from '@/lib/crypto';
import { parseSecureToken, parseToken } from '@/lib/jwt';
import { getApiTokenByHash, touchApiTokenLastUsed } from '@/queries/drizzle/apiToken';
import { getBoard, getBoardShareEntityRecords } from '@/queries/drizzle/board';
import { getLink } from '@/queries/drizzle/link';
import { getPixel } from '@/queries/drizzle/pixel';
import { getShare } from '@/queries/drizzle/share';
import { getUserTeamIds } from '@/queries/drizzle/teamUser';
import { getUser } from '@/queries/drizzle/user';
import { getWebsite } from '@/queries/drizzle/website';
import { checkAuth, hasPermission, parseShareToken } from './auth';

vi.mock('@/queries/drizzle/website', () => ({ getWebsite: vi.fn() }));

vi.mock('@/lib/jwt', () => ({
  parseSecureToken: vi.fn(),
  parseToken: vi.fn(() => null),
}));

vi.mock('@/queries/drizzle/apiToken', () => ({
  getApiTokenByHash: vi.fn(),
  touchApiTokenLastUsed: vi.fn(),
}));

vi.mock('@/queries/drizzle/board', () => ({
  getBoard: vi.fn(),
  getBoardShareEntityRecords: vi.fn(),
}));

vi.mock('@/queries/drizzle/link', () => ({ getLink: vi.fn() }));

vi.mock('@/queries/drizzle/pixel', () => ({ getPixel: vi.fn() }));

vi.mock('@/queries/drizzle/share', () => ({
  getShare: vi.fn(),
}));

vi.mock('@/queries/drizzle/teamUser', () => ({
  getUserTeamIds: vi.fn(),
}));

vi.mock('@/queries/drizzle/user', () => ({
  getUser: vi.fn(),
}));

vi.mock('@/lib/redis', () => ({
  default: {
    enabled: false,
    client: {
      get: vi.fn(),
    },
  },
}));

const parseSecureTokenMock = vi.mocked(parseSecureToken);
const getUserMock = vi.mocked(getUser);

const PASSWORD_HASH = '$2b$10$currentpasswordhashvalue';

function authedRequest() {
  return new Request('http://localhost/api/test', {
    headers: { authorization: 'Bearer secure-token' },
  });
}

function mockUser() {
  getUserMock.mockResolvedValue({
    id: 'user-1',
    username: 'bob',
    role: 'user',
    password: PASSWORD_HASH,
  } as any);
}

beforeEach(() => {
  parseSecureTokenMock.mockReset();
  getUserMock.mockReset();
});

describe('checkAuth password fingerprint', () => {
  test('authorizes a stateless token whose fingerprint matches the current password', async () => {
    parseSecureTokenMock.mockReturnValue({ userId: 'user-1', pwd: hash(PASSWORD_HASH) } as any);
    mockUser();

    const result = await checkAuth(authedRequest());

    expect(result?.user?.id).toBe('user-1');
  });

  test('authorizes a legacy stateless token that does not include a password fingerprint', async () => {
    parseSecureTokenMock.mockReturnValue({ userId: 'user-1' } as any);
    mockUser();

    const result = await checkAuth(authedRequest());

    expect(result?.user?.id).toBe('user-1');
  });

  test('rejects a stateless token whose fingerprint predates a password change', async () => {
    // Token minted against the old password must stop working once the password changes.
    parseSecureTokenMock.mockReturnValue({
      userId: 'user-1',
      pwd: hash('old-password-hash'),
    } as any);
    mockUser();

    const result = await checkAuth(authedRequest());

    expect(result).toBeNull();
  });

  test('does not expose the password hash on the returned user', async () => {
    parseSecureTokenMock.mockReturnValue({ userId: 'user-1', pwd: hash(PASSWORD_HASH) } as any);
    mockUser();

    const result = await checkAuth(authedRequest());

    expect(result?.user).not.toHaveProperty('password');
  });

  test('rejects a Redis session whose fingerprint predates a password change', async () => {
    parseSecureTokenMock.mockReturnValue({ authKey: 'auth:session-key' } as any);
    mockUser();

    const result = await checkAuth(authedRequest());

    expect(result).toBeNull();
  });
});

test('does not authorize a partial 2FA token as a completed login', async () => {
  parseSecureTokenMock.mockReturnValue({ userId: 'user-1', type: 'partial-auth' } as any);
  mockUser();
  const result = await checkAuth(authedRequest());
  console.info('Partial authentication accepted:', Boolean(result?.user));
  expect(result).toBeNull();
});

describe('parseShareToken', () => {
  const token = {
    type: SHARE_TOKEN_TYPE,
    shareId: 'share-1',
    shareType: 1,
    websiteId: 'website-1',
    parameters: { overview: true, events: true },
  };

  function shareRequest() {
    return new Request('http://localhost/api/test', {
      headers: { [SHARE_TOKEN_HEADER]: 'share-token' },
    });
  }

  beforeEach(() => {
    vi.mocked(parseToken).mockReturnValue(token as any);
    vi.mocked(getWebsite).mockResolvedValue(null);
  });

  test('rejects a token whose share was deleted', async () => {
    vi.mocked(getShare).mockResolvedValue(null);

    expect(await parseShareToken(shareRequest())).toBeNull();
  });

  test('rejects a token whose share now points to another entity', async () => {
    vi.mocked(getShare).mockResolvedValue({
      id: 'share-1',
      shareType: 1,
      entityId: 'website-2',
      parameters: {},
    } as any);

    expect(await parseShareToken(shareRequest())).toBeNull();
  });

  test.each([
    [ENTITY_TYPE.website, getWebsite],
    [ENTITY_TYPE.link, getLink],
    [ENTITY_TYPE.pixel, getPixel],
  ] as const)('rejects stale shares for entity type %i', async (shareType, getEntity) => {
    vi.mocked(parseToken).mockReturnValue({ ...token, shareType } as any);
    vi.mocked(getShare).mockResolvedValue({ shareType, entityId: token.websiteId } as any);
    vi.mocked(getEntity)
      .mockResolvedValueOnce({ id: token.websiteId, deletedAt: null } as any)
      .mockResolvedValueOnce({ id: token.websiteId, deletedAt: new Date() } as any)
      .mockResolvedValueOnce(null);

    expect(await parseShareToken(shareRequest())).toMatchObject({ shareType });
    expect(await parseShareToken(shareRequest())).toBeNull();
    expect(await parseShareToken(shareRequest())).toBeNull();
  });

  test('rejects a link that shares its ID with a website', async () => {
    const shareType = ENTITY_TYPE.link;
    vi.mocked(parseToken).mockReturnValue({ ...token, shareType } as any);
    vi.mocked(getShare).mockResolvedValue({ shareType, entityId: token.websiteId } as any);
    vi.mocked(getLink).mockResolvedValue({ id: token.websiteId } as any);
    vi.mocked(getWebsite).mockResolvedValue({ id: token.websiteId } as any);
    expect(await parseShareToken(shareRequest())).toBeNull();
  });

  test('uses the current share parameters', async () => {
    vi.mocked(getWebsite).mockResolvedValue({ id: token.websiteId } as any);
    vi.mocked(getShare).mockResolvedValue({
      id: 'share-1',
      shareType: 1,
      entityId: 'website-1',
      parameters: { overview: true },
    } as any);

    expect(await parseShareToken(shareRequest())).toMatchObject({
      websiteId: 'website-1',
      parameters: { overview: true },
    });
  });

  test('re-scopes board share tokens to current board entities and team ownership', async () => {
    vi.mocked(parseToken).mockReturnValue({
      type: SHARE_TOKEN_TYPE,
      shareId: 'share-board',
      shareType: ENTITY_TYPE.board,
      boardId: 'board-1',
      websiteIds: ['site-keep', 'site-removed', 'site-other-team'],
      pixelIds: ['pixel-1'],
      linkIds: ['link-1'],
      parameters: {},
    } as any);
    vi.mocked(getShare).mockResolvedValue({
      id: 'share-board',
      shareType: ENTITY_TYPE.board,
      entityId: 'board-1',
      parameters: {},
    } as any);
    vi.mocked(getBoard).mockResolvedValue({
      id: 'board-1',
      type: 'mixed',
      teamId: 'team-1',
      userId: null,
      parameters: {
        rows: [
          {
            id: 'r1',
            columns: [
              {
                id: 'c1',
                component: { type: 'WebsiteOverview', props: { websiteId: 'site-keep' } },
              },
              {
                id: 'c2',
                component: { type: 'WebsiteOverview', props: { websiteId: 'site-other-team' } },
              },
              { id: 'c3', component: { type: 'PixelOverview', props: { pixelId: 'pixel-1' } } },
            ],
          },
        ],
      },
    } as any);
    vi.mocked(getBoardShareEntityRecords).mockResolvedValue({
      websites: [
        { id: 'site-keep', userId: null, teamId: 'team-1' },
        { id: 'site-other-team', userId: null, teamId: 'team-2' },
      ],
      pixels: [{ id: 'pixel-1', userId: null, teamId: 'team-1' }],
      links: [],
    });

    const parsed = await parseShareToken(shareRequest());

    expect(parsed).toMatchObject({
      boardId: 'board-1',
      websiteIds: ['site-keep'],
      pixelIds: ['pixel-1'],
      linkIds: [],
    });
  });

  test('re-scopes personal board share tokens using the owner current team access', async () => {
    vi.mocked(parseToken).mockReturnValue({
      type: SHARE_TOKEN_TYPE,
      shareId: 'share-board',
      shareType: ENTITY_TYPE.board,
      boardId: 'board-1',
      websiteIds: ['site-owned', 'site-team-ok', 'site-team-lost'],
      pixelIds: [],
      linkIds: [],
      parameters: {},
    } as any);
    vi.mocked(getShare).mockResolvedValue({
      id: 'share-board',
      shareType: ENTITY_TYPE.board,
      entityId: 'board-1',
      parameters: {},
    } as any);
    vi.mocked(getBoard).mockResolvedValue({
      id: 'board-1',
      type: 'mixed',
      teamId: null,
      userId: 'owner-1',
      parameters: {
        rows: [
          {
            id: 'r1',
            columns: [
              {
                id: 'c1',
                component: { type: 'WebsiteOverview', props: { websiteId: 'site-owned' } },
              },
              {
                id: 'c2',
                component: { type: 'WebsiteOverview', props: { websiteId: 'site-team-ok' } },
              },
              {
                id: 'c3',
                component: { type: 'WebsiteOverview', props: { websiteId: 'site-team-lost' } },
              },
            ],
          },
        ],
      },
    } as any);
    vi.mocked(getBoardShareEntityRecords).mockResolvedValue({
      websites: [
        { id: 'site-owned', userId: 'owner-1', teamId: null },
        { id: 'site-team-ok', userId: null, teamId: 'team-1' },
        { id: 'site-team-lost', userId: null, teamId: 'team-2' },
      ],
      pixels: [],
      links: [],
    });
    vi.mocked(getUser).mockResolvedValue({
      id: 'owner-1',
      username: 'owner',
      role: ROLES.user,
    } as any);
    vi.mocked(getUserTeamIds).mockResolvedValue(['team-1']);

    const parsed = await parseShareToken(shareRequest());

    expect(parsed).toMatchObject({
      websiteIds: ['site-owned', 'site-team-ok'],
    });
  });

  test('returns empty board entity ids when the board or owner no longer exists', async () => {
    vi.mocked(parseToken).mockReturnValue({
      type: SHARE_TOKEN_TYPE,
      shareId: 'share-board',
      shareType: ENTITY_TYPE.board,
      boardId: 'board-1',
      websiteIds: ['site-1'],
      parameters: {},
    } as any);
    vi.mocked(getShare).mockResolvedValue({
      id: 'share-board',
      shareType: ENTITY_TYPE.board,
      entityId: 'board-1',
      parameters: {},
    } as any);
    vi.mocked(getBoard).mockResolvedValue(null);

    expect(await parseShareToken(shareRequest())).toMatchObject({
      websiteIds: [],
      pixelIds: [],
      linkIds: [],
    });
  });
});

test('hasPermission returns a boolean synchronously', () => {
  expect(hasPermission(ROLES.user, PERMISSIONS.websiteUpdate)).toBe(true);
  expect(hasPermission(ROLES.viewOnly, PERMISSIONS.websiteUpdate)).toBe(false);
});

describe('API token auth and read-only policy', () => {
  const rawApiToken = `umk_${'a'.repeat(64)}`;

  beforeEach(() => {
    vi.mocked(getApiTokenByHash).mockReset();
    vi.mocked(touchApiTokenLastUsed).mockReset();
  });

  test('authorizes a valid API token and updates lastUsedAt', async () => {
    vi.mocked(getApiTokenByHash).mockResolvedValue({
      id: 'tok-1',
      userId: 'user-1',
      name: 'agent-cli',
      tokenPrefix: rawApiToken.slice(0, 12),
      tokenHash: hashApiToken(rawApiToken),
      expiresAt: null,
      lastUsedAt: null,
      createdAt: new Date(),
    });
    mockUser();

    const result = await checkAuth(
      new Request('http://localhost/api/websites', {
        headers: { authorization: `Bearer ${rawApiToken}` },
      }),
    );

    expect(result).toMatchObject({
      user: { id: 'user-1' },
      apiToken: { id: 'tok-1', name: 'agent-cli' },
      twoFactorSetupPending: false,
    });
    expect(touchApiTokenLastUsed).toHaveBeenCalledWith('tok-1', expect.any(Date));
  });

  test('rejects an expired API token', async () => {
    vi.mocked(getApiTokenByHash).mockResolvedValue({
      id: 'tok-1',
      userId: 'user-1',
      name: 'expired',
      tokenPrefix: rawApiToken.slice(0, 12),
      tokenHash: hashApiToken(rawApiToken),
      expiresAt: new Date(Date.now() - 60_000),
      lastUsedAt: null,
      createdAt: new Date(),
    });

    const result = await checkAuth(
      new Request('http://localhost/api/websites', {
        headers: { authorization: `Bearer ${rawApiToken}` },
      }),
    );

    expect(result).toBeNull();
  });

  test('enforces read-only request boundaries for API tokens', () => {
    expect(isReadOnlyApiRequest(new Request('http://localhost/api/websites'))).toBe(true);
    expect(
      isReadOnlyApiRequest(new Request('http://localhost/api/reports/funnel', { method: 'POST' })),
    ).toBe(true);
    expect(
      isReadOnlyApiRequest(new Request('http://localhost/api/auth/verify', { method: 'POST' })),
    ).toBe(true);
    expect(
      isReadOnlyApiRequest(new Request('http://localhost/api/websites', { method: 'POST' })),
    ).toBe(false);
    expect(
      isReadOnlyApiRequest(new Request('http://localhost/api/websites/1', { method: 'DELETE' })),
    ).toBe(false);
    expect(isReadOnlyApiRequest(new Request('http://localhost/api/me/tokens'))).toBe(false);
    expect(
      isReadOnlyApiRequest(new Request('http://localhost/api/me/tokens/1', { method: 'DELETE' })),
    ).toBe(false);
    expect(isReadOnlyApiRequest(new Request('http://localhost/api/me/%74okens'))).toBe(false);
    expect(isReadOnlyApiRequest(new Request('http://localhost//api//ME//tokens/'))).toBe(false);
    expect(
      isReadOnlyApiRequest(new Request('http://localhost/api/websites/%2e%2e/me/tokens')),
    ).toBe(false);
    expect(isReadOnlyApiRequest(new Request('http://localhost/teams/team-1/api/me/tokens'))).toBe(
      false,
    );
    expect(isReadOnlyApiRequest(new Request('http://localhost/teams/a%2Fb/api/me/tokens'))).toBe(
      false,
    );
    expect(isReadOnlyApiRequest(new Request('http://localhost/api/me/%ZZ'))).toBe(false);
  });

  test('normalizes basePath and relative API_URL before checking API token routes', () => {
    const prevBasePath = process.env.basePath;
    const prevApiUrl = process.env.API_URL;
    process.env.basePath = '/analytics';
    process.env.API_URL = '/v1';

    try {
      expect(
        isReadOnlyApiRequest(new Request('http://localhost/analytics/teams/a%5Cb/v1/me/tokens')),
      ).toBe(false);
      expect(isReadOnlyApiRequest(new Request('http://localhost/analytics/v1/me/tokens'))).toBe(
        false,
      );
      expect(
        isReadOnlyApiRequest(
          new Request('http://localhost/analytics/teams/team-1/v1/reports/funnel', {
            method: 'POST',
          }),
        ),
      ).toBe(true);
    } finally {
      process.env.basePath = prevBasePath;
      process.env.API_URL = prevApiUrl;
    }
  });
});
