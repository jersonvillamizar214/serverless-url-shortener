import { Hono } from "hono";
import { generateSlug, isValidSlug, RESERVED } from "./lib/slug";
import { validateUrl } from "./lib/url";
import { dashboard } from "./ui";

export interface Env {
  LINKS: KVNamespace; // edge key-value: the redirect lookup
  DB: D1Database; // serverless SQLite: analytics
}

const app = new Hono<{ Bindings: Env }>();

const RATE_LIMIT = 20; // link creations…
const RATE_WINDOW = 60; // …per minute, per IP

app.get("/_health", (c) => c.json({ status: "ok" }));

// ── Rate limiting with KV ─────────────────────────────────────────────────────
/**
 * There is no server to hold a counter in memory: every request may hit a
 * different isolate, in a different city. State has to live outside the
 * function — which is the whole mental shift of serverless. KV's native TTL
 * makes the window expire on its own, with no cleanup job.
 */
async function rateLimited(env: Env, ip: string): Promise<boolean> {
  const key = `rl:${ip}`;
  const current = Number((await env.LINKS.get(key)) ?? 0);

  if (current >= RATE_LIMIT) return true;

  await env.LINKS.put(key, String(current + 1), {
    expirationTtl: RATE_WINDOW,
  });
  return false;
}

// ── Create a link ─────────────────────────────────────────────────────────────
app.post("/api/links", async (c) => {
  const ip = c.req.header("CF-Connecting-IP") ?? "local";

  if (await rateLimited(c.env, ip)) {
    return c.json(
      { error: `Límite alcanzado: ${RATE_LIMIT} enlaces por minuto.` },
      429
    );
  }

  type Body = { url?: string; slug?: string };
  // A malformed JSON body is a 400, not a 500 — so parsing must not throw.
  const body: Body = await c.req.json<Body>().catch(() => ({}) as Body);

  const validation = validateUrl(body.url ?? "");
  if (!validation.ok) return c.json({ error: validation.error }, 400);

  let slug = body.slug?.trim();
  if (slug) {
    if (!isValidSlug(slug) || RESERVED.has(slug)) {
      return c.json({ error: "Alias inválido o reservado." }, 400);
    }
    if (await c.env.LINKS.get(slug)) {
      return c.json({ error: `El alias "${slug}" ya está en uso.` }, 409);
    }
  } else {
    slug = generateSlug();
  }

  const createdAt = Date.now();

  // KV holds what the redirect needs (and nothing else); D1 holds what the
  // dashboard queries. Same data, two stores, each doing what it's good at.
  await c.env.LINKS.put(slug, validation.url);
  await c.env.DB.prepare(
    "INSERT INTO links (slug, url, created_at) VALUES (?, ?, ?)"
  )
    .bind(slug, validation.url, createdAt)
    .run();

  return c.json({ slug, url: validation.url, createdAt }, 201);
});

// ── List links with their click counts ────────────────────────────────────────
app.get("/api/links", async (c) => {
  const { results } = await c.env.DB.prepare(
    `SELECT l.slug,
            l.url,
            l.created_at                AS createdAt,
            COUNT(c.id)                 AS clicks,
            MAX(c.ts)                   AS lastClick
     FROM links l
     LEFT JOIN clicks c ON c.slug = l.slug
     GROUP BY l.slug
     ORDER BY l.created_at DESC
     LIMIT 25`
  ).all();

  return c.json({ links: results });
});

// ── Aggregate stats ───────────────────────────────────────────────────────────
app.get("/api/stats", async (c) => {
  const [totals, top] = await c.env.DB.batch([
    c.env.DB.prepare(
      `SELECT (SELECT COUNT(*) FROM links)  AS links,
              (SELECT COUNT(*) FROM clicks) AS clicks`
    ),
    c.env.DB.prepare(
      `SELECT slug, COUNT(*) AS clicks
       FROM clicks
       GROUP BY slug
       ORDER BY clicks DESC
       LIMIT 5`
    ),
  ]);

  return c.json({
    totals: totals.results[0] ?? { links: 0, clicks: 0 },
    top: top.results,
  });
});

// ── Delete ────────────────────────────────────────────────────────────────────
app.delete("/api/links/:slug", async (c) => {
  const slug = c.req.param("slug");

  await c.env.LINKS.delete(slug);
  await c.env.DB.prepare("DELETE FROM links WHERE slug = ?").bind(slug).run();
  await c.env.DB.prepare("DELETE FROM clicks WHERE slug = ?").bind(slug).run();

  return c.json({ ok: true });
});

// ── The dashboard ─────────────────────────────────────────────────────────────
app.get("/", (c) => c.html(dashboard()));

// ── The redirect — the hot path ───────────────────────────────────────────────
/**
 * This is the request that has to be fast, and the one that shows what
 * serverless actually buys you:
 *
 *   1. The destination is read from KV, which is replicated to every edge
 *      location. No database round trip across an ocean.
 *
 *   2. The click is recorded with `ctx.waitUntil()` — the redirect is sent
 *      FIRST, and the analytics write happens after the response is already on
 *      its way. The visitor never waits for our bookkeeping. Without this, the
 *      isolate would be torn down the moment the response is returned and the
 *      write would simply be lost.
 */
app.get("/:slug", async (c) => {
  const slug = c.req.param("slug");
  if (RESERVED.has(slug)) return c.notFound();

  const target = await c.env.LINKS.get(slug);
  if (!target) {
    return c.html(notFoundPage(slug), 404);
  }

  const click = c.env.DB.prepare(
    "INSERT INTO clicks (slug, ts, country, referer) VALUES (?, ?, ?, ?)"
  )
    .bind(
      slug,
      Date.now(),
      c.req.raw.cf?.country ?? null,
      c.req.header("Referer") ?? null
    )
    .run();

  // Fire and forget — but *guaranteed* to finish, because waitUntil keeps the
  // isolate alive until the promise settles.
  c.executionCtx.waitUntil(click);

  return c.redirect(target, 302);
});

const notFoundPage = (slug: string) => `<!doctype html>
<meta charset="utf-8">
<title>Enlace no encontrado</title>
<style>
  body { background:#020617; color:#e2e8f0; font-family: system-ui, sans-serif;
         display:grid; place-items:center; min-height:100vh; margin:0; text-align:center }
  code { color:#38bdf8 }
  a { color:#38bdf8 }
</style>
<div>
  <h1>404</h1>
  <p>El enlace <code>/${slug}</code> no existe o fue eliminado.</p>
  <p><a href="/">Crear uno nuevo</a></p>
</div>`;

export default app;
