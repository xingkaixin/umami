import { z } from 'zod';
import { getAnalyticsRealtime, getRealtime } from '@/lib/analytics';
import { parseRequest } from '@/lib/request';
import { json, unauthorized } from '@/lib/response';
import { filterParams, timezoneParam, unitParam } from '@/lib/schema';
import { canViewWebsiteSection, canViewWebsiteSectionRows } from '@/permissions';

export async function GET(
  request: Request,
  { params }: { params: Promise<{ websiteId: string }> },
) {
  const schema = z.object({
    timezone: timezoneParam.optional(),
    unit: unitParam.optional(),
    ...filterParams,
  });

  const { auth, query, error } = await parseRequest(request, schema, { allowOAuth: true });

  if (error) {
    return error();
  }

  const { websiteId } = await params;

  const canViewRows = await canViewWebsiteSectionRows(auth, websiteId, 'realtime');

  if (!canViewRows && !(await canViewWebsiteSection(auth, websiteId, 'realtime'))) {
    return unauthorized();
  }

  if (auth.oauth) return json(await getAnalyticsRealtime(websiteId, query));

  const data = await getRealtime(websiteId, query);
  return json(canViewRows ? data : { ...data, events: [] });
}
