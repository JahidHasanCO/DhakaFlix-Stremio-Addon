'use strict';

// Every DhakaFlix video section, as linked from http://172.16.50.4/.
// types:  which Stremio catalog types this section produces.
// weekly: folders named "(2024) RAW" holding dated files become one series per show.
// order:  'name' keeps folder order (IMDb Top-250 is numbered); default is newest first.
const SECTIONS = [
  { id: 'english', name: 'English Movies', host: '172.16.50.7', root: '/DHAKA-FLIX-7/English Movies/', types: ['movie'] },
  { id: 'english1080', name: 'English Movies 1080p', host: '172.16.50.14', root: '/DHAKA-FLIX-14/English Movies (1080p)/', types: ['movie'] },
  { id: 'top250', name: 'IMDb Top-250', host: '172.16.50.14', root: '/DHAKA-FLIX-14/IMDb Top-250 Movies/', types: ['movie'], order: 'name' },
  { id: 'hindi', name: 'Hindi Movies', host: '172.16.50.14', root: '/DHAKA-FLIX-14/Hindi Movies/', types: ['movie'] },
  { id: 'south', name: 'South Indian Movies', host: '172.16.50.14', root: '/DHAKA-FLIX-14/SOUTH INDIAN MOVIES/South Movies/', types: ['movie'] },
  { id: 'southdub', name: 'South Hindi Dubbed', host: '172.16.50.14', root: '/DHAKA-FLIX-14/SOUTH INDIAN MOVIES/Hindi Dubbed/', types: ['movie'] },
  { id: 'bangla', name: 'Kolkata Bangla Movies', host: '172.16.50.7', root: '/DHAKA-FLIX-7/Kolkata Bangla Movies/', types: ['movie'] },
  { id: 'foreign', name: 'Foreign Language Movies', host: '172.16.50.7', root: '/DHAKA-FLIX-7/Foreign Language Movies/', types: ['movie'] },
  { id: 'animation', name: 'Animation Movies', host: '172.16.50.14', root: '/DHAKA-FLIX-14/Animation Movies/', types: ['movie'] },
  { id: 'animation1080', name: 'Animation Movies 1080p', host: '172.16.50.14', root: '/DHAKA-FLIX-14/Animation Movies (1080p)/', types: ['movie'] },
  { id: '3d', name: '3D Movies', host: '172.16.50.7', root: '/DHAKA-FLIX-7/3D Movies/', types: ['movie'] },
  { id: 'tv', name: 'TV & Web Series', host: '172.16.50.12', root: '/DHAKA-FLIX-12/TV-WEB-Series/', types: ['series'] },
  { id: 'korean', name: 'Korean TV & Web Series', host: '172.16.50.14', root: '/DHAKA-FLIX-14/KOREAN TV & WEB Series/', types: ['series'] },
  { id: 'anime', name: 'Anime & Cartoon Series', host: '172.16.50.10', root: '/DHAKA-FLIX-10/Anime & Cartoon TV Series/', types: ['series'] },
  { id: 'documentary', name: 'Documentary', host: '172.16.50.10', root: '/DHAKA-FLIX-10/Documentary/', types: ['movie', 'series'] },
  { id: 'wwe', name: 'WWE & AEW Wrestling', host: '172.16.50.10', root: '/DHAKA-FLIX-10/WWE & AEW Wrestling/', types: ['movie', 'series'], weekly: true },
  { id: 'awards', name: 'Awards & TV Shows', host: '172.16.50.10', root: '/DHAKA-FLIX-10/Awards & TV Shows/', types: ['movie', 'series'] },
];

const env = process.env;

module.exports = {
  SECTIONS,
  // 7000 is taken by AirPlay Receiver on macOS.
  PORT: Number(env.PORT) || 7010,
  DATA_DIR: env.DHAKAFLIX_DATA || require('path').join(__dirname, '..', 'data'),
  // How often the index is rebuilt while the addon runs.
  REFRESH_HOURS: Number(env.REFRESH_HOURS) || 6,
  // Sections crawled at the same time; kept low to be gentle with the servers.
  CRAWL_CONCURRENCY: Number(env.CRAWL_CONCURRENCY) || 3,
  REQUEST_TIMEOUT_MS: Number(env.REQUEST_TIMEOUT_MS) || 120000,
  CINEMETA_URL: 'https://v3-cinemeta.strem.io',
  PAGE_SIZE: 100,
  // Files smaller than this are treated as samples/trailers and skipped.
  MIN_VIDEO_BYTES: 15 * 1024 * 1024,
};
