import { ENTITY_TYPE, FILTER_COLUMNS } from './constants';
import type { ShareParameters, ShareTheme } from './types';

const SHARE_SECTIONS = [
  'overview',
  'events',
  'sessions',
  'realtime',
  'performance',
  'compare',
  'breakdown',
  'goals',
  'funnels',
  'journeys',
  'retention',
  'utm',
  'revenue',
  'attribution',
] as const;

export type ShareSection = (typeof SHARE_SECTIONS)[number];

export function allowShareSection(
  { shareType, parameters }: { shareType?: number; parameters?: ShareParameters },
  section: ShareSection,
) {
  if (shareType === ENTITY_TYPE.board && section === 'sessions') return false;
  const hasFlags = SHARE_SECTIONS.some(key => typeof parameters?.[key] === 'boolean');
  return !hasFlags || parameters[section] === true;
}

export function isVisitorFilterParam(key: string) {
  return /^(distinctId\d*|spf\d+)$/.test(key);
}

const FILTER_QUERY_PARAMS = new Set(['cohort', 'excludeBounce', 'match', 'segment']);
const PROPERTY_FILTER_PARAM = /^(pf_|[es]pf\d+$)/;

export function allowShareFilter(parameters?: ShareParameters | null) {
  return parameters?.allowFilter !== false;
}

export function getShareTheme(parameters?: ShareParameters | null): ShareTheme | undefined {
  return parameters?.theme === 'light' || parameters?.theme === 'dark'
    ? parameters.theme
    : undefined;
}

export function excludeShareFilterParam(key: string) {
  const baseName = key.replace(/\d+$/, '');

  return (
    baseName in FILTER_COLUMNS || FILTER_QUERY_PARAMS.has(key) || PROPERTY_FILTER_PARAM.test(key)
  );
}
