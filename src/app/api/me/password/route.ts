import { z } from 'zod';
import { hash, secret } from '@/lib/crypto';
import { createSecureToken } from '@/lib/jwt';
import { checkPassword, hashPassword } from '@/lib/password';
import { parseRequest } from '@/lib/request';
import { badRequest, json, notFound } from '@/lib/response';
import { getUser, updateUser } from '@/queries/drizzle/user';

export async function POST(request: Request) {
  const schema = z.object({
    currentPassword: z.string(),
    newPassword: z.string().min(8),
  });

  const { auth, body, error } = await parseRequest(request, schema);

  if (error) {
    return error();
  }

  const userId = auth.user.id;
  const { currentPassword, newPassword } = body;

  const user = await getUser(userId, { includePassword: true });

  if (!user) {
    return notFound();
  }

  if (!(await checkPassword(currentPassword, user.password))) {
    return badRequest({ message: 'Current password is incorrect' });
  }

  const password = await hashPassword(newPassword);

  const updated = await updateUser(userId, { password });
  const token = createSecureToken({ userId, role: user.role, pwd: hash(password) }, secret());

  return json({ ...updated, token });
}
