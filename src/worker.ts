import type { env } from 'cloudflare:workers';
import { insufficientScope, OAuthResourceServer } from '@cloudflare/workers-oauth-provider';
import type { ExecutionContext } from '@cloudflare/workers-types';
import vinext from 'vinext/server/fetch-handler';
import { authorizationServer, getOAuthUser, READ_SCOPE } from '@/lib/oauth';

function mcpResource(origin: string) {
  const server = authorizationServer(origin);
  return new OAuthResourceServer<typeof env>({
    resourceMetadata: { resource: `${origin}/mcp`, authorization_servers: [origin] },
    requiredScopes: [READ_SCOPE],
    validateToken: bindings => async (resource, token) => {
      const access = await server.validateToken(resource, token, bindings);
      if (!access || !(await getOAuthUser(access.userId))) return null;
      return access;
    },
    handler: {
      async fetch(request, _env, { auth }) {
        if (!auth.scope.includes(READ_SCOPE)) return insufficientScope(auth, [READ_SCOPE]);
        const { handleMcp } = await import('@/mcp/server');
        return handleMcp(request, auth.userId);
      },
    },
  });
}

export default {
  fetch(request: Request, bindings: typeof env, ctx: ExecutionContext) {
    const { pathname, origin } = new URL(request.url);
    switch (pathname) {
      case '/.well-known/oauth-authorization-server':
      case '/oauth/register':
      case '/oauth/token':
        return authorizationServer(origin).fetch(request, bindings, ctx);
      case '/.well-known/oauth-protected-resource':
        return mcpResource(origin).fetch(
          new Request(`${origin}${pathname}/mcp`, request),
          bindings,
          ctx,
        );
      case '/.well-known/oauth-protected-resource/mcp':
      case '/mcp': {
        const from = request.headers.get('origin');
        if (pathname === '/mcp' && from && from !== origin) {
          return new Response('Forbidden origin', { status: 403 });
        }
        return mcpResource(origin).fetch(request, bindings, ctx);
      }
      default:
        return vinext.fetch(request, bindings, ctx);
    }
  },
};
