'use strict';

// The addon's home page: a cinema hall the moment the projector comes on.

const { SECTIONS } = require('./config');

const MAKER = {
  name: 'Jahid Hasan',
  github: 'https://github.com/JahidHasanCO',
  avatar: 'https://github.com/JahidHasanCO.png?size=160',
  repo: 'https://github.com/JahidHasanCO/DhakaFlix-Stremio-Addon',
  note: 'I built this so DhakaFlix plays inside Stremio, with posters, search and next-episode autoplay, instead of clicking through folders.',
};

const esc = (s) =>
  String(s).replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

const fmt = (n) => n.toLocaleString('en-US');

function programme(store) {
  return SECTIONS.map((s) => {
    const movies = store.list(s.id, 'movie').length;
    const series = store.list(s.id, 'series').length;
    const kind = movies && series ? 'titles' : series ? 'series' : 'movies';
    return { name: s.name, count: movies + series, kind };
  }).filter((r) => r.count > 0);
}

function renderLanding({ manifest, store, origin }) {
  const manifestUrl = `${origin}/manifest.json`;
  const stremioUrl = manifestUrl.replace(/^https?:\/\//, 'stremio://');
  const rows = programme(store);
  const total = rows.reduce((a, r) => a + r.count, 0);
  const updated = store.builtAt
    ? new Date(store.builtAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Asia/Dhaka' })
    : null;

  return `<!DOCTYPE html>
<html lang="en">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>DhakaFlix for Stremio</title>
<meta name="description" content="${esc(manifest.description)}">
<meta name="theme-color" content="#170A0E">
<link rel="preconnect" href="https://fonts.googleapis.com">
<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>
<link href="https://fonts.googleapis.com/css2?family=Big+Shoulders+Display:wght@600;800;900&family=Hind+Siliguri:wght@400;600&display=swap" rel="stylesheet">
<style>
:root {
  --hall: #170A0E;
  --velvet: #4A0E19;
  --seat: #8E1B2B;
  --light: #FFF3DA;
  --dim: #C9B79F;
  --amber: #F2B544;
  --display: "Big Shoulders Display", "Arial Narrow", sans-serif;
  --body: "Hind Siliguri", system-ui, sans-serif;
}
*, *::before, *::after { box-sizing: border-box; }
html { background: var(--hall); }
body {
  margin: 0;
  color: var(--light);
  font: 400 1.0625rem/1.65 var(--body);
  background:
    radial-gradient(120% 60% at 50% 0%, rgba(142, 27, 43, .35), transparent 70%),
    linear-gradient(var(--hall), #12070A);
  min-height: 100vh;
  -webkit-font-smoothing: antialiased;
}
/* Film grain over everything. */
body::after {
  content: "";
  position: fixed;
  inset: 0;
  pointer-events: none;
  opacity: .07;
  background-image: url("data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' width='160' height='160'%3E%3Cfilter id='n'%3E%3CfeTurbulence type='fractalNoise' baseFrequency='.9' numOctaves='2' stitchTiles='stitch'/%3E%3C/filter%3E%3Crect width='100%25' height='100%25' filter='url(%23n)'/%3E%3C/svg%3E");
}
a { color: var(--amber); text-underline-offset: .2em; }
a:hover { color: var(--light); }
:focus-visible { outline: 3px solid var(--amber); outline-offset: 3px; border-radius: 2px; }

/* Hero: the projector beam lands on the screen. */
.hall {
  position: relative;
  min-height: min(92svh, 58rem);
  display: grid;
  place-items: center;
  padding: 6rem 1.25rem 4rem;
  text-align: center;
  overflow: hidden;
  isolation: isolate;
}
.beam {
  position: absolute;
  inset: -10% 0 0;
  z-index: -1;
  /* A cone of light from the projection booth, pointing down at the title. */
  background:
    radial-gradient(40% 30% at 50% 58%, rgba(255, 243, 218, .14), transparent 70%),
    conic-gradient(at 50% -6%, transparent 163deg, rgba(255, 243, 218, .10) 170deg, rgba(255, 243, 218, .22) 180deg, rgba(255, 243, 218, .10) 190deg, transparent 197deg);
  -webkit-mask-image: linear-gradient(#000 55%, transparent 100%);
  mask-image: linear-gradient(#000 55%, transparent 100%);
  animation: beam-on 1.6s ease-out both;
}
.curtain {
  position: absolute;
  top: 0;
  bottom: 0;
  width: min(16vw, 220px);
  z-index: -1;
  /* Velvet folds: soft light and shadow, darker toward the stage. */
  background:
    linear-gradient(90deg, transparent 40%, var(--hall)),
    repeating-linear-gradient(90deg, #2c070f 0, #6a1424 14px, #8e1b2b 20px, #5a1020 28px, #2c070f 42px);
  -webkit-mask-image: linear-gradient(#000 70%, transparent);
  mask-image: linear-gradient(#000 70%, transparent);
  opacity: .8;
}
.curtain.left { left: 0; }
.curtain.right { right: 0; transform: scaleX(-1); }
.title {
  margin: 0;
  font: 900 clamp(4.2rem, 19vw, 12.5rem)/.82 var(--display);
  letter-spacing: .01em;
  text-transform: uppercase;
  color: var(--light);
  text-shadow: 0 0 .06em rgba(255, 243, 218, .55), 0 0 .5em rgba(242, 181, 68, .25);
  animation: flicker 1.6s steps(1, end) both;
}
.title small {
  display: block;
  margin-top: .35em;
  font-size: max(.2em, 1.35rem);
  font-weight: 600;
  letter-spacing: .08em;
  text-transform: none;
  color: var(--amber);
  text-shadow: none;
}
.bn {
  margin: 2.2rem 0 .3rem;
  font: 600 clamp(1.35rem, 3.6vw, 1.9rem)/1.3 var(--body);
  color: var(--light);
}
.lede { margin: 0 auto; max-width: 34rem; color: var(--dim); }
.actions { display: flex; flex-wrap: wrap; justify-content: center; gap: .75rem; margin-top: 2.2rem; }
.btn {
  display: inline-flex;
  align-items: center;
  gap: .5rem;
  padding: .85rem 1.5rem;
  border-radius: 999px;
  border: 1.5px solid var(--amber);
  font: 800 1.2rem/1 var(--display);
  letter-spacing: .04em;
  text-decoration: none;
  cursor: pointer;
  transition: background-color .15s, color .15s;
}
.btn.primary { background: var(--amber); color: var(--hall); }
.btn.primary:hover { background: var(--light); border-color: var(--light); color: var(--hall); }
.btn.ghost { background: transparent; color: var(--amber); }
.btn.ghost:hover { background: rgba(242, 181, 68, .12); color: var(--light); }
.address { margin: 1.1rem auto 0; font-size: .95rem; color: var(--dim); }
.address code { font: inherit; color: var(--light); overflow-wrap: anywhere; }
.needs { margin: .4rem 0 0; font-size: .95rem; color: var(--dim); }

/* Below the screen: a quiet left-aligned column. */
main { max-width: 46rem; margin: 0 auto; padding: 0 1.25rem 4rem; }
section { padding: 3.5rem 0 0; }
h2 {
  margin: 0 0 1.2rem;
  font: 800 clamp(2rem, 6vw, 2.9rem)/1 var(--display);
  letter-spacing: .01em;
  color: var(--light);
}
.intro { margin: -.4rem 0 1.4rem; color: var(--dim); }

.programme { list-style: none; margin: 0; padding: 0; columns: 2 18rem; column-gap: 3rem; }
.programme li {
  display: flex;
  align-items: baseline;
  gap: .6rem;
  padding: .45rem 0;
  break-inside: avoid;
  border-bottom: 1px solid rgba(255, 243, 218, .08);
}
.programme .name { font-weight: 600; }
.programme .dots { flex: 1; border-bottom: 1px dotted rgba(255, 243, 218, .25); transform: translateY(-.3em); }
.programme .count { font: 800 1.25rem/1 var(--display); color: var(--amber); font-variant-numeric: tabular-nums; }
.programme .kind { font-size: .85rem; color: var(--dim); min-width: 3.4rem; }

.steps { margin: 0; padding: 0; list-style: none; counter-reset: step; display: grid; gap: 1.1rem; }
.steps li { counter-increment: step; display: grid; grid-template-columns: 3rem 1fr; gap: .2rem 1rem; align-items: baseline; }
.steps li::before {
  content: counter(step);
  grid-row: span 2;
  font: 900 2.6rem/1 var(--display);
  color: var(--seat);
  -webkit-text-stroke: 1px var(--amber);
}
.steps strong { font-weight: 600; }
.steps span { color: var(--dim); }

.maker { display: grid; grid-template-columns: 5.5rem 1fr; gap: 1.4rem; align-items: center; }
.maker img {
  width: 5.5rem;
  height: 5.5rem;
  border-radius: 50%;
  object-fit: cover;
  border: 2px solid var(--amber);
  box-shadow: 0 0 0 6px rgba(142, 27, 43, .45);
  background: var(--velvet);
}
.maker p { margin: 0; }
.maker .who { font: 800 1.6rem/1.1 var(--display); letter-spacing: .01em; }
.maker .note { margin-top: .35rem; color: var(--dim); }
.maker .links { margin-top: .6rem; display: flex; flex-wrap: wrap; gap: 1.2rem; }

footer { max-width: 46rem; margin: 0 auto; padding: 2.5rem 1.25rem 3rem; font-size: .9rem; color: var(--dim); border-top: 1px solid rgba(255, 243, 218, .08); }
footer p { margin: .2rem 0; }

@keyframes beam-on { from { opacity: 0; } to { opacity: 1; } }
@keyframes flicker {
  0% { opacity: 0; } 18% { opacity: .55; } 24% { opacity: .1; } 34% { opacity: .85; } 40% { opacity: .35; } 52% { opacity: 1; } 100% { opacity: 1; }
}
@media (prefers-reduced-motion: reduce) {
  .beam, .title { animation: none; }
  .btn { transition: none; }
}
@media (max-width: 36rem) {
  .curtain { display: none; }
  .maker { grid-template-columns: 4.5rem 1fr; }
  .maker img { width: 4.5rem; height: 4.5rem; }
}
</style>
</head>
<body>
<header class="hall">
  <div class="beam" aria-hidden="true"></div>
  <div class="curtain left" aria-hidden="true"></div>
  <div class="curtain right" aria-hidden="true"></div>
  <div>
    <h1 class="title">DhakaFlix<small>for Stremio</small></h1>
    <p class="bn" lang="bn">আজ রাতে কী দেখবেন?</p>
    <p class="lede">Every DhakaFlix movie and series inside Stremio, with posters, search and autoplay for the next episode.</p>
    <div class="actions">
      <a class="btn primary" href="${esc(stremioUrl)}">Install in Stremio</a>
      <button class="btn ghost" type="button" id="copy" data-url="${esc(manifestUrl)}">Copy address</button>
    </div>
    <p class="address">or paste <code>${esc(manifestUrl)}</code> into Stremio's addon search</p>
    <p class="needs">Plays only on an internet connection with DhakaFlix (BDIX) access.</p>
  </div>
</header>

<main>
  <section aria-labelledby="showing">
    <h2 id="showing">Now showing</h2>
    <p class="intro">${fmt(total)} titles across ${rows.length} DhakaFlix sections, each a catalog in Stremio you can browse and search.</p>
    <ul class="programme">
${rows.map((r) => `      <li><span class="name">${esc(r.name)}</span><span class="dots" aria-hidden="true"></span><span class="count">${fmt(r.count)}</span><span class="kind">${r.kind}</span></li>`).join('\n')}
    </ul>
  </section>

  <section aria-labelledby="how">
    <h2 id="how">How to watch</h2>
    <ol class="steps">
      <li><strong>Install the addon</strong><span>Press Install in Stremio above, or paste the address into Addons in the Stremio app on your phone, TV or computer.</span></li>
      <li><strong>Open any movie or episode</strong><span>From Stremio's own pages, or from the DhakaFlix rows on the Board and in Discover.</span></li>
      <li><strong>Pick a DhakaFlix stream</strong><span>Each one shows its quality, size, audio languages and which DhakaFlix section it comes from.</span></li>
    </ol>
  </section>

  <section aria-labelledby="about">
    <h2 id="about">About</h2>
    <div class="maker">
      <img src="${esc(MAKER.avatar)}" alt="${esc(MAKER.name)}" width="88" height="88" loading="lazy">
      <div>
        <p class="who">${esc(MAKER.name)}</p>
        <p class="note">${esc(MAKER.note)}</p>
        <p class="links"><a href="${esc(MAKER.github)}">GitHub</a><a href="${esc(MAKER.repo)}">Source code</a></p>
      </div>
    </div>
  </section>
</main>

<footer>
  <p>Unofficial. Not affiliated with DhakaFlix or Stremio. Video streams straight from the DhakaFlix servers; this addon only lists them.</p>
  ${updated ? `<p>Catalog updated ${esc(updated)}.</p>` : ''}
</footer>

<script>
document.getElementById('copy').addEventListener('click', function () {
  var btn = this;
  navigator.clipboard.writeText(btn.dataset.url).then(function () {
    btn.textContent = 'Copied';
    setTimeout(function () { btn.textContent = 'Copy address'; }, 2000);
  }, function () {
    btn.textContent = 'Copy failed: select the address below';
  });
});
</script>
</body>
</html>`;
}

module.exports = { renderLanding };
