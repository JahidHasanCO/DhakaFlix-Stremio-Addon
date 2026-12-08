'use strict';

// Vercel serverless entry. Every path is rewritten here (see vercel.json).
// The index ships with the deployment (data/index.json.gz) and is loaded once
// per instance; Vercel can't reach DhakaFlix, so there is no crawling here.

const { getRouter } = require('stremio-addon-sdk');
const landingTemplate = require('stremio-addon-sdk/src/landingTemplate');
const { Store } = require('../src/store');
const { createAddon } = require('../src/addon');

const store = new Store();
if (!store.load() || store.size === 0) {
  throw new Error('data/index.json.gz is missing from the deployment. Run "npm run publish-index" and redeploy.');
}
const addon = createAddon(store);
const router = getRouter(addon);
const landingHTML = landingTemplate(addon.manifest);

module.exports = (req, res) => {
  const path = req.url.split('?')[0];
  if (path === '/' || path === '/configure') {
    res.setHeader('Content-Type', 'text/html; charset=utf-8');
    res.end(landingHTML);
    return;
  }

  // Let Vercel's CDN cache whatever the addon marks cacheable, so repeat
  // requests don't start the function at all.
  const setHeader = res.setHeader.bind(res);
  res.setHeader = (name, value) => {
    const m = /^cache-control$/i.test(name) && /max-age=(\d+)/.exec(String(value));
    if (m) setHeader('CDN-Cache-Control', `max-age=${m[1]}`);
    return setHeader(name, value);
  };

  router(req, res, () => {
    res.statusCode = 404;
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.end(JSON.stringify({ err: 'not found' }));
  });
};
