# Serverless URL Shortener — Cloudflare Workers

[![CI](https://github.com/jersonvillamizar214/serverless-url-shortener/actions/workflows/ci.yml/badge.svg)](https://github.com/jersonvillamizar214/serverless-url-shortener/actions/workflows/ci.yml)

A URL shortener running **entirely at the edge**: no server to keep warm, no container to scale, no region to pick. The redirect reads from a globally replicated key-value store, and the analytics are written *after* the response is already on its way.

> Part of my developer portfolio. Free forever on Cloudflare's plan — and the whole thing runs and is tested **locally, with no account**, in `workerd`: the same runtime Cloudflare uses in production.

## The serverless ideas it actually demonstrates

| Concept | Where it shows up |
| --- | --- |
| **Stateless functions** | There is no memory between requests. Each one may land on a different isolate, in a different city — so state lives *outside* the function. That is the whole mental shift, and it's why the rate limiter lives in KV rather than in a variable. |
| **`ctx.waitUntil()`** | The redirect is sent **first**; the click is recorded afterwards. The visitor never waits for our bookkeeping — and without `waitUntil`, the isolate would be torn down the instant the response returned and the write would simply be lost. |
| **KV at the edge** | The redirect lookup hits a key-value store replicated to every location. Read constantly, written rarely: the case KV exists for. |
| **D1 (serverless SQL)** | Analytics are relational and queried with `GROUP BY` aggregations — exactly what KV is bad at. Two stores, each doing what it's good at. |
| **Rate limiting without a server** | A per-IP counter in KV with a native TTL: the window expires by itself, with no cleanup job and no cron. |
| **Cold starts** | Workers start in ~5 ms because they are V8 isolates, not containers. That is why the dashboard is hand-written HTML — shipping a framework bundle would work against the one thing this runtime is good at. |

> **Why this transfers:** the runtime is Cloudflare, but the questions are the same ones asked about AWS Lambda — statelessness, cold starts, where state lives, how you do background work after responding, and why you pick a KV store over a relational one. Same concepts, no credit card, no expiring free tier.

## The redirect — the hot path

```ts
app.get("/:slug", async (c) => {
  const target = await c.env.LINKS.get(slug);           // KV: fast, everywhere
  if (!target) return c.html(notFoundPage(slug), 404);

  const click = c.env.DB.prepare(                        // D1: the analytics write
    "INSERT INTO clicks (slug, ts, country, referer) VALUES (?, ?, ?, ?)"
  ).bind(slug, Date.now(), c.req.raw.cf?.country, c.req.header("Referer")).run();

  c.executionCtx.waitUntil(click);   // ← respond NOW, finish the write after

  return c.redirect(target, 302);
});
```

## Security: a shortener is an open redirect by design

Which makes it a natural instrument for phishing and SSRF. The destination is validated before it is ever stored:

- **Only `http:` / `https:`** — `javascript:`, `data:` and `file:` are rejected.
- **No private or loopback hosts** — including `169.254.169.254`, the cloud metadata endpoint that a naive shortener would happily fetch on an attacker's behalf.
- **Length capped**, so a link can't be used to stuff storage.

Slugs use the **Base58** alphabet (base62 minus `0`, `O`, `I`, `l`) so a link can't be transcribed wrong, and they're generated with `crypto.getRandomValues` — a sequential id would make every link guessable.

## Verified end to end

CI runs the Worker in `workerd` with KV and D1 simulated, then exercises it over HTTP:

```
— Crear enlace —
  ok  creado /e3A7B4b → https://developers.cloudflare.com/workers/

— Redirección —
  ok  302 al destino correcto

— Analítica (ctx.waitUntil) —
  ok  5 clics registrados — la escritura ocurrió DESPUÉS de responder, y no se perdió

— Validación del destino —
  ok  javascript:, localhost, metadata endpoint y basura → todos rechazados (400)

— Alias personalizado —
  ok  alias /demokzybd creado, y el duplicado rechazado con 409
  ok  un slug inexistente devuelve 404
  ok  el enlace eliminado deja de redirigir
```

## Run locally (no Cloudflare account needed)

```bash
npm install
npm run db:local      # create the D1 schema locally
npm run dev           # http://localhost:8787

npm test              # unit tests: slugs + destination validation
npm run verify        # end-to-end, against the running Worker
```

## Deploy (free, no credit card)

```bash
npx wrangler login                                   # free account, email only
npx wrangler kv namespace create LINKS               # → paste the id into wrangler.toml
npx wrangler d1 create shortener                     # → paste the id into wrangler.toml
npm run db:remote                                    # apply the schema
npm run deploy
```

The free plan covers 100,000 requests/day, and it does not expire.

## Tech Stack

Cloudflare Workers · TypeScript · Hono · Workers KV · D1 (SQLite) · Vitest · GitHub Actions

No Docker image here, on purpose: there is no container — that's the point.

## License

MIT
