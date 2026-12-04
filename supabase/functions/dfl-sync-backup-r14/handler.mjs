// DFL R14: dedicated bearer token; never forward it to PostgREST.
// No imports, dynamic queries, user parameters, or logging of data/credentials.
const ORIGIN = "https://bwggczkzsqcdeayyysmx.supabase.co";
const MAX = 8 * 1024 * 1024;
const HEX = /^[0-9a-f]{64}$/;
const enc = new TextEncoder();
function response(status, value, type = "application/json; charset=utf-8") {
  return new Response(value, { status, headers: {
    "content-type": type, "cache-control": "private, no-store, max-age=0",
    "x-content-type-options": "nosniff"
  }});
}
const deny = () => response(401, '{"error":"unauthorized"}');
const unavailable = () => response(503, '{"error":"backup_unavailable"}');
async function textBounded(res, max) {
  if (!res.body) throw Error("body");
  const len = Number(res.headers.get("content-length") ?? "0");
  if (len > max) throw Error("limit");
  const reader = res.body.getReader();
  const chunks = [];
  let size = 0;
  try {
    for (;;) {
      const { done, value } = await reader.read();
      if (done) break;
      size += value.byteLength;
      if (size > max) throw Error("limit");
      chunks.push(value);
    }
  } finally {
    await reader.cancel().catch(() => {});
  }
  const b = new Uint8Array(size);
  let off = 0;
  for (const c of chunks) { b.set(c, off); off += c.byteLength; }
  return new TextDecoder("utf-8", {fatal: true}).decode(b);
}
export function makeHandler(expectedHash, env, fetcher = fetch) {
  return async function handle(req) {
    if (req.method !== "GET") return response(405, '{"error":"method_not_allowed"}');
    const url = new URL(req.url);
    if (url.search || !url.pathname.endsWith("/dfl-sync-backup-r14")) return response(404, '{"error":"not_found"}');
    const h = req.headers.get("authorization") ?? "";
    const match = /^Bearer ([0-9a-f]{64})$/.exec(h);
    if (!HEX.test(expectedHash) || !match) return deny();
    const digest = new Uint8Array(await crypto.subtle.digest("SHA-256", enc.encode(match[1])));
    const actual = Array.from(digest, x => x.toString(16).padStart(2,"0")).join("");
    let mismatch = 0;
    for (let i = 0; i < 64; i++) mismatch |= actual.charCodeAt(i) ^ expectedHash.charCodeAt(i);
    if (mismatch !== 0) return deny();
    try {
      let secret = "";
      try { secret = JSON.parse(env("SUPABASE_SECRET_KEYS") ?? "{}").default ?? ""; } catch {}
      const legacy = env("SUPABASE_SERVICE_ROLE_KEY") ?? "";
      const headers = {"content-type":"application/json","accept":"application/json"};
      if (typeof secret === "string" && secret.startsWith("sb_secret_")) {
        headers.apikey = secret;
      } else if (legacy.startsWith("eyJ")) {
        headers.apikey = legacy;
        headers.authorization = "Bearer " + legacy;
      } else return unavailable();
      const res = await fetcher(ORIGIN + "/rest/v1/rpc/dfl_sync_backup_export_r14", {
        method: "POST", headers, body: "{}", redirect: "error",
        signal: AbortSignal.timeout(80000)
      });
      if (!res.ok) { await res.body?.cancel().catch(()=>{}); return unavailable(); }
      const raw = JSON.parse(await textBounded(res, 2 * MAX + 1024));
      if (typeof raw !== "string" || enc.encode(raw).byteLength > MAX || !raw.startsWith("{")) return unavailable();
      // IMPORTANT: send the exact SQL JSON text; JS must not reserialize JSON numbers.
      return response(200, raw);
    } catch { return unavailable(); }
  };
}
