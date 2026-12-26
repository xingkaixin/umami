import { getCompareDate } from '@/lib/date';
import { getQueryFilters, parseRequest } from '@/lib/request';
import { json, unauthorized } from '@/lib/response';
import { filterParams, timezoneParam, withDateRange } from '@/lib/schema';
import { canViewWebsiteSection } from '@/permissions';
import { getWebsiteStats } from '@/queries/sql';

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

  const { startDate, endDate } = getCompareDate(
    filters.compare ?? 'prev',
    filters.startDate,
    filters.endDate,
    new Date(),
    query.compareTimezone ?? filters.timezone,
  );

  const [data, comparison] = await Promise.all([
    getWebsiteStats(websiteId, filters),
    getWebsiteStats(websiteId, {
      ...filters,
      startDate,
      endDate,
    }),
  ]);

  return json({ ...data, comparison });
}
