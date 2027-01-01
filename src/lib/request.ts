import { z } from 'zod';
import { isReadOnlyApiRequest } from '@/lib/api-token';
import { checkAuth } from '@/lib/auth';
import { DEFAULT_PAGE_SIZE, FILTER_COLUMNS, OPERATORS } from '@/lib/constants';
import {
  getAllowedUnits,
  getMinimumUnit,
  getPeriodDateRange,
  maxDate,
  parseDateRange,
} from '@/lib/date';
import { fetchWebsite } from '@/lib/load';
import {
  filtersArrayToObject,
  getFreeFilterKey,
  parseSessionPropertyFilters,
  parseUniversalEventPropertyFilters,
} from '@/lib/params';
import { badRequest, forbidden, unauthorized } from '@/lib/response';
import {
  allowShareFilter,
  allowShareSection,
  excludeShareFilterParam,
  isVisitorFilterParam,
} from '@/lib/share';
import type { QueryFilters } from '@/lib/types';
import { getWebsiteSegment } from '@/queries/drizzle';

export async function parseRequest(
  request: Request,
  schema?: any,
  options?: {
    skipAuth?: boolean;
    allowOAuth?: boolean;
    allowTwoFactorSetup?: boolean;
    keepParams?: string[];
  },
): Promise<any> {
  const url = new URL(request.url);
  let query = Object.fromEntries(url.searchParams);
  const isGet = request.method === 'GET' || request.method === 'HEAD';
  let body = isGet ? undefined : await getJsonBody(request);
  let error: () => undefined | undefined | Response;
  let auth = null;

  if (schema) {
    const rawQuery = query;
    const result = schema.safeParse(isGet ? query : body);

    if (!result.success) {
      error = () => badRequest(z.treeifyError(result.error));
    } else if (isGet) {
      query = result.data;

      // Re-add dynamic params stripped by Zod schema: suffixed filter params (browser1, os2)
      for (const key of Object.keys(rawQuery)) {
        if (
          (/\d+$/.test(key) || /^pf_/.test(key) || /^epf\d+$/.test(key) || /^spf\d+$/.test(key)) &&
          !(key in query)
        ) {
          query[key] = rawQuery[key];
        }
      }
    } else {
      body = result.data;
    }
  }

  if (!options?.skipAuth && !error) {
    auth = await checkAuth(request, options?.allowOAuth);

    if (!auth) {
      error = () => unauthorized();
    } else if (auth.apiToken && !isReadOnlyApiRequest(request)) {
      error = () =>
        forbidden({
          code: 'read-only-token',
          message: 'API tokens are read-only',
        });
    } else if (auth.twoFactorSetupPending && !options?.allowTwoFactorSetup) {
      error = () =>
        forbidden({
          code: 'two-factor-error-setup-required',
          message: 'Two-factor authentication setup is required',
        });
    }

    if (auth?.shareToken && !allowShareFilter(auth.shareToken.parameters)) {
      removeFilterParams(query, excludeShareFilterParam, options?.keepParams);
      removeFilterParams(body?.filters, excludeShareFilterParam);
    } else if (auth?.shareToken && !allowShareSection(auth.shareToken, 'sessions')) {
      removeFilterParams(query, isVisitorFilterParam, options?.keepParams);
      removeFilterParams(body?.filters, isVisitorFilterParam);
    }
  }

  return { url, query, body, auth, error };
}

function removeFilterParams(
  params: Record<string, any> | undefined,
  exclude: (key: string) => boolean,
  keepParams: string[] = [],
) {
  for (const key of Object.keys(params ?? {})) {
    if (exclude(key) && !keepParams.includes(key)) {
      delete params[key];
    }
  }
}

export async function getJsonBody(request: Request) {
  try {
    return await request.clone().json();
  } catch {
    return undefined;
  }
}

export function getRequestDateRange(query: Record<string, string>) {
  const { startAt, endAt, unit, timezone } = query;

  const startDate = new Date(+startAt);
  const endDate = new Date(+endAt);

  return {
    startDate,
    endDate,
    timezone,
    unit: getAllowedUnits(startDate, endDate).includes(unit)
      ? unit
      : getMinimumUnit(startDate, endDate),
  };
}

export function resolvePeriodDateRange(params: Record<string, any>, now = new Date()) {
  if (!params.period) {
    return params;
  }

  const timezone = params.timezone || 'UTC';
  const { startDate, endDate } = getPeriodDateRange(params.period, timezone, now);

  return { ...params, startAt: +startDate, endAt: +endDate, timezone };
}

export function getRequestFilters(query: Record<string, any>) {
  const result: Record<string, any> = {};

  for (const key of Object.keys(query)) {
    const baseName = key.replace(/\d+$/, '');
    if (baseName in FILTER_COLUMNS) {
      result[key] = query[key];
    }
  }

  return result;
}

export async function setWebsiteDate(websiteId: string, data: Record<string, any>) {
  const website = await fetchWebsite(websiteId);
  if (website?.resetAt) {
    data.startDate = maxDate(data.startDate, new Date(website?.resetAt));
  }

  return data;
}

export async function getQueryFilters(
  params: Record<string, any>,
  websiteId?: string,
): Promise<QueryFilters> {
  const dateRange = getRequestDateRange(resolvePeriodDateRange(params));
  const filters = getRequestFilters(params);
  const eventPropertyFilters = parseUniversalEventPropertyFilters(params);
  const sessionPropertyFilters = parseSessionPropertyFilters(params);

  const segmentKeys: string[] = [];
  let segmentMatch: QueryFilters['segmentMatch'];

  if (websiteId) {
    await setWebsiteDate(websiteId, dateRange);

    if (params.segment) {
      const segmentParams = (await getWebsiteSegment(websiteId, params.segment))
        ?.parameters as Record<string, any>;
      const segmentFilters = getRequestFilters(filtersArrayToObject(segmentParams.filters));

      // Stored filter names are free-form; without getRequestFilters a filter named e.g. "timezone"
      // would replace the validated request value.
      for (const [name, value] of Object.entries(segmentFilters)) {
        const key = getFreeFilterKey(filters, name);

        filters[key] = value;
        segmentKeys.push(key);
      }

      segmentMatch = segmentParams.match;
      sessionPropertyFilters.push(...(segmentParams.sessionPropertyFilters ?? []));
    }

    if (params.cohort) {
      const cohortParams = (await getWebsiteSegment(websiteId, params.cohort))
        ?.parameters as Record<string, any>;

      const range = parseDateRange(cohortParams?.dateRange);
      if (!range) {
        throw new Error('This cohort has an invalid date range and must be updated.');
      }
      const { startDate, endDate } = range;

      const cohortFilters = (cohortParams.filters ?? []).map(({ name, ...props }) => ({
        ...props,
        name: `cohort_${name}`,
      }));

      // The action must keep the unsuffixed key when another filter uses the same field.
      cohortFilters.unshift({
        name: `cohort_${cohortParams.action.type}`,
        operator: OPERATORS.equals,
        value: [cohortParams.action.value],
      });

      Object.assign(filters, {
        ...filtersArrayToObject(cohortFilters),
        cohort_startDate: startDate,
        cohort_endDate: endDate,
        ...(cohortParams.match && {
          cohort_match: cohortParams.match,
          cohort_actionName: `cohort_${cohortParams.action.type}`,
        }),
      });
    }

    if (params.excludeBounce) {
      Object.assign(filters, { excludeBounce: true });
    }
  }

  return {
    ...dateRange,
    ...filters,
    match: params?.match,
    segmentKeys,
    segmentMatch,
    minDuration: params?.minDuration,
    eventPropertyFilters,
    sessionPropertyFilters,
    page: params?.page,
    pageSize: params?.pageSize ? params?.pageSize || DEFAULT_PAGE_SIZE : undefined,
    orderBy: params?.orderBy,
    sortDescending: params?.sortDescending,
    search: params?.search,
    compare: params?.compare,
    maxResults: params?.maxResults,
  };
}
