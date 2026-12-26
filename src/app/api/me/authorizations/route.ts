import { oauthHelpers } from '@/lib/oauth';
import { parseRequest } from '@/lib/request';
import { forbidden, json } from '@/lib/response';

export async function GET(request: Request) {
  const { auth, error } = await parseRequest(request);
  if (error) return error();
  if (!auth.user || auth.apiToken || auth.shareToken) return forbidden();

  const oauth = oauthHelpers(request);
  const grants = [];
  let cursor: string | undefined;
  do {
    const page = await oauth.listUserGrants(auth.user.id, { cursor });
    for (const grant of page.items) {
      grants.push({
        id: grant.id,
        name: grant.metadata.clientName,
        domain: grant.metadata.clientDomain,
        resource: grant.resource,
        createdAt: grant.createdAt * 1000,
        expiresAt: grant.expiresAt && grant.expiresAt * 1000,
      });
    }
    cursor = page.cursor;
  } while (cursor);

  return json({ data: grants.sort((a, b) => b.createdAt - a.createdAt) });
}
