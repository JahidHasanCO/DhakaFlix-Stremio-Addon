'use strict';

// The in-memory index of every DhakaFlix item, persisted to data/index.json.gz.

const fs = require('fs');
const path = require('path');
const zlib = require('zlib');
const { SECTIONS, DATA_DIR, CRAWL_CONCURRENCY } = require('./config');
const { crawlSection } = require('./indexer');
const { normTitle } = require('./parse');

const FILE = path.join(DATA_DIR, 'index.json.gz');
const sectionById = new Map(SECTIONS.map((s) => [s.id, s]));

function titleKeys(title) {
  const k = normTitle(title);
  if (!k) return [];
  const keys = [k];
  if (k.startsWith('the') && k.length > 3) keys.push(k.slice(3));
  return keys;
}

class Store {
  constructor() {
    this.sections = {}; // id -> { items, builtAt, error }
    this.builtAt = 0;
    this.refreshing = null;
    this.reindex();
  }

  reindex() {
    this.byId = new Map();
    this.byKey = new Map();
    this.lists = new Map(); // `${section}:${type}` -> items in catalog order
    for (const [sid, sec] of Object.entries(this.sections)) {
      const conf = sectionById.get(sid);
      if (!conf) continue;
      for (const item of sec.items) {
        this.byId.set(item.id, item);
        for (const k of titleKeys(item.title)) {
          if (!this.byKey.has(k)) this.byKey.set(k, []);
          this.byKey.get(k).push(item);
        }
        const lk = `${sid}:${item.type}`;
        if (!this.lists.has(lk)) this.lists.set(lk, []);
        this.lists.get(lk).push(item);
      }
      for (const type of ['movie', 'series']) {
        const list = this.lists.get(`${sid}:${type}`);
        if (!list) continue;
        if (conf.order === 'name') list.sort((a, b) => (a.folderName || a.title).localeCompare(b.folderName || b.title));
        else list.sort((a, b) => b.time - a.time);
      }
    }
  }

  get size() {
    return this.byId.size;
  }

  get(id) {
    return this.byId.get(id);
  }

  list(sectionId, type) {
    return this.lists.get(`${sectionId}:${type}`) || [];
  }

  // Folder groups (year buckets, languages) used as the catalog genre filter.
  groups(sectionId, type) {
    const set = new Set();
    for (const it of this.list(sectionId, type)) if (it.group) set.add(it.group);
    return [...set].sort((a, b) => b.localeCompare(a, undefined, { numeric: true }));
  }

  // Items matching a Cinemeta title. Years must agree within one year when both are known.
  match(type, name, year) {
    const seen = new Set();
    const out = [];
    for (const k of titleKeys(name)) {
      for (const it of this.byKey.get(k) || []) {
        if (seen.has(it.id) || it.type !== type) continue;
        if (year && it.year && Math.abs(it.year - year) > 1) continue;
        seen.add(it.id);
        out.push(it);
      }
    }
    if (out.length || !year) return out;
    // Fallback: DhakaFlix adds a short suffix to some titles ("House M.D.",
    // "The Office US"). Accept up to 4 extra characters, only with matching years.
    for (const k of titleKeys(name)) {
      if (k.length < 4) continue;
      for (const [key, items] of this.byKey) {
        if (key.length <= k.length || key.length > k.length + 4 || !key.startsWith(k)) continue;
        for (const it of items) {
          if (seen.has(it.id) || it.type !== type || !it.year || Math.abs(it.year - year) > 1) continue;
          seen.add(it.id);
          out.push(it);
        }
      }
    }
    return out;
  }

  load() {
    try {
      const data = JSON.parse(zlib.gunzipSync(fs.readFileSync(FILE)).toString('utf8'));
      this.sections = data.sections || {};
      this.builtAt = data.builtAt || 0;
      this.reindex();
      return true;
    } catch (err) {
      if (err.code !== 'ENOENT') console.warn(`Could not read ${FILE}: ${err.message}`);
      return false;
    }
  }

  save() {
    fs.mkdirSync(DATA_DIR, { recursive: true });
    const tmp = FILE + '.tmp';
    fs.writeFileSync(tmp, zlib.gzipSync(JSON.stringify({ builtAt: this.builtAt, sections: this.sections })));
    fs.renameSync(tmp, FILE);
  }

  // Crawl every section. A section that fails keeps its previous items.
  refresh(log = console.log) {
    if (this.refreshing) return this.refreshing;
    this.refreshing = (async () => {
      const started = Date.now();
      log(`Indexing ${SECTIONS.length} DhakaFlix sections...`);
      const queue = [...SECTIONS];
      let failed = 0;
      const worker = async () => {
        for (let s = queue.shift(); s; s = queue.shift()) {
          try {
            const items = await crawlSection(s, log);
            this.sections[s.id] = { items, builtAt: Date.now() };
          } catch (err) {
            failed++;
            const prev = this.sections[s.id];
            this.sections[s.id] = { items: prev ? prev.items : [], builtAt: prev ? prev.builtAt : 0, error: err.message };
            log(`  ${s.id}: FAILED (${err.message})${prev ? ', keeping previous index' : ''}`);
          }
        }
      };
      await Promise.all(Array.from({ length: CRAWL_CONCURRENCY }, worker));
      this.builtAt = Date.now();
      this.reindex();
      this.save();
      log(`Index ready: ${this.size} items in ${((Date.now() - started) / 1000).toFixed(0)}s${failed ? `, ${failed} section(s) failed` : ''}`);
    })().finally(() => {
      this.refreshing = null;
    });
    return this.refreshing;
  }
}

module.exports = { Store, sectionById };
