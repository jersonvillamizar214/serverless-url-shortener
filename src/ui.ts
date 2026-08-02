// The dashboard is served by the Worker itself: one deploy, no separate
// frontend host, no CORS. Plain HTML/CSS/JS on purpose — a Worker's job is to
// be small and start instantly, and a framework bundle would work against that.

export const dashboard = () => `<!doctype html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Serverless URL Shortener — Cloudflare Workers</title>
<script>
  (function(){try{var t=localStorage.getItem('theme');document.documentElement.setAttribute('data-theme',t||'light');var l=localStorage.getItem('lang');if(l)document.documentElement.setAttribute('lang',l);}catch(e){document.documentElement.setAttribute('data-theme','light');}})();
</script>
<style>
  /* Light theme (default) */
  :root {
    --bg:#f6f7f9; --surface:#ffffff; --line:#e2e5ea;
    --text:#131519; --muted:#565e6a; --accent:#f6821f; --accent-ink:#ffffff;
    --ok:#059669; --err:#e11d48;
    --ok-bg:rgba(5,150,105,.08); --ok-bd:rgba(5,150,105,.3);
    --err-bg:rgba(225,29,72,.08); --err-bd:rgba(225,29,72,.3);
  }
  :root[data-theme="dark"] {
    --bg:#020617; --surface:#0f172a; --line:rgba(255,255,255,.1);
    --text:#e2e8f0; --muted:#64748b; --accent:#f6821f; --accent-ink:#020617;
    --ok:#34d399; --err:#fb7185;
    --ok-bg:rgba(52,211,153,.1); --ok-bd:rgba(52,211,153,.3);
    --err-bg:rgba(251,113,133,.1); --err-bd:rgba(251,113,133,.3);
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
          color:var(--accent-ink); display:grid; place-items:center; font-size:13px; font-weight:800 }
  .controls { margin-left:auto; display:flex; align-items:center; gap:10px }
  .lang { display:inline-flex; border:1px solid var(--line); border-radius:9px; overflow:hidden }
  .lang button { background:var(--surface); color:var(--muted); padding:5px 11px; font-size:12px;
                 font-weight:600; border:0; border-radius:0; cursor:pointer }
  .lang button.active { background:var(--accent); color:var(--accent-ink) }
  .theme { background:var(--surface); border:1px solid var(--line); color:var(--text);
           width:32px; height:32px; border-radius:9px; padding:0; font-size:14px; cursor:pointer }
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
    font-weight:600; background:var(--accent); color:var(--accent-ink);
  }
  button:disabled { opacity:.5; cursor:default }
  .msg { margin-top:12px; padding:10px 12px; border-radius:10px; font-size:14px; display:none }
  .msg.ok  { display:block; background:var(--ok-bg); border:1px solid var(--ok-bd); color:var(--ok) }
  .msg.err { display:block; background:var(--err-bg); border:1px solid var(--err-bd); color:var(--err) }
  .stats { display:grid; grid-template-columns:repeat(auto-fit,minmax(140px,1fr)); gap:16px; margin:24px 0 }
  .stat { background:var(--surface); border:1px solid var(--line); border-radius:16px; padding:18px }
  .stat b { display:block; font-size:28px; font-weight:600; margin-top:2px }
  .stat span { color:var(--muted); font-size:13px }
  table { width:100%; border-collapse:collapse; font-size:14px }
  th { text-align:left; color:var(--muted); font-size:11px; text-transform:uppercase;
       letter-spacing:.05em; padding:8px 12px; border-bottom:1px solid var(--line) }
  td { padding:10px 12px; border-bottom:1px solid var(--line) }
  td.num { text-align:right; font-variant-numeric:tabular-nums }
  a.slug { color:var(--accent); text-decoration:none; font-family:ui-monospace, monospace }
  .url { color:var(--muted); max-width:320px; overflow:hidden; text-overflow:ellipsis;
         white-space:nowrap; display:block }
  .del { background:none; color:var(--muted); border:1px solid var(--line); padding:4px 10px; font-size:12px }
  .del:hover { color:var(--err); border-color:var(--err-bd) }
  .empty { color:var(--muted); padding:24px 12px; text-align:center }
  section { margin-top:32px }
  h2 { font-size:18px; margin:0 0 12px }
  .concepts { display:grid; grid-template-columns:repeat(auto-fit,minmax(230px,1fr)); gap:16px }
  .concept { background:var(--surface); border:1px solid var(--line); border-radius:16px; padding:18px }
  .concept h3 { margin:0 0 6px; font-size:14px; color:var(--accent); font-family:ui-monospace, monospace }
  .concept p { margin:0; font-size:13px; color:var(--muted) }
  footer { border-top:1px solid var(--line); padding:24px 0; color:var(--muted); font-size:13px; margin-top:48px }
</style>
</head>
<body>
<header><div class="wrap"><nav>
  <span class="logo">CF</span> Shortener <span style="color:var(--muted);font-weight:400">· Workers</span>
  <div class="controls">
    <div class="lang">
      <button data-lang="en">EN</button><button data-lang="es">ES</button>
    </div>
    <button class="theme" id="theme-btn" aria-label="Toggle theme">☾</button>
  </div>
</nav></div></header>

<main class="wrap">
  <h1 data-i18n-html="h1">Serverless URL <span>shortener</span></h1>
  <p class="sub" data-i18n-html="sub">
    Runs on Cloudflare's edge: no server to maintain, no container to scale.
    The redirect reads from KV; analytics are written <em>after</em> responding.
  </p>

  <div class="card">
    <form id="form">
      <input id="url" type="url" data-i18n-ph="phUrl" placeholder="https://example.com/a-very-long-url" required>
      <input id="alias" class="alias" data-i18n-ph="phAlias" placeholder="alias (optional)">
      <button type="submit" id="submit" data-i18n="shorten">Shorten</button>
    </form>
    <div class="msg" id="msg"></div>
  </div>

  <div class="stats">
    <div class="stat"><span data-i18n="statLinks">Links</span><b id="s-links">—</b></div>
    <div class="stat"><span data-i18n="statClicks">Total clicks</span><b id="s-clicks">—</b></div>
    <div class="stat"><span data-i18n="statTop">Most popular</span><b id="s-top">—</b></div>
  </div>

  <section>
    <h2 data-i18n="yourLinks">Your links</h2>
    <div class="card" style="padding:8px">
      <table>
        <thead><tr>
          <th data-i18n="thLink">Link</th><th data-i18n="thDest">Destination</th>
          <th style="text-align:right" data-i18n="thClicks">Clicks</th><th></th>
        </tr></thead>
        <tbody id="rows"></tbody>
      </table>
      <div class="empty" id="empty" data-i18n="empty">No links yet. Create the first one above.</div>
    </div>
  </section>

  <section>
    <h2 data-i18n="whatTitle">What this project demonstrates</h2>
    <div class="concepts">
      <div class="concept">
        <h3 data-i18n="c1t">Stateless</h3>
        <p data-i18n="c1p">No memory between requests: each one may land on a different isolate, in another city. State lives outside (KV, D1) — that's the serverless mindset shift.</p>
      </div>
      <div class="concept">
        <h3 data-i18n="c2t">KV at the edge</h3>
        <p data-i18n="c2p">The redirect reads the destination from a globally replicated key-value store. Reads vastly outnumber writes: the perfect case for KV.</p>
      </div>
      <div class="concept">
        <h3 data-i18n="c3t">ctx.waitUntil()</h3>
        <p data-i18n="c3p">The redirect is sent first; the click is saved afterwards. The visitor never waits for our bookkeeping, and the isolate stays alive until it finishes.</p>
      </div>
      <div class="concept">
        <h3 data-i18n="c4t">D1 (serverless SQL)</h3>
        <p data-i18n="c4p">Analytics are relational and queried with aggregations — exactly what KV does poorly. Each store does what it's good at.</p>
      </div>
      <div class="concept">
        <h3 data-i18n="c5t">Serverless rate limiting</h3>
        <p data-i18n="c5p">The per-IP counter lives in KV with a native TTL: the window expires on its own, with no cleanup job or cron.</p>
      </div>
      <div class="concept">
        <h3 data-i18n="c6t">Redirect safety</h3>
        <p data-i18n="c6p">A shortener is an open redirect by design. Only http/https, no localhost or private networks (SSRF).</p>
      </div>
    </div>
  </section>
</main>

<footer class="wrap" data-i18n="footer">Cloudflare Workers · KV · D1 — a single deploy, no servers.</footer>

<script>
const $ = (id) => document.getElementById(id);
const origin = location.origin;

const DICT = {
  en: {
    h1: 'Serverless URL <span>shortener</span>',
    sub: "Runs on Cloudflare's edge: no server to maintain, no container to scale. The redirect reads from KV; analytics are written <em>after</em> responding.",
    phUrl: 'https://example.com/a-very-long-url',
    phAlias: 'alias (optional)',
    shorten: 'Shorten',
    statLinks: 'Links', statClicks: 'Total clicks', statTop: 'Most popular',
    yourLinks: 'Your links', thLink: 'Link', thDest: 'Destination', thClicks: 'Clicks',
    empty: 'No links yet. Create the first one above.',
    whatTitle: 'What this project demonstrates',
    c1t: 'Stateless', c1p: "No memory between requests: each one may land on a different isolate, in another city. State lives outside (KV, D1) — that's the serverless mindset shift.",
    c2t: 'KV at the edge', c2p: 'The redirect reads the destination from a globally replicated key-value store. Reads vastly outnumber writes: the perfect case for KV.',
    c3t: 'ctx.waitUntil()', c3p: 'The redirect is sent first; the click is saved afterwards. The visitor never waits for our bookkeeping, and the isolate stays alive until it finishes.',
    c4t: 'D1 (serverless SQL)', c4p: "Analytics are relational and queried with aggregations — exactly what KV does poorly. Each store does what it's good at.",
    c5t: 'Serverless rate limiting', c5p: 'The per-IP counter lives in KV with a native TTL: the window expires on its own, with no cleanup job or cron.',
    c6t: 'Redirect safety', c6p: 'A shortener is an open redirect by design. Only http/https, no localhost or private networks (SSRF).',
    footer: 'Cloudflare Workers · KV · D1 — a single deploy, no servers.',
    del: 'Delete',
    created: 'Created: ', copied: ' (copied to clipboard)', createFail: 'Could not create the link.',
  },
  es: {
    h1: 'Acortador de URLs <span>serverless</span>',
    sub: 'Corre en el edge de Cloudflare: sin servidor que mantener, sin contenedor que escalar. La redirección lee de KV; la analítica se escribe <em>después</em> de responder.',
    phUrl: 'https://ejemplo.com/una-url-muy-larga',
    phAlias: 'alias (opcional)',
    shorten: 'Acortar',
    statLinks: 'Enlaces', statClicks: 'Clics totales', statTop: 'Más popular',
    yourLinks: 'Tus enlaces', thLink: 'Enlace', thDest: 'Destino', thClicks: 'Clics',
    empty: 'Aún no hay enlaces. Crea el primero arriba.',
    whatTitle: 'Qué demuestra este proyecto',
    c1t: 'Stateless', c1p: 'No hay memoria entre peticiones: cada una puede caer en un isolate distinto, en otra ciudad. El estado vive fuera (KV, D1) — ese es el cambio mental del serverless.',
    c2t: 'KV en el edge', c2p: 'La redirección lee el destino de un almacén clave-valor replicado globalmente. Se lee muchísimo más de lo que se escribe: el caso perfecto para KV.',
    c3t: 'ctx.waitUntil()', c3p: 'La redirección se envía primero; el clic se guarda después. El visitante nunca espera por nuestra contabilidad, y el isolate sigue vivo hasta terminarla.',
    c4t: 'D1 (SQL serverless)', c4p: 'La analítica es relacional y se consulta con agregaciones — justo lo que KV hace mal. Cada almacén hace aquello en lo que es bueno.',
    c5t: 'Rate limiting sin servidor', c5p: 'El contador por IP vive en KV con TTL nativo: la ventana expira sola, sin tarea de limpieza ni cron.',
    c6t: 'Seguridad del redirect', c6p: 'Un acortador es un open redirect por diseño. Solo http/https, nada de localhost ni redes privadas (SSRF).',
    footer: 'Cloudflare Workers · KV · D1 — un solo despliegue, sin servidores.',
    del: 'Eliminar',
    created: 'Creado: ', copied: ' (copiado al portapapeles)', createFail: 'No se pudo crear el enlace.',
  },
};

let lang = localStorage.getItem('lang') || 'en';
let cache = { links: [], loaded: false };

function applyLang(l) {
  lang = l;
  localStorage.setItem('lang', l);
  document.documentElement.setAttribute('lang', l);
  const d = DICT[l];
  document.querySelectorAll('[data-i18n]').forEach((el) => {
    const v = d[el.dataset.i18n]; if (v != null) el.textContent = v;
  });
  document.querySelectorAll('[data-i18n-html]').forEach((el) => {
    const v = d[el.dataset.i18nHtml]; if (v != null) el.innerHTML = v;
  });
  document.querySelectorAll('[data-i18n-ph]').forEach((el) => {
    const v = d[el.dataset.i18nPh]; if (v != null) el.placeholder = v;
  });
  document.querySelectorAll('[data-lang]').forEach((b) => {
    b.classList.toggle('active', b.dataset.lang === l);
  });
  if (cache.loaded) render();
}

function applyTheme(t) {
  document.documentElement.setAttribute('data-theme', t);
  localStorage.setItem('theme', t);
  $('theme-btn').textContent = t === 'dark' ? '☀' : '☾';
}

function render() {
  const rows = $('rows');
  rows.innerHTML = '';
  $('empty').style.display = cache.links.length ? 'none' : 'block';

  for (const link of cache.links) {
    const tr = document.createElement('tr');
    tr.innerHTML =
      '<td><a class="slug" href="/' + link.slug + '" target="_blank">/' + link.slug + '</a></td>' +
      '<td><span class="url" title="' + link.url + '">' + link.url + '</span></td>' +
      '<td class="num">' + link.clicks + '</td>' +
      '<td style="text-align:right"><button class="del" data-slug="' + link.slug + '">' + DICT[lang].del + '</button></td>';
    rows.appendChild(tr);
  }

  rows.querySelectorAll('.del').forEach((btn) => {
    btn.onclick = async () => {
      await fetch('/api/links/' + btn.dataset.slug, { method: 'DELETE' });
      load();
    };
  });
}

function show(text, ok) {
  const msg = $('msg');
  msg.textContent = text;
  msg.className = 'msg ' + (ok ? 'ok' : 'err');
  setTimeout(() => { msg.className = 'msg'; }, 5000);
}

async function load() {
  const [links, stats] = await Promise.all([
    fetch('/api/links').then((r) => r.json()),
    fetch('/api/stats').then((r) => r.json()),
  ]);

  $('s-links').textContent = stats.totals.links ?? 0;
  $('s-clicks').textContent = stats.totals.clicks ?? 0;
  $('s-top').textContent = stats.top[0] ? '/' + stats.top[0].slug : '—';

  cache.links = links.links;
  cache.loaded = true;
  render();
}

$('form').onsubmit = async (e) => {
  e.preventDefault();
  $('submit').disabled = true;

  const res = await fetch('/api/links', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify({ url: $('url').value, slug: $('alias').value || undefined }),
  });
  const data = await res.json();

  if (res.ok) {
    const short = origin + '/' + data.slug;
    await navigator.clipboard.writeText(short).catch(() => {});
    show(DICT[lang].created + short + DICT[lang].copied, true);
    $('url').value = '';
    $('alias').value = '';
    load();
  } else {
    show(data.error ?? DICT[lang].createFail, false);
  }
  $('submit').disabled = false;
};

// Wire controls
document.querySelectorAll('[data-lang]').forEach((b) => {
  b.onclick = () => applyLang(b.dataset.lang);
});
$('theme-btn').onclick = () => {
  const cur = document.documentElement.getAttribute('data-theme') === 'dark' ? 'dark' : 'light';
  applyTheme(cur === 'dark' ? 'light' : 'dark');
};

applyTheme(localStorage.getItem('theme') || 'light');
applyLang(lang);
load();
</script>
</body>
</html>`;
