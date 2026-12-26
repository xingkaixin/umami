import { Temporal } from '@js-temporal/polyfill';
import type { getAnalyticsWebsites } from '@/lib/analytics';

type Website = Awaited<ReturnType<typeof getAnalyticsWebsites>>['data'][number];

export class InputError extends Error {}

function normalize(value: string) {
  return value
    .trim()
    .toLowerCase()
    .replace(/^https?:\/\//, '')
    .replace(/\/$/, '');
}

export function matchWebsite(websites: Website[], site: string) {
  const ref = normalize(site);
  const byId = websites.find(row => row.id.toLowerCase() === ref);
  if (byId) return byId;

  const exact = websites.filter(
    row => normalize(row.domain) === ref || normalize(row.name) === ref,
  );
  const matches = exact.length
    ? exact
    : websites.filter(
        row => normalize(row.domain).includes(ref) || normalize(row.name).includes(ref),
      );
  if (!matches.length || !ref)
    throw new InputError('No matching website. Use websites to list available sites.');
  if (matches.length > 1) {
    throw new InputError(
      'Multiple websites match. Use a website ID from websites: ' +
        matches.map(row => `${row.name} (${row.domain}, ${row.id})`).join(', '),
    );
  }
  return matches[0];
}

interface RangeInput {
  timezone: string;
  range?: string;
  from?: string;
  to?: string;
  unit?: string;
}

function boundary(value: string, timezone: string, end = false) {
  if (/^\d{4}-\d{2}-\d{2}$/.test(value)) {
    const day = Temporal.PlainDate.from(value);
    return end
      ? day.add({ days: 1 }).toZonedDateTime(timezone).subtract({ milliseconds: 1 })
      : day.toZonedDateTime(timezone);
  }
  return Temporal.Instant.from(value).toZonedDateTimeISO(timezone);
}

export function resolveWindow(
  { timezone, range = '7d', from, to, unit }: RangeInput,
  now = Date.now(),
) {
  const current = Temporal.Instant.fromEpochMilliseconds(now).toZonedDateTimeISO(timezone);
  const today = current.startOfDay();
  let start: Temporal.ZonedDateTime;
  let end = current;
  if (from || to) {
    if (!from) throw new InputError('Provide from when using to.');
    start = boundary(from, timezone);
    if (to) end = boundary(to, timezone, true);
    range = `${start.toPlainDate()}..${end.toPlainDate()}`;
  } else {
    switch (range) {
      case 'today':
        start = today;
        break;
      case 'yesterday':
        start = today.subtract({ days: 1 });
        end = today.subtract({ milliseconds: 1 });
        break;
      case 'this-week':
        start = today.subtract({ days: today.dayOfWeek - 1 });
        break;
      case 'this-month':
        start = today.with({ day: 1 });
        break;
      case 'this-year':
        start = today.with({ month: 1, day: 1 });
        break;
      default: {
        const match = /^([1-9]\d*)([hd])$/.exec(range);
        if (!match)
          throw new InputError(
            'Use a range like 24h, 7d, today, yesterday, this-week, this-month or this-year.',
          );
        start = current.subtract(match[2] === 'h' ? { hours: +match[1] } : { days: +match[1] });
      }
    }
  }
  const startAt = start.epochMilliseconds;
  const endAt = end.epochMilliseconds;
  const hours = (endAt - startAt) / 3600000;
  if (hours <= 0) throw new InputError('End time must be after start time.');
  return {
    startAt,
    endAt,
    range,
    timezone,
    unit: unit ?? (hours <= 48 ? 'hour' : hours <= 90 * 24 ? 'day' : 'month'),
  };
}
