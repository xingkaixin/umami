import debug from 'debug';
import { hashApiToken, isApiToken } from '@/lib/api-token';
import { getBoardEntityIds } from '@/lib/boards';
import {
  ENTITY_TYPE,
  ROLE_PERMISSIONS,
  ROLES,
  SHARE_CONTEXT_HEADER,
  SHARE_TOKEN_HEADER,
  SHARE_TOKEN_TYPE,
} from '@/lib/constants';
import { hash, secret } from '@/lib/crypto';
import { parseSecureToken, parseToken } from '@/lib/jwt';
import type { BoardParameters } from '@/lib/types';
import { ensureArray } from '@/lib/utils';
import { getApiTokenByHash, touchApiTokenLastUsed } from '@/queries/drizzle/apiToken';
import { getBoard, getBoardShareEntityRecords } from '@/queries/drizzle/board';
import { getLink } from '@/queries/drizzle/link';
import { getPixel } from '@/queries/drizzle/pixel';
import { getShare } from '@/queries/drizzle/share';
import { getUserTeamIds } from '@/queries/drizzle/teamUser';
import { getTwoFactorAuth } from '@/queries/drizzle/twoFactor';
import { getUser } from '@/queries/drizzle/user';
import { getWebsite } from '@/queries/drizzle/website';

const log = debug('umami:auth');
const API_TOKEN_TOUCH_INTERVAL_MS = 5 * 60 * 1000;

export function getBearerToken(request: Request) {
  const auth = request.headers.get('authorization');

  return auth?.split(' ')[1];
}

async function checkApiToken(token: string) {
  const record = await getApiTokenByHash(hashApiToken(token));
  if (!record) {
    return null;
  }

  const now = new Date();
  if (record.expiresAt && record.expiresAt <= now) {
    return null;
  }

  const user = await getUser(record.userId);
  if (!user) {
    return null;
  }

  // Throttle lastUsedAt writes to avoid extra D1 writes on every analytics query.
  if (
    !record.lastUsedAt ||
    now.getTime() - record.lastUsedAt.getTime() >= API_TOKEN_TOUCH_INTERVAL_MS
  ) {
    try {
      await touchApiTokenLastUsed(record.id, now);
    } catch (e) {
      log(e);
    }
  }

  return {
    token,
    shareToken: null,
    user: { ...user, isAdmin: user.role === ROLES.admin },
    twoFactorSetupPending: false,
    apiToken: { id: record.id, name: record.name },
  };
}

export async function checkAuth(request: Request, allowOAuth = false) {
  const token = getBearerToken(request);

  // The provider's opaque tokens contain colons, unlike our base64 browser sessions.
  if (token?.includes(':')) {
    if (!allowOAuth || !/^Bearer /i.test(request.headers.get('authorization'))) return null;
    const { checkOAuthAccess } = await import('@/lib/oauth');
    return checkOAuthAccess(request, token);
  }

  if (isApiToken(token)) {
    return checkApiToken(token);
  }

  const payload = parseSecureToken(token, secret());
  const shareToken = await parseShareToken(request);

  let user = null;
  const { userId } = payload || {};

  if (userId && !payload.type) {
    user = await getUser(userId, { includePassword: true });

    // Reject tokens issued before the current password.
    // Allow legacy stateless tokens that were minted without a password fingerprint.
    if (user && payload.pwd && hash(user.password) !== payload.pwd) {
      user = null;
    }
  }

  // The same token becomes a full session once 2FA setup completes.
  const twoFactorSetupPending =
    !!user && !!payload.twoFactorSetup && !(await getTwoFactorAuth(user.id))?.isEnabled;

  log({
    hasToken: !!token,
    hasPayload: !!payload,
    hasShareToken: !!shareToken,
    userId: user?.id,
  });

  if (!user?.id && !shareToken) {
    log('User not authorized');
    return null;
  }

  if (!user?.id && shareToken) {
    const shareContext = request.headers.get(SHARE_CONTEXT_HEADER);
    if (!shareContext) {
      log('Share token used outside share context');
      return null;
    }
  }

  if (user) {
    delete user.password;
    user.isAdmin = user.role === ROLES.admin;
  }

  return {
    token,
    shareToken,
    user,
    twoFactorSetupPending,
  };
}

export function hasPermission(role: string, permission: string | string[]) {
  return ensureArray(permission).some(e => ROLE_PERMISSIONS[role]?.includes(e));
}

type BoardShareEntityIds = { websiteIds: string[]; pixelIds: string[]; linkIds: string[] };

// Board share tokens embed the board's entity ids from mint time. Narrow them on every request
// to entities still on the board and still shareable by the board's owner or team.
async function getCurrentBoardShareEntityIds(
  boardId: string,
  token: Partial<BoardShareEntityIds>,
): Promise<BoardShareEntityIds> {
  const none: BoardShareEntityIds = { websiteIds: [], pixelIds: [], linkIds: [] };
  const board = await getBoard(boardId);

  if (!board) {
    return none;
  }

  const onBoard = getBoardEntityIds({
    type: board.type,
    parameters: board.parameters as BoardParameters,
  });
  const websiteIds = (token.websiteIds ?? []).filter(id => onBoard.websiteIds.includes(id));
  const pixelIds = (token.pixelIds ?? []).filter(id => onBoard.pixelIds.includes(id));
  const linkIds = (token.linkIds ?? []).filter(id => onBoard.linkIds.includes(id));

  const { websites, pixels, links } = await getBoardShareEntityRecords({
    websiteIds,
    pixelIds,
    linkIds,
  });

  type Owned = { id: string; userId: string | null; teamId: string | null };
  let isShareable: (entity: Owned) => boolean;

  if (board.teamId) {
    isShareable = entity => entity.teamId === board.teamId;
  } else if (board.userId) {
    const owner = await getUser(board.userId);

    if (!owner) {
      return none;
    }

    if (owner.role === ROLES.admin) {
      isShareable = () => true;
    } else {
      const teamIds = [...websites, ...pixels, ...links]
        .filter(entity => !entity.userId && entity.teamId)
        .map(entity => entity.teamId as string);
      const memberOf = new Set(await getUserTeamIds(owner.id, [...new Set(teamIds)]));

      isShareable = entity =>
        entity.userId ? entity.userId === owner.id : !!entity.teamId && memberOf.has(entity.teamId);
    }
  } else {
    return none;
  }

  const shareable = (entities: Owned[]) => entities.filter(isShareable).map(({ id }) => id);

  return {
    websiteIds: shareable(websites),
    pixelIds: shareable(pixels),
    linkIds: shareable(links),
  };
}

export async function parseShareToken(request: Request) {
  try {
    const token: any = parseToken(request.headers.get(SHARE_TOKEN_HEADER), secret());

    // Only accept tokens explicitly minted as share tokens. This prevents other
    // tokens signed with the same secret (e.g. the cache token from /api/send)
    // from being replayed as share tokens to gain analytics access.
    if (token?.type !== SHARE_TOKEN_TYPE || !token.shareId) {
      return null;
    }

    // Share tokens never expire, so revocation and section changes are read from
    // the live share record on every request.
    const share = await getShare(token.shareId);
    const entityId = token.boardId ?? token.websiteId;

    if (!share || share.shareType !== token.shareType || share.entityId !== entityId) {
      log('Share token rejected: share not found');
      return null;
    }

    if (share.shareType === ENTITY_TYPE.website) {
      const website = await getWebsite(entityId);
      if (!website || website.deletedAt) return null;
    } else if (share.shareType === ENTITY_TYPE.link || share.shareType === ENTITY_TYPE.pixel) {
      // Legacy links and pixels can share a website ID. Analytics are keyed by ID alone.
      const [entity, website] = await Promise.all([
        share.shareType === ENTITY_TYPE.link ? getLink(entityId) : getPixel(entityId),
        getWebsite(entityId),
      ]);
      if (!entity || entity.deletedAt || website) return null;
    }

    const current = { ...token, parameters: share.parameters };

    if (share.shareType === ENTITY_TYPE.board) {
      Object.assign(current, await getCurrentBoardShareEntityIds(share.entityId, token));
    }

    return current;
  } catch (e) {
    log(e);
    return null;
  }
}
