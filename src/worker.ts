import type { env } from 'cloudflare:workers';
import type { ExecutionContext } from '@cloudflare/workers-types';
import vinext from 'vinext/server/fetch-handler';
import { authorizationServer } from '@/lib/oauth';

export default {
  fetch(request: Request, bindings: typeof env, ctx: ExecutionContext) {
    const { pathname, origin } = new URL(request.url);

    switch (pathname) {
      case '/.well-known/oauth-authorization-server':
      case '/oauth/register':
      case '/oauth/token':
        return authorizationServer(origin).fetch(request, bindings, ctx);
      default:
        return vinext.fetch(request, bindings, ctx);
    }
  },
};
