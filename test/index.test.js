'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const { buildItems } = require('../src/indexer');
const { Store } = require('../src/store');
const { SECTIONS } = require('../src/config');

const section = (id) => SECTIONS.find((s) => s.id === id);
const GB = 1024 ** 3;
const file = (path, size = GB) => ({ href: encodeURI(path), size, time: 1700000000000 });

test('movie folders become one movie with every file as a stream', () => {
  const items = buildItems(section('english'), [
    file('/DHAKA-FLIX-7/English Movies/(2023)/65 (2023) 720p [Dual Audio]/65 (2023) 720p BluRay x264 ESub [Dual Audio][Hindi 2.0+English 5.1] -mkvC.mkv'),
    file('/DHAKA-FLIX-7/English Movies/(2023)/65 (2023) 720p [Dual Audio]/65 (2023) Sample.mkv', 5 * 1024 * 1024),
    file('/DHAKA-FLIX-7/English Movies/(2008)/The Dark Knight (2008) 720p/a.mkv'),
    file('/DHAKA-FLIX-7/English Movies/(2008)/The Dark Knight (2008) 720p/b.mkv'),
    file('/DHAKA-FLIX-7/English Movies/(2008)/The Dark Knight (2008) 720p/c.mkv'),
  ]);
  assert.equal(items.length, 2);
  const m65 = items.find((i) => i.title === '65');
  assert.equal(m65.type, 'movie');
  assert.equal(m65.year, 2023);
  assert.equal(m65.group, '(2023)');
  assert.equal(m65.files.length, 1, 'sample skipped');
  const dk = items.find((i) => i.title === 'The Dark Knight');
  assert.equal(dk.type, 'movie', 'several versions in a movie section stay one movie');
  assert.equal(dk.files.length, 3);
});

test('series folders get seasons and episodes', () => {
  const root = '/DHAKA-FLIX-12/TV-WEB-Series/TV Series ♥  A  —  L/Breaking Bad (TV Series 2008–2013) 1080p [Dual Audio]';
  const [bb] = buildItems(section('tv'), [
    file(`${root}/Season 1/Breaking Bad S01E02  1080p.mkv`),
    file(`${root}/Season 1/Breaking Bad S01E01  1080p.mkv`),
    file(`${root}/Season 2/Breaking Bad S02E01  1080p.mkv`),
  ]);
  assert.equal(bb.type, 'series');
  assert.equal(bb.title, 'Breaking Bad');
  assert.equal(bb.endYear, 2013);
  assert.deepEqual(bb.files.map((f) => [f.se, f.ep]), [[1, 1], [1, 2], [2, 1]]);
});

test('anime with bare episode numbers', () => {
  const root = '/DHAKA-FLIX-10/Anime & Cartoon TV Series/Anime-TV Series ♥  G  —  M/Ginga Eiyuu Densetsu (TV Cartoon 1988– ) 720p/Season 1-4';
  const [g] = buildItems(section('anime'), [file(`${root}/Ginga Eiyuu Densetsu 052.mp4`), file(`${root}/Ginga Eiyuu Densetsu 001.mp4`)]);
  assert.deepEqual(g.files.map((f) => [f.se, f.ep]), [[1, 1], [1, 52]]);
});

test('weekly wrestling shows become one series per show', () => {
  const items = buildItems(section('wwe'), [
    file('/DHAKA-FLIX-10/WWE & AEW Wrestling/WWE Wrestling/(2022) RAW/WWE.RAW.2022.01.10.HDTV.mp4'),
    file('/DHAKA-FLIX-10/WWE & AEW Wrestling/WWE Wrestling/(2022) RAW/WWE.RAW.2022.01.03.HDTV.mp4'),
    file('/DHAKA-FLIX-10/WWE & AEW Wrestling/WWE Wrestling/(2023) RAW/WWE.RAW.2023.01.02.HDTV.mp4'),
    file('/DHAKA-FLIX-10/WWE & AEW Wrestling/WWE Wrestling/(2019) PPV/WWE NXT TakeOver-XXV (01-06-2019) HDTV/WWE.NXT.TakeOver.XXV.2019.mp4'),
  ]);
  const raw = items.find((i) => i.title === 'WWE RAW');
  assert.equal(raw.type, 'series');
  assert.deepEqual(raw.files.map((f) => [f.se, f.ep, f.d]), [[2022, 1, '2022-01-03'], [2022, 2, '2022-01-10'], [2023, 1, '2023-01-02']]);
  const ppv = items.find((i) => i.title.startsWith('WWE NXT TakeOver'));
  assert.equal(ppv.type, 'movie');
  assert.equal(ppv.year, 2019);
});

test('documentaries: single file is a movie, a Season folder is a series', () => {
  const items = buildItems(section('documentary'), [
    file('/DHAKA-FLIX-10/Documentary/13th (TV Documentary 2016) 720p WEBRip/13th.2016.mkv'),
    file('/DHAKA-FLIX-10/Documentary/The Civil War (TV Documentary 1990) 1080p/Season 1/The.Civil.War.S01E09.mkv'),
  ]);
  assert.equal(items.find((i) => i.title === '13th').type, 'movie');
  assert.equal(items.find((i) => i.title === 'The Civil War').type, 'series');
});

test('matching Cinemeta titles', () => {
  const store = new Store();
  const item = (id, title, year, type = 'movie') => ({ id, title, year, type, section: 'english', files: [], time: 0 });
  store.sections = {
    english: {
      items: [
        item('a', 'Spider-Man - No Way Home', 2021),
        item('b', 'House M D', 2004, 'series'),
        item('c', 'The Office US', 2005, 'series'),
        item('d', 'The Office UK', 2001, 'series'),
        item('e', 'It', 2017),
        item('f', 'It Follows', 2014),
      ],
    },
  };
  store.reindex();
  const ids = (t, n, y) => store.match(t, n, y).map((i) => i.id).sort();
  assert.deepEqual(ids('movie', 'Spider-Man: No Way Home', 2021), ['a']);
  assert.deepEqual(ids('movie', 'Spider-Man: No Way Home', 2005), [], 'year must agree');
  assert.deepEqual(ids('series', 'House', 2004), ['b']);
  assert.deepEqual(ids('series', 'The Office', 2005), ['c'], 'suffix fallback respects the year');
  assert.deepEqual(ids('movie', 'It', 2017), ['e'], 'short titles never fuzzy-match');
  assert.deepEqual(ids('series', 'House', null), [], 'no fuzzy match without a year');
});
