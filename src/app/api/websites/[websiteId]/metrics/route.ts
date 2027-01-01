import { z } from 'zod';
import { getMetricRows } from '@/lib/analytics';
import { getQueryFilters, parseRequest } from '@/lib/request';
import { badRequest, json, unauthorized } from '@/lib/response';
import { filterParams, searchParams, withDateRange } from '@/lib/schema';
import { canViewWebsiteSection } from '@/permissions';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ websiteId: string }> },
) {
  const schema = withDateRange({
    type: z.string(),
    limit: z.coerce.number().optional(),
    offset: z.coerce.number().optional(),
    ...searchParams,
    ...filterParams,
  });

  const { auth, query, error } = await parseRequest(request, schema, { allowOAuth: true });

  if (error) {
    return error();
  }

  const { websiteId } = await params;

  if (
    !(await canViewWebsiteSection(auth, websiteId, [
      'overview',
      'events',
      'sessions',
      'compare',
      'breakdown',
      'utm',
      'attribution',
    ]))
  ) {
    return unauthorized();
  }

  if (query.type === 'distinctId' && !(await canViewWebsiteSection(auth, websiteId, 'sessions'))) {
    return unauthorized();
  }

  const filters = await getQueryFilters(query, websiteId);
  const rows = await getMetricRows(websiteId, filters, query);
  return rows ? json(rows) : badRequest();
}
