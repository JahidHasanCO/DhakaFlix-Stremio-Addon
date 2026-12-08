'use strict';

// Turns the raw file lists from h5ai into Stremio items (movies and series).

const crypto = require('crypto');
const h5ai = require('./h5ai');
const { MIN_VIDEO_BYTES } = require('./config');
const {
  VIDEO_RE,
  IMAGE_RE,
  parseTitleFolder,
  parseLooseTitle,
  parseWeeklyFolder,
  parseSeasonFolder,
  parseEpisode,
  parseDate,
} = require('./parse');

const VIDEO_PATTERN = '\\.(mkv|mp4|avi|m4v|webm|ts|mov|wmv|flv|mpg|mpeg)$';
const IMAGE_PATTERN = '\\.(jpe?g|png|webp)$';

function shortId(s) {
  return crypto.createHash('sha1').update(s).digest('base64url').slice(0, 12);
}

// Where in a file's path the item lives.
// Returns { key, dirs, group, title, year, endYear, tv, weekly } where `dirs`
// are the item's folders below the section root.
function locate(section, segs) {
  const dirs = segs.slice(0, -1);
  const file = segs[segs.length - 1];

  // 1. Nearest-to-root folder named like "Title (Year) ...".
  for (let i = 0; i < dirs.length; i++) {
    const t = parseTitleFolder(dirs[i]);
    if (t) return { dirs: dirs.slice(0, i + 1), group: i > 0 ? dirs[0] : null, ...t };
  }

  const parent = dirs[dirs.length - 1];

  // 2. Weekly shows: "(2024) RAW/WWE.RAW.2024.01.01.mkv" -> series "WWE RAW", season 2024.
  if (section.weekly && parent) {
    const w = parseWeeklyFolder(parent);
    if (w) {
      const org = (dirs[0] || '').replace(/\s+Wrestling$/i, '').trim();
      const title = org && !w.show.toLowerCase().startsWith(org.toLowerCase()) ? `${org} ${w.show}` : w.show;
      return {
        dirs: dirs.slice(0, -1).concat(`#weekly:${w.show}`),
        group: dirs[0] || null,
        title,
        year: null,
        endYear: null,
        tv: true,
        weekly: true,
      };
    }
  }

  // 3. Folder without a year in parens, below a top-level bucket:
  //    "Hindi Movies/(2002)/Mere Yaar Ki Shaadi Hai 2002 1080p/file.mkv".
  if (dirs.length >= 2) {
    let i = dirs.length - 1;
    if (parseSeasonFolder(dirs[i]) != null && i >= 2) i--;
    const t = parseLooseTitle(dirs[i]);
    if (!t.year) t.year = parseLooseTitle(file).year;
    return { dirs: dirs.slice(0, i + 1), group: dirs[0], ...t, endYear: null, tv: i < dirs.length - 1 };
  }

  // 4. The file itself is the item: "English Movies/(2023)/Some.Movie.2023.mkv".
  const t = parseLooseTitle(file);
  return { dirs: segs, group: dirs[0] || null, ...t, endYear: null, tv: false };
}

// Build items for one section from h5ai search results.
function buildItems(section, videos, images = []) {
  const root = section.root;
  const groups = new Map();

  for (const v of videos) {
    const path = decodeURIComponent(v.href);
    if (!path.startsWith(root) || !VIDEO_RE.test(path)) continue;
    const size = v.size || 0;
    if (size && size < MIN_VIDEO_BYTES) continue;
    if (/(^|[\s._\-[(])sample([\s._\-\])]|$)/i.test(path.split('/').pop())) continue;
    const segs = path.slice(root.length).split('/').filter(Boolean);
    if (!segs.length) continue;

    const loc = locate(section, segs);
    const key = section.id + '/' + loc.dirs.join('/');
    let g = groups.get(key);
    if (!g) {
      g = { loc, key, files: [] };
      groups.set(key, g);
    }
    g.files.push({ href: v.href, size, time: v.time || 0, segs });
  }

  // Posters: first image in each folder.
  const imageByFolder = new Map();
  for (const im of images) {
    const path = decodeURIComponent(im.href);
    if (!IMAGE_RE.test(path)) continue;
    const folder = path.slice(0, path.lastIndexOf('/'));
    if (!imageByFolder.has(folder)) imageByFolder.set(folder, im.href);
  }

  const items = [];
  for (const g of groups.values()) items.push(finishItem(section, g, imageByFolder));
  return items;
}

function finishItem(section, g, imageByFolder) {
  const { loc } = g;
  const itemDepth = loc.dirs.length; // segments belonging to the item itself
  const isFileItem = g.files.length === 1 && g.files[0].segs.length === itemDepth;
  const seasonDirs = (f) => f.segs.slice(itemDepth, -1);
  const hasSeasonFolder = g.files.some((f) => seasonDirs(f).some((d) => parseSeasonFolder(d) != null));
  const seriesHint = loc.tv || loc.weekly || hasSeasonFolder || !section.types.includes('movie');

  const files = g.files.map((f) => {
    const name = f.segs[f.segs.length - 1];
    let season = null;
    for (const d of seasonDirs(f)) {
      const s = parseSeasonFolder(d);
      if (s != null) season = s;
    }
    const out = { u: f.href, n: name, s: f.size, t: f.time };
    if (loc.weekly) {
      out.d = parseDate(name);
      return out;
    }
    const ep = parseEpisode(name, { season, seriesHint });
    if (ep) {
      out.se = ep.season;
      out.ep = ep.episode;
    } else if (season != null) {
      out.se = season;
    }
    return out;
  });

  const numbered = files.filter((f) => f.ep != null).length;
  let type;
  if (loc.weekly) type = 'series';
  else if (!section.types.includes('movie')) type = 'series';
  else if (!section.types.includes('series')) type = 'movie';
  else type = numbered > 0 || hasSeasonFolder || files.length > 2 ? 'series' : 'movie';

  if (type === 'series') numberEpisodes(files, loc.weekly);

  const decodedFolder = section.root + loc.dirs.filter((d) => !d.startsWith('#weekly:')).join('/');
  const itemFolder = isFileItem ? decodedFolder.slice(0, decodedFolder.lastIndexOf('/')) : decodedFolder;
  let poster = imageByFolder.get(itemFolder) || null;
  if (!poster && type === 'series') {
    // Some series keep the poster one level down (season folder).
    for (const f of g.files) {
      const p = decodeURIComponent(f.href);
      const hit = imageByFolder.get(p.slice(0, p.lastIndexOf('/')));
      if (hit) {
        poster = hit;
        break;
      }
    }
  }

  // Store file paths relative to the item's folder to keep the index small.
  const base = commonDir(files.map((f) => f.u));
  for (const f of files) {
    f.u = f.u.slice(base.length);
    delete f.n; // derived from u when needed
  }

  const years = loc.weekly ? files.map((f) => f.se).filter(Boolean) : [];
  return {
    id: shortId(g.key),
    section: section.id,
    host: section.host,
    type,
    title: loc.title,
    year: loc.year || (years.length ? Math.min(...years) : null),
    endYear: loc.endYear || (years.length > 1 ? Math.max(...years) : null),
    group: loc.group && !loc.group.startsWith('#') ? loc.group : null,
    base,
    folderName: isFileItem ? null : loc.dirs.filter((d) => !d.startsWith('#weekly:')).slice(-1)[0] || null,
    poster,
    time: Math.max(...files.map((f) => f.t || 0)),
    files,
  };
}

// Longest common folder prefix of hrefs, ending in "/".
function commonDir(hrefs) {
  let p = hrefs[0].slice(0, hrefs[0].lastIndexOf('/') + 1);
  for (const h of hrefs) while (!h.startsWith(p)) p = p.slice(0, p.lastIndexOf('/', p.length - 2) + 1);
  return p;
}

// Give every series file a season and episode number. Files we could not
// number get the next free numbers in their season, in file-name order.
function numberEpisodes(files, weekly) {
  if (weekly) {
    files.sort((a, b) => (a.d || a.n).localeCompare(b.d || b.n));
    const perYear = new Map();
    for (const f of files) {
      const year = Number((f.d || '').slice(0, 4)) || 1;
      const n = (perYear.get(year) || 0) + 1;
      perYear.set(year, n);
      f.se = year;
      f.ep = n;
    }
    return;
  }
  const bySeason = new Map();
  for (const f of files) {
    if (f.se == null) f.se = 1;
    if (!bySeason.has(f.se)) bySeason.set(f.se, []);
    bySeason.get(f.se).push(f);
  }
  for (const list of bySeason.values()) {
    let next = Math.max(0, ...list.filter((f) => f.ep != null).map((f) => f.ep)) + 1;
    list
      .filter((f) => f.ep == null)
      .sort((a, b) => a.n.localeCompare(b.n, undefined, { numeric: true }))
      .forEach((f) => {
        f.ep = next++;
      });
  }
  files.sort((a, b) => a.se - b.se || a.ep - b.ep || b.s - a.s);
}

// Crawl one section on its server.
async function crawlSection(section, log = () => {}) {
  const started = Date.now();
  const videos = await h5ai.searchTree(section.host, section.root, VIDEO_PATTERN, { log });
  let images = [];
  try {
    images = await h5ai.searchTree(section.host, section.root, IMAGE_PATTERN, { log });
  } catch (err) {
    log(`  ${section.id}: posters skipped (${err.message})`);
  }
  const items = buildItems(section, videos, images);
  log(`  ${section.id}: ${videos.length} files -> ${items.length} items in ${((Date.now() - started) / 1000).toFixed(1)}s`);
  return items;
}

module.exports = { buildItems, crawlSection, locate, VIDEO_PATTERN };
