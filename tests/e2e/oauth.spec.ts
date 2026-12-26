import { createHash, randomBytes, randomUUID } from 'node:crypto';
import { expect, test } from '@playwright/test';
import { umamiUser } from './helpers';

test.use({ trace: 'off' });

test('authorizes read-only MCP and API clients independently and revokes access', async ({
  page,
  request,
  baseURL,
}) => {
  const origin = new URL(baseURL).origin;
  const redirectUri = 'http://127.0.0.1:48133/callback';
  const name = `Test ${randomUUID()}`;
  await page.route(`${redirectUri}*`, route => route.fulfill({ body: 'Received' }));

  const challenge = await request.post('/mcp');
  expect(challenge.status()).toBe(401);
  expect(challenge.headers()['www-authenticate']).toContain(
    '/.well-known/oauth-protected-resource/mcp',
  );
  const metadata = await request.get('/.well-known/oauth-protected-resource/mcp');
  expect(await metadata.json()).toMatchObject({
    resource: `${origin}/mcp`,
    authorization_servers: [origin],
  });
  const registration = await request.post('/oauth/register', {
    data: {
      client_name: name,
      redirect_uris: [redirectUri],
      token_endpoint_auth_method: 'none',
      grant_types: ['authorization_code', 'refresh_token'],
    },
  });
  expect(registration.status()).toBe(201);
  const { client_id } = await registration.json();

  async function authorize(path: string, deny = false) {
    const resource = origin + path;
    const code_verifier = randomBytes(32).toString('base64url');
    const state = randomUUID();
    const query = new URLSearchParams({
      client_id,
      redirect_uri: redirectUri,
      resource,
      state,
      response_type: 'code',
      scope: 'analytics:read offline_access',
      code_challenge: createHash('sha256').update(code_verifier).digest('base64url'),
      code_challenge_method: 'S256',
    });
    await page.goto(`/oauth/authorize?${query}`);
    if (deny) {
      await page.getByTestId('input-username').locator('input').fill(umamiUser.username);
      await page.getByTestId('input-password').locator('input').fill(umamiUser.password);
      await page.getByTestId('button-submit').click();
      await page.getByRole('button', { name: 'Deny' }).click();
    } else {
      await page.getByTestId('oauth-allow').click();
    }
    await page.waitForURL(`${redirectUri}*`);
    const params = new URL(page.url()).searchParams;
    expect(params.get('state')).toBe(state);
    expect(params.get('iss')).toBe(origin);
    if (deny) {
      expect(params.get('error')).toBe('access_denied');
      expect(params.has('code')).toBe(false);
      return;
    }
    const token = await request.post('/oauth/token', {
      form: {
        client_id,
        code_verifier,
        resource,
        redirect_uri: redirectUri,
        grant_type: 'authorization_code',
        code: params.get('code'),
      },
    });
    expect(token.status()).toBe(200);
    const { refresh_token } = await token.json();
    const refresh = await request.post('/oauth/token', {
      form: { client_id, resource, grant_type: 'refresh_token', refresh_token },
    });
    expect(refresh.status()).toBe(200);
    const { access_token } = await refresh.json();
    return { Authorization: `Bearer ${access_token}` };
  }

  await authorize('/mcp', true);
  const mcp = await authorize('/mcp');
  const api = await authorize('/api');
  expect((await request.get('/api/websites', { headers: mcp })).status()).toBe(401);
  expect((await request.post('/mcp', { headers: api })).status()).toBe(401);
  expect((await request.get('/api/websites', { headers: api })).status()).toBe(200);
  expect((await request.get('/api/me/authorizations', { headers: api })).status()).toBe(401);
  const write = await request.post('/api/websites', {
    headers: api,
    data: { name, domain: 'unauthorized.example' },
  });
  expect(write.status()).toBe(401);

  async function rpc(method: string, params: object = {}) {
    const response = await request.post('/mcp', {
      headers: {
        ...mcp,
        Accept: 'application/json, text/event-stream',
        'MCP-Protocol-Version': '2025-11-25',
      },
      data: { jsonrpc: '2.0', id: 1, method, params },
    });
    expect(response.status()).toBe(200);
    const body = await response.text();
    const message = body.match(/^data: (.+)$/m)?.[1] ?? body;
    return JSON.parse(message).result;
  }
  const init = await rpc('initialize', {
    protocolVersion: '2025-11-25',
    clientInfo: { name: 'test', version: '1' },
    capabilities: { extensions: { 'io.modelcontextprotocol/skills': {} } },
  });
  expect(init.instructions).toContain('summary');
  const { tools } = await rpc('tools/list');
  expect(tools.map(tool => tool.name).sort()).toEqual([
    'active',
    'events',
    'metrics',
    'realtime',
    'stats',
    'summary',
    'trend',
    'websites',
  ]);
  expect(tools.every(tool => tool.annotations.readOnlyHint)).toBe(true);
  const listing = await rpc('tools/call', { name: 'websites', arguments: {} });
  expect(listing.structuredContent.websites).toBeInstanceOf(Array);
  const { skills } = await rpc('skills/list');
  const skill = await rpc('resources/read', { uri: skills[0].uri });
  expect(skill.contents[0].text).toContain('summary');

  await page.goto('/settings/security');
  const apps = page.getByTestId('authorized-app').filter({ hasText: name });
  const revoke = apps.getByRole('button', { name: 'Revoke access' });
  await expect(apps).toHaveCount(2);
  for (let remaining = 1; remaining >= 0; remaining--) {
    await revoke.first().click();
    await page.getByTestId('button-confirm').click();
    await expect(apps).toHaveCount(remaining);
  }
  expect((await request.post('/mcp', { headers: mcp })).status()).toBe(401);
  expect((await request.get('/api/websites', { headers: api })).status()).toBe(401);
});
