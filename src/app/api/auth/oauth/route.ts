import {
  AuthorizationError,
  authorizationErrorRedirect,
  CimdFetchError,
} from '@cloudflare/workers-oauth-provider';
import { z } from 'zod';
import { OAUTH_SCOPES, oauthHelpers, READ_SCOPE } from '@/lib/oauth';
import { parseRequest } from '@/lib/request';
import { badRequest, forbidden, json } from '@/lib/response';
import { getTwoFactorStatus } from '@/lib/two-factor/status';

const schema = z.discriminatedUnion('action', [
  z.object({ action: z.literal('begin'), query: z.string() }),
  z.object({ action: z.enum(['approve', 'deny']), handle: z.string().min(1) }),
]);

export async function POST(request: Request) {
  const { auth, body, error, url } = await parseRequest(request, schema);
  if (error) return error();
  if (!auth.user || auth.apiToken || auth.shareToken) return forbidden();

  const status = await getTwoFactorStatus(auth.user.id);
  if (status.isRequired && !status.isEnabled) {
    return forbidden({ code: 'two-factor-error-setup-required' });
  }

  const oauth = oauthHelpers(request);
  try {
    if (body.action === 'begin') {
      const authorizeURL = new URL('/oauth/authorize', url);
      authorizeURL.search = body.query;
      const params = await oauth.parseAuthRequest(new Request(authorizeURL));

      if (!params.codeChallenge || params.codeChallengeMethod !== 'S256') {
        return json({
          redirectTo: authorizationErrorRedirect(params, 'invalid_request', 'PKCE S256 required'),
        });
      }
      if (params.scope.some(scope => !OAUTH_SCOPES.includes(scope))) {
        return json({ redirectTo: authorizationErrorRedirect(params, 'invalid_scope') });
      }
      if (!params.scope.includes(READ_SCOPE)) params.scope.push(READ_SCOPE);

      const { clientName, clientDomain, redirectHost, redirectIsLoopback } =
        await oauth.describeConsent(params);
      const { handle, headers } = await oauth.beginConsent(params);
      return Response.json(
        {
          handle,
          clientName,
          clientDomain,
          redirectHost,
          redirectIsLoopback,
          resource: params.resource,
        },
        { headers },
      );
    }

    if (body.action === 'deny') {
      const { redirectTo, headers } = await oauth.denyConsent(request, body.handle);
      headers.delete('Location');
      return Response.json({ redirectTo }, { headers });
    }

    const approved = await oauth.approveConsent(request, body.handle);
    const { clientName, clientDomain } = await oauth.describeConsent(approved.request);
    const { redirectTo } = await oauth.completeAuthorization({
      request: approved.request,
      userId: auth.user.id,
      scope: approved.request.scope,
      metadata: { clientName, clientDomain },
      props: {},
    });
    return Response.json({ redirectTo }, { headers: approved.headers });
  } catch (err) {
    if (err instanceof AuthorizationError && err.redirectTo) {
      return json({ redirectTo: err.redirectTo });
    }
    if (err instanceof AuthorizationError || err instanceof CimdFetchError) {
      return badRequest({
        code: 'oauth-invalid-request',
        message: 'Start authorization again from the app.',
      });
    }
    throw err;
  }
}
