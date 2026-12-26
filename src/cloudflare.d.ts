declare module 'cloudflare:workers' {
  export const env: {
    DB: import('@cloudflare/workers-types').D1Database;
    OAUTH_KV: import('@cloudflare/workers-types').KVNamespace;
    LOG_QUERY?: string;
  };
}
