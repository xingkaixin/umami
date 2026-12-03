import type { Report } from '@/db/schema';
import type { Auth } from '@/lib/types';
import type { ShareSection } from './share';
import { canViewWebsiteSection } from './share';
import { canDeleteWebsite, canUpdateWebsite, canViewWebsite } from './website';

export function getReportSection(type?: string): ShareSection | null {
  switch (type) {
    case 'attribution':
    case 'breakdown':
    case 'performance':
    case 'retention':
    case 'revenue':
    case 'utm':
      return type;
    case 'funnel':
      return 'funnels';
    case 'goal':
      return 'goals';
    case 'journey':
      return 'journeys';
    default:
      return null;
  }
}

export async function canViewReport(auth: Auth, report: Report | null) {
  if (!report) {
    return false;
  }

  if (auth.user?.isAdmin) {
    return true;
  }

  // The creator keeps direct access only while they can still view the website.
  if (
    auth.user?.id === report.userId &&
    (await canViewWebsite({ user: auth.user }, report.websiteId))
  ) {
    return true;
  }

  const section = getReportSection(report.type);

  if (section) {
    return !!(await canViewWebsiteSection(auth, report.websiteId, section));
  }

  return !!auth.user && !!(await canViewWebsite({ user: auth.user }, report.websiteId));
}

export async function canUpdateReport(auth: Auth, report: Report) {
  if (!auth.user) {
    return false;
  }

  if (auth.user.isAdmin) {
    return true;
  }

  return !!(await canUpdateWebsite(auth, report.websiteId));
}

export async function canDeleteReport(auth: Auth, report: Report) {
  if (!auth.user) {
    return false;
  }

  if (auth.user.isAdmin) {
    return true;
  }

  return !!(await canDeleteWebsite(auth, report.websiteId));
}
