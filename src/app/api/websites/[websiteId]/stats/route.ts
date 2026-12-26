import { getStatsWithComparison } from '@/lib/analytics';
import { getQueryFilters, parseRequest } from '@/lib/request';
import { json, unauthorized } from '@/lib/response';
import { filterParams, timezoneParam, withDateRange } from '@/lib/schema';
import { canViewWebsiteSection } from '@/permissions';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ websiteId: string }> },
) {
  const schema = withDateRange({
    compareTimezone: timezoneParam.optional(),
    ...filterParams,
  });

  const { auth, query, error } = await parseRequest(request, schema, { allowOAuth: true });

  if (error) {
    return error();
  }

  const { websiteId } = await params;

  if (!(await canViewWebsiteSection(auth, websiteId, ['overview', 'compare']))) {
    return unauthorized();
  }

  const filters = await getQueryFilters(query, websiteId);

  return json(await getStatsWithComparison(websiteId, filters, query.compareTimezone));
}
