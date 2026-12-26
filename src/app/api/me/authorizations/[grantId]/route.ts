import { oauthHelpers } from '@/lib/oauth';
import { parseRequest } from '@/lib/request';
import { badRequest, forbidden, ok } from '@/lib/response';

export async function DELETE(
  request: Request,
  { params }: { params: Promise<{ grantId: string }> },
) {
  const { auth, error } = await parseRequest(request);
  if (error) return error();
  if (!auth.user || auth.apiToken || auth.shareToken) return forbidden();

  const { grantId } = await params;
  if (!/^[\w-]+$/.test(grantId)) return badRequest();
  await oauthHelpers(request).revokeGrant(grantId, auth.user.id);
  return ok();
}
