import { getCompareDate } from '@/lib/date';
import { getQueryFilters, parseRequest } from '@/lib/request';
import { json, unauthorized } from '@/lib/response';
import { filterParams, withDateRange } from '@/lib/schema';
import { canViewWebsiteSection } from '@/permissions';
import { getPageviewAndSessionStats } from '@/queries/sql';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ websiteId: string }> },
) {
  const schema = withDateRange({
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

  if (filters.compare) {
    const { startDate: compareStartDate, endDate: compareEndDate } = getCompareDate(
      filters.compare,
      filters.startDate,
      filters.endDate,
      undefined,
      filters.timezone,
    );

    const [current, compare] = await Promise.all([
      getPageviewAndSessionStats(websiteId, filters),
      getPageviewAndSessionStats(websiteId, {
        ...filters,
        startDate: compareStartDate,
        endDate: compareEndDate,
      }),
    ]);

    return json({
      pageviews: current.pageviews,
      sessions: current.sessions,
      startDate: filters.startDate,
      endDate: filters.endDate,
      compare: {
        pageviews: compare.pageviews,
        sessions: compare.sessions,
        startDate: compareStartDate,
        endDate: compareEndDate,
      },
    });
  }

  const { pageviews, sessions } = await getPageviewAndSessionStats(websiteId, filters);

  return json({ pageviews, sessions });
}
