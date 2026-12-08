'use strict';

// One request handler for both the local server (index.js) and Vercel (api/index.js).

const { getRouter } = require('stremio-addon-sdk');
const { createAddon } = require('./addon');
const { renderLanding } = require('./landing');

function origin(req) {
  const proto = String(req.headers['x-forwarded-proto'] || 'http').split(',')[0].trim();
  const host = String(req.headers['x-forwarded-host'] || req.headers.host || 'localhost').split(',')[0].trim();
  return `${proto}://${host}`;
}

function createHandler(store) {
  const addon = createAddon(store);
  const router = getRouter(addon);

  return (req, res) => {
    const path = req.url.split('?')[0];
    if (path === '/' || path === '/configure') {
      res.setHeader('Content-Type', 'text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'public, max-age=600');
      res.setHeader('CDN-Cache-Control', 'max-age=600');
      res.end(renderLanding({ manifest: addon.manifest, store, origin: origin(req) }));
      return;
    }

    // Let a CDN (Vercel) cache whatever the addon marks cacheable.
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
}

module.exports = { createHandler };
