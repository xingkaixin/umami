import { env } from 'cloudflare:workers';
import { drizzle } from 'drizzle-orm/d1';
import * as schema from './schema';

type D1Binding = typeof env.DB;
type D1Client = ReturnType<typeof createDatabase>;

function createDatabase(db: D1Binding, logQuery: boolean) {
  return drizzle(db, {
    schema,
    logger: logQuery
      ? {
          logQuery: (query, parameters) =>
            console.debug('D1 query', { query, parameterCount: parameters.length }),
        }
      : false,
  });
}

const clientCache = new WeakMap<D1Binding, { plain?: D1Client; logged?: D1Client }>();

export function getDatabase() {
  const db = env.DB;
  const logQuery = env.LOG_QUERY === '1';

  let entry = clientCache.get(db);
  if (!entry) {
    entry = {};
    clientCache.set(db, entry);
  }

  if (logQuery) {
    if (!entry.logged) {
      entry.logged = createDatabase(db, true);
    }
    return entry.logged;
  }

  if (!entry.plain) {
    entry.plain = createDatabase(db, false);
  }
  return entry.plain;
}

export type Database = ReturnType<typeof getDatabase>;
