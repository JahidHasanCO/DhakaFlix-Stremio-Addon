'use strict';

const { addonBuilder } = require('stremio-addon-sdk');
const { SECTIONS, PAGE_SIZE } = require('./config');
const { sectionById } = require('./store');
const { parseQuality, normTitle, RES_RANK } = require('./parse');
const cinemeta = require('./cinemeta');
const pkg = require('../package.json');

const PREFIX = 'dhakaflix:';

function catalogId(section, type) {
  return `df-${section.id}-${type}`;
}

function buildManifest(store) {
  const catalogs = [];
  for (const s of SECTIONS) {
    for (const type of s.types) {
      const extra = [{ name: 'search' }, { name: 'skip' }];
      const genres = store.groups(s.id, type);
      if (genres.length > 1) extra.push({ name: 'genre', options: genres });
      catalogs.push({ type, id: catalogId(s, type), name: `DhakaFlix · ${s.name}`, extra });
    }
  }
  return {
    id: 'community.dhakaflix.bdix',
    version: pkg.version,
    name: 'DhakaFlix',
    description:
      'Every DhakaFlix (BDIX) movie, series, anime, documentary and wrestling section. ' +
      'Adds DhakaFlix streams to Stremio titles and DhakaFlix catalogs. Needs an ISP with DhakaFlix access.',
    resources: [
      'catalog',
      { name: 'meta', types: ['movie', 'series'], idPrefixes: [PREFIX] },
      { name: 'stream', types: ['movie', 'series'], idPrefixes: ['tt', PREFIX] },
    ],
    types: ['movie', 'series'],
    idPrefixes: ['tt', PREFIX],
    catalogs,
    behaviorHints: { adult: false, p2p: false },
  };
}

const fileUrl = (item, href) => `http://${item.host}${href}`;
const fileName = (file) => decodeURIComponent(file.u.slice(file.u.lastIndexOf('/') + 1));

function releaseInfo(item) {
  if (!item.year) return undefined;
  if (item.type === 'series') return item.endYear && item.endYear !== item.year ? `${item.year}–${item.endYear}` : `${item.year}–`;
  return String(item.year);
}

function preview(item) {
  return {
    id: PREFIX + item.id,
    type: item.type,
    name: item.title,
    poster: item.poster ? fileUrl(item, item.poster) : undefined,
    posterShape: 'poster',
    releaseInfo: releaseInfo(item),
  };
}

function searchMatches(item, words) {
  const t = normTitle(item.title);
  return words.every((w) => t.includes(w));
}

function formatSize(bytes) {
  if (!bytes) return '';
  const gb = bytes / 1024 ** 3;
  return gb >= 1 ? `${gb.toFixed(2)} GB` : `${Math.round(bytes / 1024 ** 2)} MB`;
}

function toStream(item, file) {
  const section = sectionById.get(item.section);
  const name = fileName(file);
  const q = parseQuality(`${name} ${item.folderName || ''}`);
  const label = item.type === 'series' && file.ep != null
    ? `${item.title} S${String(file.se).padStart(2, '0')}E${String(file.ep).padStart(2, '0')}`
    : `${item.title}${item.year ? ` (${item.year})` : ''}`;
  const lines = [
    label,
    [q.source, ...q.tags].filter(Boolean).join(' · '),
    q.audio ? `🔊 ${q.audio}` : null,
    [formatSize(file.s), section ? section.name : null].filter(Boolean).join(' · '),
  ].filter(Boolean);
  return {
    name: `DhakaFlix\n${q.res}`,
    description: lines.join('\n'),
    url: fileUrl(item, item.base + file.u),
    behaviorHints: {
      notWebReady: true,
      bingeGroup: `dhakaflix-${item.id}`,
      filename: name,
      videoSize: file.s || undefined,
    },
    _rank: (RES_RANK[q.res] || 0) * 1e13 + (file.s || 0),
  };
}

function sortStreams(streams) {
  const seen = new Set();
  return streams
    .filter((s) => !seen.has(s.url) && seen.add(s.url))
    .sort((a, b) => b._rank - a._rank)
    .map(({ _rank, ...s }) => s);
}

function createAddon(store) {
  const builder = new addonBuilder(buildManifest(store));

  builder.defineCatalogHandler(async ({ type, id, extra = {} }) => {
    const section = SECTIONS.find((s) => catalogId(s, type) === id);
    if (!section) return { metas: [] };
    let items = store.list(section.id, type);
    if (extra.genre) items = items.filter((it) => it.group === extra.genre);
    if (extra.search) {
      const words = String(extra.search).split(/\s+/).map(normTitle).filter(Boolean);
      items = items.filter((it) => searchMatches(it, words));
    }
    const skip = Number(extra.skip) || 0;
    return { metas: items.slice(skip, skip + PAGE_SIZE).map(preview), cacheMaxAge: 1800 };
  });

  builder.defineMetaHandler(async ({ type, id }) => {
    const item = store.get(id.slice(PREFIX.length));
    if (!item) return { meta: null };
    const section = sectionById.get(item.section);
    const meta = {
      ...preview(item),
      background: item.poster ? fileUrl(item, item.poster) : undefined,
      description: [section && section.name, item.group, item.folderName].filter(Boolean).join(' · '),
      genres: section ? [section.name] : undefined,
    };
    if (item.type === 'series') {
      const videos = new Map();
      for (const f of item.files) {
        const vid = `${PREFIX}${item.id}:${f.se}:${f.ep}`;
        if (videos.has(vid)) continue;
        videos.set(vid, {
          id: vid,
          title: f.d || `Episode ${f.ep}`,
          season: f.se,
          episode: f.ep,
          released: new Date(f.d || f.t || Date.now()).toISOString(),
        });
      }
      meta.videos = [...videos.values()];
    } else {
      meta.behaviorHints = { defaultVideoId: PREFIX + item.id };
    }
    return { meta, cacheMaxAge: 1800 };
  });

  builder.defineStreamHandler(async ({ type, id }) => {
    // DhakaFlix catalog items: "dhakaflix:<item>" or "dhakaflix:<item>:<season>:<episode>".
    if (id.startsWith(PREFIX)) {
      const [itemId, se, ep] = id.slice(PREFIX.length).split(':');
      const item = store.get(itemId);
      if (!item) return { streams: [] };
      const files = se == null ? item.files : item.files.filter((f) => f.se === Number(se) && f.ep === Number(ep));
      return { streams: sortStreams(files.map((f) => toStream(item, f))), cacheMaxAge: 3600 };
    }

    // Stremio titles: "tt1234567" or "tt1234567:<season>:<episode>".
    const [imdbId, se, ep] = id.split(':');
    const meta = await cinemeta.getMeta(type, imdbId);
    if (!meta) return { streams: [] };
    const items = store.match(type, meta.name, meta.year);
    const streams = [];
    for (const item of items) {
      const files = type === 'series' ? item.files.filter((f) => f.se === Number(se) && f.ep === Number(ep)) : item.files;
      for (const f of files) streams.push(toStream(item, f));
    }
    return { streams: sortStreams(streams), cacheMaxAge: streams.length ? 3600 : 600 };
  });

  return builder.getInterface();
}

module.exports = { createAddon, buildManifest };
