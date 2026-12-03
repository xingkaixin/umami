import { beforeEach, expect, test, vi } from 'vitest';
import { parseRequest } from '@/lib/request';
import { canViewLink } from '@/permissions';
import { getSharesByEntityId } from '@/queries/drizzle';
import { GET } from './route';

vi.mock('@/lib/request', () => ({
  parseRequest: vi.fn(),
}));

vi.mock('@/permissions', () => ({
  canUpdateLink: vi.fn(),
  canViewLink: vi.fn(),
}));

vi.mock('@/queries/drizzle', () => ({
  createShare: vi.fn(),
  getSharesByEntityId: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(parseRequest).mockReset();
  vi.mocked(canViewLink).mockReset();
  vi.mocked(getSharesByEntityId).mockReset();
});

test('rejects listing link shares when authenticated only via a share token', async () => {
  vi.mocked(parseRequest).mockResolvedValue({
    auth: { user: null, shareToken: { linkId: 'link-1' } },
    query: {},
  } as any);
  vi.mocked(canViewLink).mockResolvedValue(false);

  const response = await GET(new Request('http://localhost/api/links/link-1/shares'), {
    params: Promise.resolve({ linkId: 'link-1' }),
  });

  expect(response.status).toBe(401);
  expect(canViewLink).toHaveBeenCalledWith({ user: null }, 'link-1');
  expect(getSharesByEntityId).not.toHaveBeenCalled();
});

test('lists link shares for a signed-in user with access', async () => {
  const user = { id: 'user-1', role: 'user', isAdmin: false };
  vi.mocked(parseRequest).mockResolvedValue({
    auth: { user, shareToken: { linkId: 'link-1' } },
    query: { page: 1, pageSize: 20 },
  } as any);
  vi.mocked(canViewLink).mockResolvedValue(true);
  vi.mocked(getSharesByEntityId).mockResolvedValue({ data: [], count: 0 } as any);

  const response = await GET(new Request('http://localhost/api/links/link-1/shares'), {
    params: Promise.resolve({ linkId: 'link-1' }),
  });

  expect(response.status).toBe(200);
  expect(canViewLink).toHaveBeenCalledWith({ user }, 'link-1');
});
