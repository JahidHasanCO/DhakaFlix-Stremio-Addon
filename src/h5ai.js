'use strict';

// Client for the h5ai JSON API that every DhakaFlix server runs.
// All hrefs passed in are decoded paths ("/DHAKA-FLIX-7/English Movies/");
// hrefs returned are exactly what h5ai sends back (URL-encoded).

const { REQUEST_TIMEOUT_MS } = require('./config');

async function post(host, body, timeoutMs = REQUEST_TIMEOUT_MS) {
  const res = await fetch(`http://${host}/_h5ai/public/index.php`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(timeoutMs),
  });
  if (!res.ok) throw new Error(`h5ai ${host} HTTP ${res.status}`);
  const text = await res.text();
  try {
    return JSON.parse(text);
  } catch {
    throw new Error(`h5ai ${host} returned non-JSON`);
  }
}

// Recursive search under href. `pattern` is a PCRE regex evaluated by the server.
async function search(host, href, pattern) {
  const data = await post(host, { action: 'get', search: { href, pattern, ignorecase: true } });
  if (!Array.isArray(data.search)) throw new Error(`h5ai ${host} search: unexpected response`);
  return data.search;
}

// Direct children (files and folders) of href.
async function list(host, href) {
  const data = await post(host, { action: 'get', items: { href, what: 1 } });
  const items = Array.isArray(data.items) ? data.items : [];
  return items.filter((it) => {
    const p = decodeURIComponent(it.href);
    if (p === href || !p.startsWith(href)) return false;
    const rest = p.slice(href.length).replace(/\/$/, '');
    return rest.length > 0 && !rest.includes('/');
  });
}

// Search a whole tree. Very large result sets make the server fail, so on
// failure we split the tree into its subfolders and search each separately.
async function searchTree(host, href, pattern, { log = () => {}, depth = 0 } = {}) {
  try {
    return await search(host, href, pattern);
  } catch (err) {
    if (depth >= 3) throw err;
    log(`  splitting ${href} (${err.message})`);
  }
  const children = await list(host, href);
  const out = [];
  // Files directly in this folder that match the pattern.
  const re = new RegExp(pattern, 'i');
  for (const it of children) {
    if (it.size != null && re.test(decodeURIComponent(it.href))) out.push(it);
  }
  for (const it of children) {
    if (it.size != null) continue;
    const sub = decodeURIComponent(it.href);
    out.push(...(await searchTree(host, sub, pattern, { log, depth: depth + 1 })));
  }
  return out;
}

module.exports = { search, list, searchTree };
