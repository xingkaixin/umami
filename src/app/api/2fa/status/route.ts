import { parseRequest } from '@/lib/request';
import { json } from '@/lib/response';
import { getTwoFactorStatus } from '@/lib/two-factor/status';

export async function GET(request: Request) {
  const { auth, error } = await parseRequest(request, null, { allowTwoFactorSetup: true });
  if (error) return error();

  return json(await getTwoFactorStatus(auth.user.id));
}
