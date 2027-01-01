import { z } from 'zod';
import { isUniqueConstraintError } from '@/db/errors';
import { uuid } from '@/lib/crypto';
import { isEntityIdInUse } from '@/lib/entity';
import { getQueryFilters, parseRequest } from '@/lib/request';
import { badRequest, json, serverError, unauthorized } from '@/lib/response';
import { pagingParams, searchParams, sortingParams } from '@/lib/schema';
import { isValidLinkUrl } from '@/lib/url';
import { canCreateTeamWebsite, canCreateWebsite } from '@/permissions';
import { createLink, getUserLinks } from '@/queries/drizzle';

export async function GET(request: Request) {
  const schema = z.object({
    ...pagingParams,
    ...searchParams,
    ...sortingParams,
  });

  const { auth, query, error } = await parseRequest(request, schema);

  if (error) {
    return error();
  }

  const filters = await getQueryFilters(query);

  const links = await getUserLinks(auth.user.id, filters);

  return json(links);
}

export async function POST(request: Request) {
  const schema = z.object({
    name: z.string().max(100),
    url: z.string().trim().max(500).refine(isValidLinkUrl, { message: 'Invalid URL.' }),
    slug: z.string().min(8).max(100),
    teamId: z.string().nullable().optional(),
    id: z.uuid().nullable().optional(),
  });

  const { auth, body, error } = await parseRequest(request, schema);

  if (error) {
    return error();
  }

  const { id, name, url, slug, teamId } = body;

  if ((teamId && !(await canCreateTeamWebsite(auth, teamId))) || !(await canCreateWebsite(auth))) {
    return unauthorized();
  }

  if (id && (await isEntityIdInUse(id))) {
    return badRequest({ message: 'ID already in use.' });
  }

  const data: any = {
    id: id ?? uuid(),
    name,
    url,
    slug,
    teamId,
  };

  if (!teamId) {
    data.userId = auth.user.id;
  }

  try {
    return json(await createLink(data));
  } catch (e) {
    if (isUniqueConstraintError(e, 'link.slug')) {
      return badRequest({ code: 'duplicate-slug', message: 'That slug is already taken.' });
    }
    return serverError(e);
  }
}
