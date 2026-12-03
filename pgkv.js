/*
✨ CoonDev • https://dev.coonlink.com/

 ▄█▄    ████▄ ████▄    ▄   ██▄   ▄███▄      ▄
 █▀ ▀▄  █   █ █   █     █  █  █  █▀   ▀      █
 █   ▀  █   █ █   █ ██   █ █   █ ██▄▄   █     █
 █▄  ▄▀ ▀████ ▀████ █ █  █ █  █  █▄   ▄▀ █    █
 ▀███▀              █  █ █ ███▀  ▀███▀    █  █
                    █   ██                 █▐
                                           ▐
*/

import pg from "pg"

export function pgKV(db) {
  return {
    async get(key) {return (await db.query("SELECT value FROM kv WHERE key = $1 AND (expires_at IS NULL OR expires_at > now())", [key])).rows[0]?.value ?? null},
    async put(key, value, {expirationTtl} = {}) {await db.query("INSERT INTO kv (key, value, expires_at) VALUES ($1, $2, now() + make_interval(secs => $3)) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, expires_at = EXCLUDED.expires_at", [key, String(value), expirationTtl ?? null])},
    async delete(key) {await db.query("DELETE FROM kv WHERE key = $1", [key])},
    async list({prefix = "", cursor = "", limit = 1000} = {}) {
      const {rows} = await db.query("SELECT key AS name FROM kv WHERE starts_with(key, $1) AND key > $2 AND (expires_at IS NULL OR expires_at > now()) ORDER BY key LIMIT $3", [prefix, cursor, limit]);
      return {keys: rows, list_complete: rows.length < limit, cursor: rows.at(-1)?.name};
    }
  };
}

export function withPgKV(app) {
  const open = env => {
    const db = new pg.Pool({connectionString: env.HYPERDRIVE.connectionString, max: 5});
    return {db, env: {...env, KV: pgKV(db)}};
  };
  return {
    fetch(request, env, ctx) {return app.fetch(request, open(env).env, ctx)},
    async scheduled(event, env, ctx) {
      const pgEnv = open(env);
      ctx.waitUntil(pgEnv.db.query("DELETE FROM kv WHERE expires_at <= now()"));
      return app.scheduled(event, pgEnv.env, ctx);
    }
  };
}
