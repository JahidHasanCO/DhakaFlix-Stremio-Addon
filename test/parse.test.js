'use strict';

const test = require('node:test');
const assert = require('node:assert/strict');
const p = require('../src/parse');

test('title folders', () => {
  assert.deepEqual(p.parseTitleFolder('65 (2023) 720p [Dual Audio]'), { title: '65', year: 2023, endYear: null, tv: false });
  assert.deepEqual(p.parseTitleFolder('Breaking Bad (TV Series 2008–2013) 1080p [Dual Audio]'), { title: 'Breaking Bad', year: 2008, endYear: 2013, tv: true });
  assert.deepEqual(p.parseTitleFolder('9-1-1 (TV Series 2018– ) 720p'), { title: '9-1-1', year: 2018, endYear: null, tv: true });
  assert.equal(p.parseTitleFolder('002. The Godfather (1972) 1080p [Dual Audio]').title, 'The Godfather');
  assert.equal(p.parseTitleFolder('WWE Battleground (19-07-2015) HDTV').year, 2015);
  assert.equal(p.parseTitleFolder('Samurai II-Duel at Ichijoji Temple (1955) (Japan)').year, 1955);
  assert.equal(p.parseTitleFolder('Comicstaan (TV Shows 2018– ) 720p').tv, true);
  assert.equal(p.parseTitleFolder('#Cats_The_Mewvie (TV Documentary 2020) 720p WEBRip').tv, true);
  assert.equal(p.parseTitleFolder('(2023)'), null);
  assert.equal(p.parseTitleFolder('(2024) RAW'), null);
  assert.equal(p.parseTitleFolder('(1995) 1080p & Before'), null);
  assert.equal(p.parseTitleFolder('Korean Language'), null);
  assert.equal(p.parseTitleFolder('Season 1'), null);
});

test('loose titles', () => {
  assert.deepEqual(p.parseLooseTitle('Mere Yaar Ki Shaadi Hai 2002 1080p'), { title: 'Mere Yaar Ki Shaadi Hai', year: 2002 });
  assert.deepEqual(p.parseLooseTitle('Ovid.And.The.Art.Of.Love.2019.720p.WEBRip.800MB.x264-GalaxyRG.mkv'), { title: 'Ovid And The Art Of Love', year: 2019 });
  assert.deepEqual(p.parseLooseTitle('Thor The Dark World (2013) 1080p [3D].mp4'), { title: 'Thor The Dark World', year: 2013 });
});

test('weekly folders', () => {
  assert.deepEqual(p.parseWeeklyFolder('(2024) RAW'), { year: 2024, show: 'RAW' });
  assert.deepEqual(p.parseWeeklyFolder('(2022) SmackDown'), { year: 2022, show: 'SmackDown' });
  assert.equal(p.parseWeeklyFolder('(2023)'), null);
  assert.equal(p.parseWeeklyFolder('(1995) & Before'), null);
  assert.equal(p.parseWeeklyFolder('(1995) 1080p & Before'), null);
});

test('season folders', () => {
  assert.equal(p.parseSeasonFolder('Season 1'), 1);
  assert.equal(p.parseSeasonFolder('Season 05'), 5);
  assert.equal(p.parseSeasonFolder('Season 1 (Korean Language)'), 1);
  assert.equal(p.parseSeasonFolder('Volume 03'), 3);
  assert.equal(p.parseSeasonFolder('Specials'), 0);
  assert.equal(p.parseSeasonFolder('Breaking Bad (TV Series 2008–2013)'), null);
});

test('episodes: strict patterns', () => {
  const e = (f, o) => p.parseEpisode(f, o);
  assert.deepEqual(e('Breaking Bad S01E01  1080p BluRay x265 HEVC ESub [Dual Audio][Hindi 2.0+English 5.1] -MsMod.mkv'), { season: 1, episode: 1 });
  assert.deepEqual(e('Martial.Master.(Wu.Shen.Zhu.Zai).S01E383.mp4'), { season: 1, episode: 383 });
  assert.deepEqual(e('24 (2001) - S07E19 - Day 7 200 A.M. - 300 A.M. (1080p BluRay x265 ImE).mkv'), { season: 7, episode: 19 });
  assert.deepEqual(e('[AnimeKayo] Ace Attorney S2 Ep 11 1080p Dual Audio HEVC [Marshall].mkv'), { season: 2, episode: 11 });
  assert.deepEqual(e('Martin Mystery Season 1 Episode 6_ Mystery if the vanishing_(480p).mp4'), { season: 1, episode: 6 });
  assert.deepEqual(e('[Toonworld4all] Haddi Mera Buddy - Season 02 - Episode 14.03 The Grim show 576p.mkv'), { season: 2, episode: 14 });
  assert.deepEqual(e('Through_the_Wormhole_S01E08_x265_1080p_BluRay_30nama_30NAMA.mkv'), { season: 1, episode: 8 });
});

test('episodes: loose patterns only for series', () => {
  const e = (f, season = 1) => p.parseEpisode(f, { season, seriesHint: true });
  assert.deepEqual(e('[DeadFish] Arakawa Under the Bridge - 13 [BD][720p][AAC].mp4'), { season: 1, episode: 13 });
  assert.deepEqual(e('[DB]Ace of the Diamond Second Season_-_15_(10bit_720p_x265).mkv', 2), { season: 2, episode: 15 });
  assert.deepEqual(e('7th Time Loop - 06.mkv'), { season: 1, episode: 6 });
  assert.deepEqual(e('Ginga Eiyuu Densetsu 052.mp4'), { season: 1, episode: 52 });
  assert.deepEqual(e('Looney Tunes Platinum Collection Volume Three E44 A Gruesome Twosome.mp4', 3), { season: 3, episode: 44 });
  assert.deepEqual(e('[HorribleSubs] RErideD - Tokigoe no Derrida - 04 [720p].mkv'), { season: 1, episode: 4 });
  assert.deepEqual(e('[KayoaAime] Utawarerumono - 20 [Dual Audio][1080p BluRay x265 HEVC 10bit ESub].mkv'), { season: 1, episode: 20 });
  // Movies never get loose matching.
  assert.equal(p.parseEpisode("Ocean's 11 (2001) 720p.mkv"), null);
  assert.equal(p.parseEpisode('65 (2023) 720p BluRay x264 ESub [Dual Audio][Hindi 2.0+English 5.1] -mkvC.mkv'), null);
});

test('dates', () => {
  assert.equal(p.parseDate('WWE.SmackDown.2022.04.08.HDTV.x264-Star.mp4'), '2022-04-08');
  assert.equal(p.parseDate('AEW All Out (07-09-2024) HDTV'), '2024-09-07');
});

test('quality', () => {
  const q = p.parseQuality('65 (2023) 720p BluRay x264 ESub [Dual Audio][Hindi 2.0+English 5.1] -mkvC.mkv');
  assert.equal(q.res, '720p');
  assert.equal(q.source, 'BluRay');
  assert.deepEqual(q.tags, ['Dual Audio', 'Subs']);
  assert.equal(q.audio, 'Hindi 2.0+English 5.1');
  const h = p.parseQuality('The Help (2011) 1080p BluRay x265 HEVC 10bit AAC 5.1 MSubs-Tigole.mkv');
  assert.equal(h.res, '1080p');
  assert.deepEqual(h.tags, ['HEVC', '10bit', 'Subs']);
});

test('title normalization', () => {
  assert.equal(p.normTitle('Spider-Man - No Way Home'), p.normTitle('Spider-Man: No Way Home'));
  assert.equal(p.normTitle('The Lord of the Rings-The Return of the King'), p.normTitle('The Lord of the Rings: The Return of the King'));
  assert.equal(p.normTitle("A Tourist's Guide to Love"), p.normTitle('A Tourist’s Guide to Love'));
  assert.equal(p.normTitle('Malasaña 32'), p.normTitle('Malasana 32'));
  assert.equal(p.normTitle('Fast & Furious'), p.normTitle('Fast and Furious'));
});

test('checksums and years are not episodes', () => {
  const e = (f) => p.parseEpisode(f, { season: 1, seriesHint: true });
  assert.deepEqual(e('Beet the Vandel Buster Excellion - 21 [E7479C56] [dp].mkv'), { season: 1, episode: 21 });
  assert.deepEqual(e('[CBM]_Hakuouki_Reimei-roku_-_08_-_The_Shackles_of_Pandemonium_[720p]_[E3083A3C].mkv'), { season: 1, episode: 8 });
  assert.deepEqual(e('[DBNL] DragonBall - 131 - Walking Their Own Ways [DR][x264][E7587A5F].mkv'), { season: 1, episode: 131 });
  assert.deepEqual(e('The Last Summoner - 07 [1080p HEVC][E9177F77].mkv'), { season: 1, episode: 7 });
});

test('year-first folders', () => {
  assert.deepEqual(p.parseLooseTitle('(1955) Pather Panchali'), { title: 'Pather Panchali', year: 1955 });
});
