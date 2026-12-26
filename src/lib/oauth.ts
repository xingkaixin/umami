import { env } from 'cloudflare:workers';
import { OAuthAuthorizationServer } from '@cloudflare/workers-oauth-provider';
import { ROLES } from '@/lib/constants';
import { getUser } from '@/queries/drizzle/user';

export const READ_SCOPE = 'analytics:read';
export const OAUTH_SCOPES = [READ_SCOPE, 'offline_access'];

export function authorizationServer(issuer: string) {
  const mcp = `${issuer}/mcp`;

  return new OAuthAuthorizationServer<typeof env>({
    issuer,
    resources: [mcp, `${issuer}/api`],
    defaultResource: mcp,
    authorizeEndpoint: '/oauth/authorize',
    clientRegistrationEndpoint: '/oauth/register',
    clientIdMetadataDocumentEnabled: true,
    scopesSupported: OAUTH_SCOPES,
  });
}

export function oauthHelpers(request: Request) {
  return authorizationServer(new URL(request.url).origin).getOAuthApi(env);
}

export async function getOAuthUser(userId: string) {
  const user = await getUser(userId);
  if (!user) return null;

  const { id, username, role } = user;
  return { id, username, role, isAdmin: role === ROLES.admin };
}

export async function checkOAuthAccess(request: Request, token: string) {
  const { origin } = new URL(request.url);
  const access = await authorizationServer(origin).validateToken(`${origin}/api`, token, env);
  if (!access?.scope.includes(READ_SCOPE)) return null;

  const user = await getOAuthUser(access.userId);
  return user && { user, oauth: true };
}
