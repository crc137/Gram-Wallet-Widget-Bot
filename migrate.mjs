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

const {CF_ACCOUNT_ID, CF_API_TOKEN, DATABASE_URL, KV_ID = "dd570280157c4036a9c4d3df807f4025"} = process.env;
const base = `https://api.cloudflare.com/client/v4/accounts/${CF_ACCOUNT_ID}/storage/kv/namespaces/${KV_ID}`;
const api = async path => {
  const res = await fetch(base + path, {headers: {authorization: `Bearer ${CF_API_TOKEN}`}});
  if (!res.ok) throw new Error(`${res.status} ${path}: ${await res.text()}`);
  return res;
};
const db = new pg.Client({connectionString: DATABASE_URL});
await db.connect();
let cursor = "", total = 0;
do {
  const page = await (await api(`/keys?limit=1000&cursor=${encodeURIComponent(cursor)}`)).json();
  for (const {name, expiration} of page.result) {
    const value = await (await api(`/values/${encodeURIComponent(name)}`)).text();
    await db.query("INSERT INTO kv (key, value, expires_at) VALUES ($1, $2, to_timestamp($3)) ON CONFLICT (key) DO UPDATE SET value = EXCLUDED.value, expires_at = EXCLUDED.expires_at", [name, value, expiration ?? null]);
    total++;
  }
  cursor = page.result_info?.cursor || "";
} while (cursor);
await db.end();
console.log(`migrated ${total} keys`);
