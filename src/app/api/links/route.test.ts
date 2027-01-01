import { beforeEach, expect, test, vi } from 'vitest';
import { parseRequest } from '@/lib/request';
import { canCreateTeamWebsite, canCreateWebsite } from '@/permissions';
import { createLink } from '@/queries/drizzle';
import { POST } from './route';

vi.mock('@/lib/request', () => ({
  getQueryFilters: vi.fn(),
  parseRequest: vi.fn(),
}));

vi.mock('@/permissions', () => ({
  canCreateTeamWebsite: vi.fn(),
  canCreateWebsite: vi.fn(),
}));

vi.mock('@/queries/drizzle', () => ({
  createLink: vi.fn(),
  getUserLinks: vi.fn(),
}));

const parseRequestMock = vi.mocked(parseRequest);
const canCreateTeamWebsiteMock = vi.mocked(canCreateTeamWebsite);
const canCreateWebsiteMock = vi.mocked(canCreateWebsite);
const createLinkMock = vi.mocked(createLink);

beforeEach(() => {
  parseRequestMock.mockReset();
  canCreateTeamWebsiteMock.mockReset();
  canCreateWebsiteMock.mockReset();
  createLinkMock.mockReset();
});

test('POST requires link slugs to be at least 8 characters so create matches edit validation', async () => {
  parseRequestMock.mockResolvedValue({
    auth: {
      user: {
        id: 'user-1',
      },
    },
    body: {
      name: 'Docs',
      url: 'https://example.com',
      slug: 'abcdefgh',
    },
    error: undefined,
  });
  canCreateWebsiteMock.mockResolvedValue(true);
  createLinkMock.mockResolvedValue({ id: 'link-1' } as any);

  const response = await POST(new Request('http://localhost/api/links', { method: 'POST' }));
  const schema = parseRequestMock.mock.calls[0][1] as {
    safeParse: (value: unknown) => { success: boolean };
  };

  expect(
    schema.safeParse({ name: 'Docs', url: 'https://example.com', slug: '1234567' }).success,
  ).toBe(false);
  expect(
    schema.safeParse({ name: 'Docs', url: 'https://example.com', slug: '12345678' }).success,
  ).toBe(true);
  expect(createLinkMock).toHaveBeenCalledWith({
    id: expect.any(String),
    name: 'Docs',
    url: 'https://example.com',
    slug: 'abcdefgh',
    teamId: undefined,
    userId: 'user-1',
  });
  expect(response.status).toBe(200);
});

test('POST rejects script, local-content and credential-bearing destinations', async () => {
  parseRequestMock.mockResolvedValue({ error: () => new Response(null, { status: 400 }) });
  await POST(new Request('http://localhost/api/links', { method: 'POST' }));
  const schema = parseRequestMock.mock.calls[0][1];

  for (const url of [
    'javascript:alert(1)',
    'java\tscript:alert(1)',
    'data:text/html,test',
    'vbscript:msgbox(1)',
    'file:///tmp/example',
    'blob:https://example.com/recording',
    'https://trusted.example@other.example/path',
  ]) {
    expect(schema.safeParse({ name: 'Docs', url, slug: 'abcdefgh' }).success, url).toBe(false);
  }
});

test('reports duplicate slugs when creating a link', async () => {
  parseRequestMock.mockResolvedValue({
    auth: { user: { id: 'user-1' } },
    body: { slug: 'abcdefgh' },
  });
  canCreateWebsiteMock.mockResolvedValue(true);
  createLinkMock.mockRejectedValue(new Error('UNIQUE constraint failed: link.slug'));
  const response = await POST(new Request('http://localhost/api/links', { method: 'POST' }));
  expect(response.status).toBe(400);
  expect(await response.json()).toMatchObject({ error: { code: 'duplicate-slug' } });
});
