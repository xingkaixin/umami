import { beforeEach, expect, test, vi } from 'vitest';
import { parseRequest } from '@/lib/request';
import { canViewBoard } from '@/permissions';
import { getSharesByEntityId } from '@/queries/drizzle';
import { GET } from './route';

vi.mock('@/lib/request', () => ({
  parseRequest: vi.fn(),
}));

vi.mock('@/permissions', () => ({
  canUpdateBoard: vi.fn(),
  canViewBoard: vi.fn(),
}));

vi.mock('@/queries/drizzle', () => ({
  createShare: vi.fn(),
  getSharesByEntityId: vi.fn(),
}));

beforeEach(() => {
  vi.mocked(parseRequest).mockReset();
  vi.mocked(canViewBoard).mockReset();
  vi.mocked(getSharesByEntityId).mockReset();
});

test('rejects listing board shares when authenticated only via a share token', async () => {
  vi.mocked(parseRequest).mockResolvedValue({
    auth: { user: null, shareToken: { boardId: 'board-1' } },
    query: {},
  } as any);
  vi.mocked(canViewBoard).mockResolvedValue(false);

  const response = await GET(new Request('http://localhost/api/boards/board-1/shares'), {
    params: Promise.resolve({ boardId: 'board-1' }),
  });

  expect(response.status).toBe(401);
  expect(canViewBoard).toHaveBeenCalledWith({ user: null }, 'board-1');
  expect(getSharesByEntityId).not.toHaveBeenCalled();
});

test('lists board shares for a signed-in user with access', async () => {
  const user = { id: 'user-1', role: 'user', isAdmin: false };
  vi.mocked(parseRequest).mockResolvedValue({
    auth: { user, shareToken: { boardId: 'board-1' } },
    query: { page: 1, pageSize: 20 },
  } as any);
  vi.mocked(canViewBoard).mockResolvedValue(true);
  vi.mocked(getSharesByEntityId).mockResolvedValue({ data: [], count: 0 } as any);

  const response = await GET(new Request('http://localhost/api/boards/board-1/shares'), {
    params: Promise.resolve({ boardId: 'board-1' }),
  });

  expect(response.status).toBe(200);
  expect(canViewBoard).toHaveBeenCalledWith({ user }, 'board-1');
});
