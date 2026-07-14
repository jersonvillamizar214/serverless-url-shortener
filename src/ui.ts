// The dashboard is served by the Worker itself: one deploy, no separate
// frontend host, no CORS. Plain HTML/CSS/JS on purpose — a Worker's job is to
// be small and start instantly, and a framework bundle would work against that.

export const dashboard = () => `<!doctype html>
<html lang="es">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Serverless URL Shortener — Cloudflare Workers</title>
<style>
  :root {
    --bg:#020617; --surface:#0f172a; --line:rgba(255,255,255,.1);
    --text:#e2e8f0; --muted:#64748b; --accent:#f6821f; --ok:#34d399; --err:#fb7185;
  }
  * { box-sizing:border-box }
  body {
    margin:0; background:var(--bg); color:var(--text); min-height:100vh;
    font-family: system-ui, -apple-system, "Segoe UI", sans-serif; line-height:1.55;
  }
  header { border-bottom:1px solid var(--line); }
  .wrap { max-width:960px; margin:0 auto; padding:0 24px; }
  nav { display:flex; align-items:center; gap:10px; padding:16px 0; font-weight:600; }
  .logo { width:32px; height:32px; border-radius:8px; background:var(--accent);
          color:#020617; display:grid; place-items:center; font-size:13px; font-weight:800 }
  main { padding:48px 0 64px }
  h1 { font-size:32px; letter-spacing:-.02em; margin:0 0 8px }
  h1 span { color:var(--accent) }
  .sub { color:var(--muted); margin:0 0 32px; max-width:560px }
  .card { background:var(--surface); border:1px solid var(--line); border-radius:16px; padding:24px; }
  form { display:flex; gap:8px; flex-wrap:wrap }
  input {
    flex:1; min-width:220px; padding:10px 12px; border-radius:10px; font-size:14px;
    border:1px solid var(--line); background:var(--bg); color:var(--text); outline:none;
  }
  input:focus { border-color:var(--accent) }
  input.alias { flex:0 0 150px; min-width:130px }
  button {
    padding:10px 18px; border-radius:10px; border:0; cursor:pointer; font-size:14px;
    font-weight:600; background:var(--accent); color:#020617;
  }
  button:disabled { opacity:.5; cursor:default }
  .msg { margin-top:12px; padding:10px 12px; border-radius:10px; font-size:14px; display:none }
  .msg.ok  { display:block; background:rgba(52,211,153,.1); border:1px solid rgba(52,211,153,.3); color:var(--ok) }
  .msg.err { display:block; background:rgba(251,113,133,.1); border:1px solid rgba(251,113,133,.3); color:var(--err) }
  .stats { display:grid; grid-template-columns:repeat(auto-fit,minmax(140px,1fr)); gap:16px; margin:24px 0 }
  .stat { background:var(--surface); border:1px solid var(--line); border-radius:16px; padding:18px }
  .stat b { display:block; font-size:28px; font-weight:600; margin-top:2px }
  .stat span { color:var(--muted); font-size:13px }
  table { width:100%; border-collapse:collapse; font-size:14px }
  th { text-align:left; color:var(--muted); font-size:11px; text-transform:uppercase;
       letter-spacing:.05em; padding:8px 12px; border-bottom:1px solid var(--line) }
  td { padding:10px 12px; border-bottom:1px solid rgba(255,255,255,.05) }
  td.num { text-align:right; font-variant-numeric:tabular-nums }
  a.slug { color:var(--accent); text-decoration:none; font-family:ui-monospace, monospace }
  .url { color:var(--muted); max-width:320px; overflow:hidden; text-overflow:ellipsis;
         white-space:nowrap; display:block }
  .del { background:none; color:var(--muted); border:1px solid var(--line); padding:4px 10px; font-size:12px }
  .del:hover { color:var(--err); border-color:rgba(251,113,133,.4) }
  .empty { color:var(--muted); padding:24px 12px; text-align:center }
  section { margin-top:32px }
  h2 { font-size:18px; margin:0 0 12px }
  .concepts { display:grid; grid-template-columns:repeat(auto-fit,minmax(230px,1fr)); gap:16px }
  .concept { background:rgba(255,255,255,.02); border:1px solid var(--line); border-radius:16px; padding:18px }
  .concept h3 { margin:0 0 6px; font-size:14px; color:var(--accent); font-family:ui-monospace, monospace }
  .concept p { margin:0; font-size:13px; color:var(--muted) }
  footer { border-top:1px solid var(--line); padding:24px 0; color:var(--muted); font-size:13px; margin-top:48px }
</style>
</head>
<body>
<header><div class="wrap"><nav>
  <span class="logo">CF</span> Shortener <span style="color:var(--muted);font-weight:400">· Workers</span>
</nav></div></header>

<main class="wrap">
  <h1>Acortador de URLs <span>serverless</span></h1>
  <p class="sub">
    Corre en el edge de Cloudflare: sin servidor que mantener, sin contenedor que escalar.
    La redirección lee de KV; la analítica se escribe <em>después</em> de responder.
  </p>

  <div class="card">
    <form id="form">
      <input id="url" type="url" placeholder="https://ejemplo.com/una-url-muy-larga" required>
      <input id="alias" class="alias" placeholder="alias (opcional)">
      <button type="submit" id="submit">Acortar</button>
    </form>
    <div class="msg" id="msg"></div>
  </div>

  <div class="stats">
    <div class="stat"><span>Enlaces</span><b id="s-links">—</b></div>
    <div class="stat"><span>Clics totales</span><b id="s-clicks">—</b></div>
    <div class="stat"><span>Más popular</span><b id="s-top">—</b></div>
  </div>

  <section>
    <h2>Tus enlaces</h2>
    <div class="card" style="padding:8px">
      <table>
        <thead><tr>
          <th>Enlace</th><th>Destino</th><th style="text-align:right">Clics</th><th></th>
        </tr></thead>
        <tbody id="rows"></tbody>
      </table>
      <div class="empty" id="empty">Aún no hay enlaces. Crea el primero arriba.</div>
    </div>
  </section>

  <section>
    <h2>Qué demuestra este proyecto</h2>
    <div class="concepts">
      <div class="concept">
        <h3>Stateless</h3>
        <p>No hay memoria entre peticiones: cada una puede caer en un isolate distinto, en otra ciudad. El estado vive fuera (KV, D1) — ese es el cambio mental del serverless.</p>
      </div>
      <div class="concept">
        <h3>KV en el edge</h3>
        <p>La redirección lee el destino de un almacén clave-valor replicado globalmente. Se lee muchísimo más de lo que se escribe: el caso perfecto para KV.</p>
      </div>
      <div class="concept">
        <h3>ctx.waitUntil()</h3>
        <p>La redirección se envía primero; el clic se guarda después. El visitante nunca espera por nuestra contabilidad, y el isolate sigue vivo hasta terminarla.</p>
      </div>
      <div class="concept">
        <h3>D1 (SQL serverless)</h3>
        <p>La analítica es relacional y se consulta con agregaciones — justo lo que KV hace mal. Cada almacén hace aquello en lo que es bueno.</p>
      </div>
      <div class="concept">
        <h3>Rate limiting sin servidor</h3>
        <p>El contador por IP vive en KV con TTL nativo: la ventana expira sola, sin tarea de limpieza ni cron.</p>
      </div>
      <div class="concept">
        <h3>Seguridad del redirect</h3>
        <p>Un acortador es un open redirect por diseño. Solo http/https, nada de localhost ni redes privadas (SSRF).</p>
      </div>
    </div>
  </section>
</main>

<footer class="wrap">Cloudflare Workers · KV · D1 — un solo despliegue, sin servidores.</footer>

<script>
const $ = (id) => document.getElementById(id);
const origin = location.origin;

function show(text, ok) {
  const msg = $("msg");
  msg.textContent = text;
  msg.className = "msg " + (ok ? "ok" : "err");
  setTimeout(() => { msg.className = "msg"; }, 5000);
}

async function load() {
  const [links, stats] = await Promise.all([
    fetch("/api/links").then(r => r.json()),
    fetch("/api/stats").then(r => r.json()),
  ]);

  $("s-links").textContent  = stats.totals.links ?? 0;
  $("s-clicks").textContent = stats.totals.clicks ?? 0;
  $("s-top").textContent    = stats.top[0] ? "/" + stats.top[0].slug : "—";

  const rows = $("rows");
  rows.innerHTML = "";
  $("empty").style.display = links.links.length ? "none" : "block";

  for (const link of links.links) {
    const tr = document.createElement("tr");
    tr.innerHTML =
      '<td><a class="slug" href="/' + link.slug + '" target="_blank">/' + link.slug + '</a></td>' +
      '<td><span class="url" title="' + link.url + '">' + link.url + '</span></td>' +
      '<td class="num">' + link.clicks + '</td>' +
      '<td style="text-align:right"><button class="del" data-slug="' + link.slug + '">Eliminar</button></td>';
    rows.appendChild(tr);
  }

  rows.querySelectorAll(".del").forEach(btn => {
    btn.onclick = async () => {
      await fetch("/api/links/" + btn.dataset.slug, { method: "DELETE" });
      load();
    };
  });
}

$("form").onsubmit = async (e) => {
  e.preventDefault();
  $("submit").disabled = true;

  const res = await fetch("/api/links", {
    method: "POST",
    headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ url: $("url").value, slug: $("alias").value || undefined }),
  });
  const data = await res.json();

  if (res.ok) {
    const short = origin + "/" + data.slug;
    await navigator.clipboard.writeText(short).catch(() => {});
    show("Creado: " + short + " (copiado al portapapeles)", true);
    $("url").value = "";
    $("alias").value = "";
    load();
  } else {
    show(data.error ?? "No se pudo crear el enlace.", false);
  }
  $("submit").disabled = false;
};

load();
</script>
</body>
</html>`;
