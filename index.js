#!/usr/bin/env node
'use strict';

const os = require('os');
const { spawn } = require('child_process');
const http = require('http');
const { PORT, REFRESH_HOURS } = require('./src/config');
const { Store } = require('./src/store');
const { createHandler } = require('./src/http');

function listen(store) {
  return new Promise((resolve, reject) => {
    const server = http.createServer(createHandler(store));
    server.once('error', reject);
    server.listen(PORT, () => resolve(server));
  });
}

const wantTunnel = process.argv.includes('--tunnel') || process.env.TUNNEL === '1';
// A copy without DhakaFlix access (e.g. on a server) can serve a saved index without crawling.
const noCrawl = process.argv.includes('--no-crawl') || process.env.CRAWL === '0';

function lanAddresses() {
  return Object.values(os.networkInterfaces())
    .flat()
    .filter((i) => i && i.family === 'IPv4' && !i.internal)
    .map((i) => i.address);
}

// Phones and TVs only install addons over HTTPS. A Cloudflare quick tunnel
// gives this machine a temporary https://*.trycloudflare.com address.
function startTunnel() {
  const proc = spawn('cloudflared', ['tunnel', '--no-autoupdate', '--url', `http://localhost:${PORT}`], {
    stdio: ['ignore', 'pipe', 'pipe'],
  });
  let shown = false;
  const onData = (buf) => {
    const m = buf.toString().match(/https:\/\/[a-z0-9-]+\.trycloudflare\.com/);
    if (m && !shown) {
      shown = true;
      console.log(`\n  Phones / TV (HTTPS):  ${m[0]}/manifest.json`);
      console.log('  (this address changes every time the tunnel restarts)\n');
    }
  };
  proc.stdout.on('data', onData);
  proc.stderr.on('data', onData);
  proc.on('error', (err) => {
    if (err.code === 'ENOENT') {
      console.log('\n  --tunnel needs cloudflared. Install it with:  brew install cloudflared\n');
    } else {
      console.log(`\n  Tunnel failed: ${err.message}\n`);
    }
  });
  proc.on('exit', (code) => code && console.log(`  Tunnel stopped (exit ${code}).`));
  process.on('exit', () => proc.kill());
}

async function main() {
  const store = new Store();
  const loaded = store.load() && store.size > 0;
  const ageH = () => ((Date.now() - store.builtAt) / 3600e3).toFixed(1);

  if (noCrawl) {
    if (!loaded) throw new Error('No index found in data/. Build one with "npm run index" on a DhakaFlix connection.');
    console.log(`Serving saved index: ${store.size} items, built ${ageH()}h ago (crawling disabled).`);
    await listen(store);
    console.log(`Addon: http://127.0.0.1:${PORT}/manifest.json`);
    return;
  }

  if (!loaded) {
    console.log('First run: building the DhakaFlix index (about a minute)...');
    await store.refresh();
  } else {
    console.log(`Loaded index: ${store.size} items, built ${ageH()}h ago.`);
    if (Number(ageH()) > REFRESH_HOURS) store.refresh().catch((e) => console.error('Refresh failed:', e.message));
  }
  setInterval(() => store.refresh().catch((e) => console.error('Refresh failed:', e.message)), REFRESH_HOURS * 3600e3).unref();

  await listen(store);

  console.log('\nInstall in Stremio:');
  console.log(`  This computer:  http://127.0.0.1:${PORT}/manifest.json`);
  for (const ip of lanAddresses()) console.log(`  Same network:   http://${ip}:${PORT}/manifest.json  (only where Stremio allows plain http)`);
  if (wantTunnel) startTunnel();
  else console.log('  Phones / TV:    run "npm run tunnel" for an HTTPS address');
  console.log('');
}

process.on('SIGINT', () => process.exit(0));
process.on('SIGTERM', () => process.exit(0));

main().catch((err) => {
  if (err.code === 'EADDRINUSE') {
    console.error(`Port ${PORT} is already in use. Stop the other program or run with PORT=7020 npm start`);
    process.exit(1);
  }
  console.error(err);
  process.exit(1);
});
