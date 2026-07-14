// End-to-end check against a locally running Worker (`npm run dev`), with the
// real KV and D1 simulated by workerd — the same runtime Cloudflare runs in
// production. No account and no network required.
//
//   Terminal 1:  npm run dev
//   Terminal 2:  npm run verify

const BASE = process.env.WORKER_URL ?? "http://localhost:8787";

const ok = (msg: string) => console.log(`  ok  ${msg}`);

// A function *declaration* returning `never`, so TypeScript narrows after a
// `if (!x) fail(...)` — an arrow assigned to a const doesn't get that.
function fail(msg: string): never {
  throw new Error(msg);
}

async function main() {
  console.log(`Verificando ${BASE}\n`);

  // ── Health ────────────────────────────────────────────────────────────────
  const health = await fetch(`${BASE}/_health`);
  if (!health.ok) fail("El worker no responde. ¿Corriste `npm run dev`?");
  ok("el worker responde");

  // ── Create ────────────────────────────────────────────────────────────────
  console.log("\n— Crear enlace —");
  const target = "https://developers.cloudflare.com/workers/";
  const created = await fetch(`${BASE}/api/links`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url: target }),
  });
  if (created.status !== 201) fail(`Se esperaba 201, llegó ${created.status}`);

  const { slug } = (await created.json()) as { slug: string };
  if (!slug || slug.length !== 7) fail(`Slug inválido: ${slug}`);
  ok(`creado /${slug} → ${target}`);

  // ── Redirect (the hot path) ───────────────────────────────────────────────
  console.log("\n— Redirección —");
  const redirect = await fetch(`${BASE}/${slug}`, { redirect: "manual" });
  if (redirect.status !== 302) fail(`Se esperaba 302, llegó ${redirect.status}`);
  if (redirect.headers.get("location") !== target) {
    fail(`Location incorrecto: ${redirect.headers.get("location")}`);
  }
  ok("302 al destino correcto");

  // ── Analytics written after the response (ctx.waitUntil) ──────────────────
  console.log("\n— Analítica (ctx.waitUntil) —");
  for (let i = 0; i < 4; i++) {
    await fetch(`${BASE}/${slug}`, { redirect: "manual" });
  }
  // The write happens after the redirect is sent, so give it a moment to land.
  await new Promise((r) => setTimeout(r, 400));

  const list = (await (await fetch(`${BASE}/api/links`)).json()) as {
    links: { slug: string; clicks: number }[];
  };
  const link = list.links.find((l) => l.slug === slug);
  if (!link) fail("El enlace no aparece en el listado");
  if (link.clicks !== 5) fail(`Se esperaban 5 clics, se contaron ${link.clicks}`);
  ok("5 clics registrados — la escritura ocurrió DESPUÉS de responder, y no se perdió");

  // ── Validation ────────────────────────────────────────────────────────────
  console.log("\n— Validación del destino —");
  for (const [url, label] of [
    ["javascript:alert(1)", "javascript:"],
    ["http://localhost:8080/admin", "localhost (SSRF)"],
    ["http://169.254.169.254/latest/meta-data/", "metadata endpoint (SSRF)"],
    ["no-es-una-url", "texto suelto"],
  ] as const) {
    const res = await fetch(`${BASE}/api/links`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ url }),
    });
    if (res.status !== 400) fail(`${label} debió rechazarse, llegó ${res.status}`);
  }
  ok("javascript:, localhost, metadata endpoint y basura → todos rechazados (400)");

  // ── Custom alias + collision ──────────────────────────────────────────────
  console.log("\n— Alias personalizado —");
  // Built from the Base58 alphabet on purpose: a timestamp would contain a "0",
  // which the validator (correctly) rejects.
  const SAFE = "abcdefghijkmnpqrstuvwxyz";
  const alias =
    "demo" +
    Array.from({ length: 5 }, () => SAFE[Math.floor(Math.random() * SAFE.length)]).join("");
  const first = await fetch(`${BASE}/api/links`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url: "https://example.com", slug: alias }),
  });
  if (first.status !== 201) fail(`El alias debió crearse, llegó ${first.status}`);

  const duplicate = await fetch(`${BASE}/api/links`, {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url: "https://example.org", slug: alias }),
  });
  if (duplicate.status !== 409) fail(`El alias duplicado debió dar 409, llegó ${duplicate.status}`);
  ok(`alias /${alias} creado, y el duplicado rechazado con 409`);

  // ── 404 ───────────────────────────────────────────────────────────────────
  const missing = await fetch(`${BASE}/noexiste123`, { redirect: "manual" });
  if (missing.status !== 404) fail(`Se esperaba 404, llegó ${missing.status}`);
  ok("un slug inexistente devuelve 404");

  // ── Cleanup ───────────────────────────────────────────────────────────────
  await fetch(`${BASE}/api/links/${slug}`, { method: "DELETE" });
  await fetch(`${BASE}/api/links/${alias}`, { method: "DELETE" });

  const gone = await fetch(`${BASE}/${slug}`, { redirect: "manual" });
  if (gone.status !== 404) fail("El enlace eliminado sigue redirigiendo");
  ok("el enlace eliminado deja de redirigir");

  console.log("\nTodas las verificaciones pasaron.");
}

main().catch((e) => {
  console.error(`\nFALLÓ: ${e.message}`);
  process.exit(1);
});
