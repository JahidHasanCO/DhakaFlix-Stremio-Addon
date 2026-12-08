'use strict';

// Title and year for IMDb ids, from Stremio's Cinemeta addon.

const { CINEMETA_URL } = require('./config');

const cache = new Map(); // `${type}:${imdbId}` -> { at, meta }
const TTL = 24 * 3600 * 1000;

async function getMeta(type, imdbId) {
  const key = `${type}:${imdbId}`;
  const hit = cache.get(key);
  if (hit && Date.now() - hit.at < TTL) return hit.meta;
  try {
    const res = await fetch(`${CINEMETA_URL}/meta/${type}/${imdbId}.json`, { signal: AbortSignal.timeout(8000) });
    if (!res.ok) return null;
    const { meta } = await res.json();
    if (!meta || !meta.name) return null;
    const year = Number(String(meta.year || meta.releaseInfo || '').match(/\d{4}/)?.[0]) || null;
    const out = { name: meta.name, year };
    cache.set(key, { at: Date.now(), meta: out });
    return out;
  } catch {
    return null;
  }
}

module.exports = { getMeta };
