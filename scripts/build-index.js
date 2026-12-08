#!/usr/bin/env node
'use strict';

// Rebuild data/index.json.gz without starting the addon.
const { Store } = require('../src/store');

const store = new Store();
store.load();
store
  .refresh()
  .then(() => {
    for (const [id, sec] of Object.entries(store.sections)) {
      const t = { movie: 0, series: 0 };
      for (const it of sec.items) t[it.type]++;
      console.log(`${id.padEnd(14)} ${String(sec.items.length).padStart(6)} items  (${t.movie} movies, ${t.series} series)${sec.error ? '  ERROR: ' + sec.error : ''}`);
    }
  })
  .catch((err) => {
    console.error(err);
    process.exit(1);
  });
