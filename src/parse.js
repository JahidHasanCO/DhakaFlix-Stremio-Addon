'use strict';

// Parsing DhakaFlix folder and file names.

const VIDEO_RE = /\.(mkv|mp4|avi|m4v|webm|ts|mov|wmv|flv|mpg|mpeg)$/i;
const IMAGE_RE = /\.(jpe?g|png|webp)$/i;
const YEAR = '(?:19|20)\\d{2}';

// "Title (2023) 720p [Dual Audio]", "Breaking Bad (TV Series 2008–2013) 1080p",
// "001. The Godfather (1972) 1080p", "WWE Battleground (19-07-2015) HDTV".
// Must not start with "(" so year buckets like "(2023)" or "(2024) RAW" don't match.
const TITLE_FOLDER_RE = new RegExp(`^(?!\\()(.+?)\\s*\\(([^()]*?)\\b(${YEAR})\\b([^()]*)\\)`);
// "Mere Yaar Ki Shaadi Hai 2002 1080p", "Ovid.And.The.Art.Of.Love.2019.720p..."
const LOOSE_TITLE_RE = new RegExp(`^(.+?)[\\s.(\\[_-]+(${YEAR})(?=[\\s.)\\]_-]|$)`);

function tidyTitle(s) {
  return s
    .replace(/^\d{3}\.\s+/, '') // IMDb Top-250 numbering: "001. "
    .replace(/[._]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

// Title folder: { title, year, endYear, tv } or null.
function parseTitleFolder(name) {
  const m = name.match(TITLE_FOLDER_RE);
  if (!m || !m[1].trim()) return null;
  const end = m[4].match(new RegExp(YEAR));
  return {
    title: tidyTitle(m[1]),
    year: Number(m[3]),
    endYear: end ? Number(end[0]) : null,
    tv: /\bTV\b|Series|Shows?\b/i.test(m[2]),
  };
}

// Any folder or file name: best effort { title, year|null }.
function parseLooseTitle(name) {
  const base = name.replace(VIDEO_RE, '');
  const folder = parseTitleFolder(base);
  if (folder) return { title: folder.title, year: folder.year };
  const yearFirst = base.match(new RegExp(`^\\((${YEAR})\\)\\s+(\\S.*)$`)); // "(1955) Pather Panchali"
  if (yearFirst) return { title: tidyTitle(yearFirst[2]), year: Number(yearFirst[1]) };
  const m = base.replace(/^\[[^\]]*\]\s*/, '').match(LOOSE_TITLE_RE);
  if (m && m[1].trim()) return { title: tidyTitle(m[1]), year: Number(m[2]) };
  const cut = base.split(/\s*[([]|\s+\d{3,4}p\b/)[0];
  return { title: tidyTitle(cut || base), year: null };
}

// "(2024) RAW" -> { year: 2024, show: 'RAW' }; year buckets like "(2023)" -> null.
function parseWeeklyFolder(name) {
  const m = name.match(new RegExp(`^\\((${YEAR})[^)]*\\)\\s*(\\S.*)$`));
  if (!m || /^(&|and)?\s*before\b/i.test(m[2]) || /^\d{3,4}p\b/i.test(m[2])) return null;
  return { year: Number(m[1]), show: m[2].trim() };
}

// "Season 05", "Season 1 (Korean Language)", "Volume 03", "Specials" -> number; else null.
function parseSeasonFolder(name) {
  if (/^specials?\b/i.test(name)) return 0;
  const m = name.match(/^(?:season|series|volume|vol\.?|part|s)\s*0*(\d{1,3})\b/i);
  return m ? Number(m[1]) : null;
}

const NOISE_RE = new RegExp(
  [
    '\\[[^\\]]*\\]', // [Group] [1080p ...]
    '\\([^)]*\\)', // (1080p BluRay ...)
    '\\b\\d{3,4}p\\b',
    '\\bx\\.?26[45]\\b',
    '\\bh\\.?26[45]\\b',
    '\\b\\d{1,2}bit\\b',
    '\\b\\d\\.\\d\\b',
    `\\b${YEAR}\\b`,
    '\\b\\d+(?:\\.\\d+)?\\s?(?:mb|gb)\\b',
    '\\b(?:2160|4k)\\b',
  ].join('|'),
  'gi'
);

// Episode from a file name. Strict patterns are always trusted; loose ones
// ("Show - 13", "Show 052", "E44") only when `seriesHint` says this is a series,
// so movie titles like "Ocean's 11" are never read as episodes.
function parseEpisode(fileName, { season = null, seriesHint = false } = {}) {
  const base = fileName.replace(VIDEO_RE, '');
  let m = base.match(/(?<![a-z0-9])S(\d{1,2})\s*[._-]?\s*E(\d{1,4})(?!\d)/i);
  if (m) return { season: Number(m[1]), episode: Number(m[2]) };
  m = base.match(/(?<![a-z0-9])S(\d{1,2})\s*[._-]?\s*Ep\.?\s*(\d{1,4})(?!\d)/i);
  if (m) return { season: Number(m[1]), episode: Number(m[2]) };
  m = base.match(/(?<![a-z0-9])Season[\s._]*(\d{1,2})\D{0,6}?Episode[\s._]*(\d{1,4})(?!\d)/i);
  if (m) return { season: Number(m[1]), episode: Number(m[2]) };
  m = base.match(/(?:^|[\s._-])(\d{1,2})x(\d{2,3})(?=$|[\s._-])/i);
  if (m) return { season: Number(m[1]), episode: Number(m[2]) };
  if (!seriesHint) return null;

  const s = season ?? 1;
  // Strip [groups], (tags), checksums, resolutions and years before guessing.
  const clean = base.replace(NOISE_RE, ' ').replace(/[._]+/g, ' ').replace(/\s+/g, ' ').trim();
  m = clean.match(/(?<![a-z0-9])(?:Episode|Ep|E)[\s-]*(\d{1,4})(?!\d)/i);
  if (m) return { season: s, episode: Number(m[1]) };
  m = clean.match(/\s-\s*(\d{1,4})(?:v\d)?(?=\s|$)/);
  if (m) return { season: s, episode: Number(m[1]) };
  const nums = clean.match(/(?:^|\s)(\d{1,4})(?=\s|$)/g);
  if (nums && nums.length) return { season: s, episode: Number(nums[nums.length - 1].trim()) };
  return null;
}

// "WWE.SmackDown.2022.04.08.HDTV" -> "2022-04-08".
function parseDate(name) {
  let m = name.match(/\b((?:19|20)\d{2})[.\-_ ](\d{2})[.\-_ ](\d{2})\b/);
  if (m) return `${m[1]}-${m[2]}-${m[3]}`;
  m = name.match(/\b(\d{2})-(\d{2})-((?:19|20)\d{2})\b/);
  if (m) return `${m[3]}-${m[2]}-${m[1]}`;
  return null;
}

// Labels shown on streams.
function parseQuality(text) {
  const t = text.toLowerCase();
  const res =
    /\b(2160p|4k|uhd)\b/.test(t) ? '4K'
    : /\b1080p\b/.test(t) ? '1080p'
    : /\b720p\b/.test(t) ? '720p'
    : /\b576p\b/.test(t) ? '576p'
    : /\b480p\b/.test(t) ? '480p'
    : /\b360p\b/.test(t) ? '360p'
    : 'SD';
  const source =
    /blu-?ray|bdrip|brrip/.test(t) ? 'BluRay'
    : /web-?dl/.test(t) ? 'WEB-DL'
    : /webrip|-web\b|\bweb\b/.test(t) ? 'WEBRip'
    : /hdrip/.test(t) ? 'HDRip'
    : /hdtv/.test(t) ? 'HDTV'
    : /dvdrip|\bdvd\b/.test(t) ? 'DVDRip'
    : /\b(hdcam|cam|hdts|telesync)\b/.test(t) ? 'CAM'
    : null;
  const tags = [];
  if (/\[3d\]|\b3d\b|h?sbs/.test(t)) tags.push('3D');
  if (/x265|hevc|h\.?265/.test(t)) tags.push('HEVC');
  if (/\b10bit\b/.test(t)) tags.push('10bit');
  if (/\bhdr\b|dolby ?vision|\bdv\b/.test(t)) tags.push('HDR');
  if (/multi audio/.test(t)) tags.push('Multi Audio');
  else if (/dual audio/.test(t)) tags.push('Dual Audio');
  if (/\besubs?\b|\bmsubs?\b|eng subs/.test(t)) tags.push('Subs');
  const audio = text.match(/\[([^\]]*\d\.\d[^\]]*)\]/); // [Hindi 2.0+English 5.1]
  return { res, source, tags, audio: audio ? audio[1] : null };
}

const RES_RANK = { '4K': 6, '1080p': 5, '720p': 4, '576p': 3, '480p': 2, '360p': 1, SD: 0 };

// Normalized key for comparing titles from different sources.
function normTitle(s) {
  return String(s || '')
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/&/g, ' and ')
    .replace(/['’`]/g, '')
    .replace(/[^a-z0-9]+/g, '');
}

module.exports = {
  VIDEO_RE,
  IMAGE_RE,
  RES_RANK,
  parseTitleFolder,
  parseLooseTitle,
  parseWeeklyFolder,
  parseSeasonFolder,
  parseEpisode,
  parseDate,
  parseQuality,
  normTitle,
  tidyTitle,
};
