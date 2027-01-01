import { and, asc, count, desc, eq, isNull, ne, or, sql } from 'drizzle-orm';
import { getDatabase } from '@/db/client';
import { contains, paginate } from '@/db/pagination';
import { board, link, type NewBoard, pixel, website } from '@/db/schema';
import { BOARD_TYPES } from '@/lib/boards';
import { sanitizeSortFilters } from '@/lib/sort';
import type { QueryFilters } from '@/lib/types';

const SORT_FIELDS = ['name', 'description', 'type', 'createdAt'] as const;

export async function getBoard(id: string) {
  return (await getDatabase().select().from(board).where(eq(board.id, id)).get()) ?? null;
}

export async function getBoardShareEntityRecords({
  websiteIds,
  pixelIds,
  linkIds,
}: {
  websiteIds: string[];
  pixelIds: string[];
  linkIds: string[];
}) {
  const db = getDatabase();
  const [websites, pixels, links] = await Promise.all([
    websiteIds.length
      ? db
          .select({ id: website.id, userId: website.userId, teamId: website.teamId })
          .from(website)
          .where(
            and(
              sql`${website.id} in (select value from json_each(${JSON.stringify(websiteIds)}))`,
              isNull(website.deletedAt),
            ),
          )
      : Promise.resolve([]),
    pixelIds.length
      ? db
          .select({ id: pixel.id, userId: pixel.userId, teamId: pixel.teamId })
          .from(pixel)
          .where(
            and(
              sql`${pixel.id} in (select value from json_each(${JSON.stringify(pixelIds)}))`,
              isNull(pixel.deletedAt),
              sql`not exists (select 1 from website where website_id = ${pixel.id})`,
            ),
          )
      : Promise.resolve([]),
    linkIds.length
      ? db
          .select({ id: link.id, userId: link.userId, teamId: link.teamId })
          .from(link)
          .where(
            and(
              sql`${link.id} in (select value from json_each(${JSON.stringify(linkIds)}))`,
              isNull(link.deletedAt),
              sql`not exists (select 1 from website where website_id = ${link.id})`,
            ),
          )
      : Promise.resolve([]),
  ]);

  return { websites, pixels, links };
}

async function listBoards(owner: { userId?: string; teamId?: string }, filters: QueryFilters = {}) {
  const db = getDatabase();
  const options = sanitizeSortFilters(filters, SORT_FIELDS);
  const where = and(
    owner.userId ? eq(board.userId, owner.userId) : undefined,
    owner.teamId ? eq(board.teamId, owner.teamId) : undefined,
    ne(board.type, BOARD_TYPES.dashboard),
    options.search
      ? or(contains(board.name, options.search), contains(board.description, options.search))
      : undefined,
  );
  const sort = board[options.orderBy as (typeof SORT_FIELDS)[number]] ?? board.createdAt;
  return paginate(
    db
      .select()
      .from(board)
      .where(where)
      .orderBy(options.sortDescending ? desc(sort) : asc(sort), asc(board.id))
      .$dynamic(),
    db.select({ count: count() }).from(board).where(where),
    options,
  );
}

export function getUserBoards(userId: string, filters?: QueryFilters) {
  return listBoards({ userId }, filters);
}

export function getTeamBoards(teamId: string, filters?: QueryFilters) {
  return listBoards({ teamId }, filters);
}

export async function createBoard(data: NewBoard) {
  return getDatabase().insert(board).values(data).returning().get();
}

export async function updateBoard(id: string, data: Partial<NewBoard>) {
  return getDatabase().update(board).set(data).where(eq(board.id, id)).returning().get();
}

export async function deleteBoard(id: string) {
  return getDatabase().delete(board).where(eq(board.id, id)).returning().get();
}
