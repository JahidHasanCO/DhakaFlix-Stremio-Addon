'use strict';

// Vercel serverless entry. Every path is rewritten here (see vercel.json).
// The index ships with the deployment (data/index.json.gz) and is loaded once
// per instance; Vercel can't reach DhakaFlix, so there is no crawling here.

const { Store } = require('../src/store');
const { createHandler } = require('../src/http');

const store = new Store();
if (!store.load() || store.size === 0) {
  throw new Error('data/index.json.gz is missing from the deployment. Run "npm run publish-index" and redeploy.');
}

module.exports = createHandler(store);
