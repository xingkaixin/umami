import { parseRequest } from '@/lib/request';
import { json } from '@/lib/response';
import { getTwoFactorStatus } from '@/lib/two-factor/status';
import { getAllUserTeams } from '@/queries/drizzle';

export async function POST(request: Request) {
  const { auth, error } = await parseRequest(request, null, {
    allowTwoFactorSetup: true,
    allowOAuth: true,
  });

  if (error) {
    return error();
  }

  if (auth.oauth) return json(auth.user);

  const [teams, twoFactorStatus] = await Promise.all([
    getAllUserTeams(auth.user.id),
    getTwoFactorStatus(auth.user.id),
  ]);

  return json({ ...auth.user, teams, twoFactorStatus });
}
