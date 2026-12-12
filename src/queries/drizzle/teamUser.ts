import { and, asc, count, eq, getTableColumns, isNull, sql } from 'drizzle-orm';
import { getDatabase } from '@/db/client';
import { contains, paginate } from '@/db/pagination';
import { type NewTeamUser, teamUser, user } from '@/db/schema';
import { uuid } from '@/lib/crypto';
import type { QueryFilters } from '@/lib/types';

export async function getTeamUser(teamId: string, userId: string) {
  return (
    (await getDatabase()
      .select()
      .from(teamUser)
      .where(and(eq(teamUser.teamId, teamId), eq(teamUser.userId, userId)))
      .get()) ?? null
  );
}

export async function getUserTeamIds(userId: string, teamIds: string[]) {
  if (!teamIds.length) {
    return [];
  }

  const rows = await getDatabase()
    .select({ teamId: teamUser.teamId })
    .from(teamUser)
    .where(
      and(
        eq(teamUser.userId, userId),
        sql`${teamUser.teamId} in (select value from json_each(${JSON.stringify(teamIds)}))`,
      ),
    );

  return rows.map(row => row.teamId);
}

export function getTeamUsers(teamId: string, filters: QueryFilters = {}) {
  const db = getDatabase();
  const where = and(
    eq(teamUser.teamId, teamId),
    isNull(user.deletedAt),
    contains(user.username, filters.search),
  );
  return paginate(
    db
      .select({ ...getTableColumns(teamUser), user: { id: user.id, username: user.username } })
      .from(teamUser)
      .innerJoin(user, eq(teamUser.userId, user.id))
      .where(where)
      .orderBy(asc(teamUser.createdAt), asc(teamUser.id))
      .$dynamic(),
    db
      .select({ count: count() })
      .from(teamUser)
      .innerJoin(user, eq(teamUser.userId, user.id))
      .where(where),
    filters,
  );
}

export function createTeamUser(userId: string, teamId: string, role: string) {
  const now = new Date().toISOString();
  return getDatabase()
    .insert(teamUser)
    .select(sql`
      select ${uuid()}, ${teamId}, ${userId}, ${role}, ${now}, ${now}
      where not exists (
        select 1 from team_user where team_id = ${teamId} and user_id = ${userId}
      )
    `)
    .returning()
    .get();
}

export function updateTeamUser(id: string, data: Partial<NewTeamUser>) {
  return getDatabase().update(teamUser).set(data).where(eq(teamUser.id, id)).returning().get();
}

export function deleteTeamUser(teamId: string, userId: string) {
  return getDatabase()
    .delete(teamUser)
    .where(and(eq(teamUser.teamId, teamId), eq(teamUser.userId, userId)));
}
