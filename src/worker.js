const json = (data, status = 200, headers = {}) =>
  Response.json(data, { status, headers: { "cache-control": "no-store", ...headers } });
const bad = msg => json({ error: msg }, 400);

const hash = async s => [...new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(s)))]
  .map(b => b.toString(16).padStart(2, "0")).join("");
// Comparing hashes, so timing says nothing about the key itself.
const isKey = async (given, env) => !!env.KEY && await hash(given) === await hash(env.KEY);
const session = env => hash("session:" + env.KEY);

async function allowed(req, env) {
  if (!env.KEY) return false;
  const cookie = req.headers.get("cookie")?.match(/(?:^|;\s*)groceries=([0-9a-f]{64})/)?.[1];
  return !!cookie && await hash(cookie) === await hash(await session(env));
}

const int = (min, max) => v => Number.isInteger(v) && v >= min && v <= max;
const FIELDS = {
  name: v => typeof v === "string" && v.trim() !== "" && v.length <= 60,
  rare: int(0, 1), usual: int(1, 99), qty: int(0, 99), taken: int(0, 1),
};

async function api(req, env) {
  const url = new URL(req.url), db = env.DB;
  const route = `${req.method} ${url.pathname.slice(4)}`;
  const body = ["GET", "DELETE"].includes(req.method) ? {} : await req.json().catch(() => null);
  if (!body || typeof body !== "object") return bad("Invalid JSON");

  if (route === "POST /login") {
    if (!await isKey(String(body.key ?? "").trim(), env)) return json({ error: "Wrong key" }, 401);
    const secure = url.protocol === "https:" ? "; Secure" : "";
    return json({ ok: true }, 200, { "set-cookie":
      `groceries=${await session(env)}; Path=/; HttpOnly; SameSite=Strict; Max-Age=34560000${secure}` });
  }
  if (!await allowed(req, env)) return json({ error: "Key needed" }, 401);

  if (route === "GET /items") return json((await db.prepare("SELECT * FROM items").all()).results);

  if (route === "GET /notes") return json(await db.prepare("SELECT text FROM notes").first() ?? { text: "" });
  if (route === "PATCH /notes") {
    if (typeof body.text !== "string" || body.text.length > 5000) return bad("Notes too long");
    await db.prepare("INSERT INTO notes (id, text) VALUES (1, ?) ON CONFLICT (id) DO UPDATE SET text = excluded.text").bind(body.text).run();
    return json({ ok: true });
  }

  const id = +(url.pathname.match(/^\/api\/items\/(\d+)$/)?.[1] ?? NaN);
  if (route === "POST /items" || (id && req.method === "PATCH")) {
    // Column names come from FIELDS, never from the request.
    const keys = Object.keys(FIELDS).filter(k => k in body);
    const wrong = keys.find(k => !FIELDS[k](body[k]));
    if (wrong) return bad(`Invalid value: ${wrong}`);
    const values = keys.map(k => typeof body[k] === "string" ? body[k].trim() : body[k]);
    if (!id && !("name" in body)) return bad("Name needed");
    if (!keys.length) return bad("Nothing to change");
    const sql = id
      ? `UPDATE items SET ${keys.map(k => k + " = ?").join(", ")} WHERE id = ? RETURNING *`
      : `INSERT INTO items (${keys.join(", ")}) VALUES (${keys.map(() => "?").join(", ")}) RETURNING *`;
    try {
      const row = await db.prepare(sql).bind(...values, ...(id ? [id] : [])).first();
      return row ? json(row) : json({ error: "Product not found" }, 404);
    } catch (e) {
      if (/UNIQUE/.test(e.message)) return json({ error: "This product already exists" }, 409);
      throw e;
    }
  }
  if (id && req.method === "DELETE") {
    await db.prepare("DELETE FROM items WHERE id = ?").bind(id).run();
    return json({ ok: true });
  }
  return json({ error: "Unknown address" }, 404);
}

export default {
  async fetch(req, env) {
    try { return await api(req, env); }
    catch (e) { console.error(e); return json({ error: "Server error" }, 500); }
  },
};
