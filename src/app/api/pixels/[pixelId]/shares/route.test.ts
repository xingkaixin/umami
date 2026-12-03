import { beforeEach, expect, test, vi } from 'vitest';
import { parseRequest } from '@/lib/request';
import { canViewPixel } from '@/permissions';
import { getSharesByEntityId } from '@/queries/drizzle';
import { GET } from './route';

vi.mock('@/lib/request', () => ({
  parseRequest: vi.fn(),
}));

vi.mock('@/permissions', () => ({
  canUpdatePixel: vi.fn(),
  canViewPixel: vi.fn(),
}));

vi.mock('@/queries/drizzle', () => ({
  createShare: vi.fn(),
  getSharesByEntityId: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(parseRequest).mockReset();
  vi.mocked(canViewPixel).mockReset();
  vi.mocked(getSharesByEntityId).mockReset();
});

test('rejects listing pixel shares when authenticated only via a share token', async () => {
  vi.mocked(parseRequest).mockResolvedValue({
    auth: { user: null, shareToken: { pixelId: 'pixel-1' } },
    query: {},
  } as any);
  vi.mocked(canViewPixel).mockResolvedValue(false);

  const response = await GET(new Request('http://localhost/api/pixels/pixel-1/shares'), {
    params: Promise.resolve({ pixelId: 'pixel-1' }),
  });

  expect(response.status).toBe(401);
  expect(canViewPixel).toHaveBeenCalledWith({ user: null }, 'pixel-1');
  expect(getSharesByEntityId).not.toHaveBeenCalled();
});

test('lists pixel shares for a signed-in user with access', async () => {
  const user = { id: 'user-1', role: 'user', isAdmin: false };
  vi.mocked(parseRequest).mockResolvedValue({
    auth: { user, shareToken: { pixelId: 'pixel-1' } },
    query: { page: 1, pageSize: 20 },
  } as any);
  vi.mocked(canViewPixel).mockResolvedValue(true);
  vi.mocked(getSharesByEntityId).mockResolvedValue({ data: [], count: 0 } as any);

  const response = await GET(new Request('http://localhost/api/pixels/pixel-1/shares'), {
    params: Promise.resolve({ pixelId: 'pixel-1' }),
  });

  expect(response.status).toBe(200);
  expect(canViewPixel).toHaveBeenCalledWith({ user }, 'pixel-1');
});
