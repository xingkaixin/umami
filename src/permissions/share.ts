import { ENTITY_TYPE } from '@/lib/constants';
import { allowShareSection, type ShareSection } from '@/lib/share';
import type { Auth } from '@/lib/types';
import { getAccessibleWebsiteIds } from '@/queries/drizzle/website';
import { canViewWebsite } from './website';

export type { ShareSection } from '@/lib/share';

type ShareSectionInput = ShareSection | ShareSection[];

function isBoardShare(auth: Auth | null | undefined) {
  return auth?.shareToken?.shareType === ENTITY_TYPE.board;
}

// canViewWebsite also accepts the share token, which would let any signed-in user
// lift a share's limits by sending its token with their own session.
async function canUserViewWebsite(auth: Auth | null | undefined, websiteId: string) {
  if (auth?.oauth) {
    return (await getAccessibleWebsiteIds(auth.user.id, [websiteId])).length > 0;
  }
  return !!auth?.user && canViewWebsite({ user: auth.user }, websiteId);
}

function shareTokenIncludesWebsite(auth: Auth | null | undefined, websiteId: string) {
  const { shareToken } = auth || {};

  return (
    shareToken?.websiteId === websiteId ||
    shareToken?.pixelId === websiteId ||
    shareToken?.linkId === websiteId ||
    shareToken?.websiteIds?.includes(websiteId) ||
    shareToken?.pixelIds?.includes(websiteId) ||
    shareToken?.linkIds?.includes(websiteId)
  );
}

export async function canViewWebsiteSection(
  auth: Auth | null | undefined,
  websiteId: string,
  section: ShareSectionInput,
) {
  if (await canUserViewWebsite(auth, websiteId)) {
    return true;
  }

  const { shareToken } = auth || {};

  if (!shareToken || !shareTokenIncludesWebsite(auth, websiteId)) {
    return false;
  }

  const sections = Array.isArray(section) ? section : [section];
  return sections.some(key => allowShareSection(shareToken, key));
}

// Board components only render aggregates, so board shares cannot read individual rows.
export async function canViewWebsiteSectionRows(
  auth: Auth | null | undefined,
  websiteId: string,
  section: ShareSectionInput,
) {
  if (await canUserViewWebsite(auth, websiteId)) {
    return true;
  }

  if (isBoardShare(auth)) {
    return false;
  }

  return canViewWebsiteSection(auth, websiteId, section);
}

export async function canViewSharedWebsite(auth: Auth | null | undefined, websiteId: string) {
  if (await canUserViewWebsite(auth, websiteId)) {
    return true;
  }

  return shareTokenIncludesWebsite(auth, websiteId);
}

export async function canViewSharedWebsiteFilters(
  auth: Auth | null | undefined,
  websiteId: string,
) {
  if (await canUserViewWebsite(auth, websiteId)) {
    return true;
  }

  const { shareToken } = auth || {};

  return (
    shareTokenIncludesWebsite(auth, websiteId) && shareToken?.parameters?.allowFilter !== false
  );
}

export async function canViewAuthenticatedWebsite(
  auth: Auth | null | undefined,
  websiteId: string,
) {
  return canUserViewWebsite(auth, websiteId);
}
