#!/usr/bin/env node
'use strict';

// Deploy to Beamup with a fresh index.
//
// Beamup can't reach DhakaFlix, so the index is built here (on a DhakaFlix
// connection) and shipped with the code. The pushed commit is a standalone
// snapshot of HEAD plus data/index.json.gz, so the 7 MB index never enters
// this repository's history.
//
//   npm run deploy                 rebuild the index, then deploy
//   npm run deploy -- --skip-index deploy the index already in data/

const { execFileSync } = require('child_process');
const fs = require('fs');
const os = require('os');
const path = require('path');

const ROOT = path.join(__dirname, '..');
const INDEX = 'data/index.json.gz';

const git = (args, env) =>
  execFileSync('git', args, { cwd: ROOT, encoding: 'utf8', env: { ...process.env, ...env } }).trim();

function beamupRemote() {
  try {
    return git(['remote', 'get-url', 'beamup']);
  } catch {
    return null;
  }
}

// dokku@a.baby-beamup.club:2ecbbd610840/dhakaflix -> https://2ecbbd610840-dhakaflix.baby-beamup.club
function addonUrl(remote) {
  const m = remote.match(/^dokku@([^:]+):([^/]+)\/(.+)$/);
  if (!m) return null;
  const domain = m[1].split('.').slice(1).join('.');
  return `https://${m[2]}-${m[3].toLowerCase()}.${domain}`;
}

async function main() {
  const remote = beamupRemote();
  if (!remote) {
    console.error('No "beamup" git remote. Set it up once with:');
    console.error('  npx beamup-cli config a.baby-beamup.club <your-github-username>');
    console.error('  npx beamup-cli init dhakaflix');
    process.exit(1);
  }

  if (git(['status', '--porcelain', '--untracked-files=no'])) {
    console.warn('Note: uncommitted changes are NOT deployed; the deploy uses the last commit.\n');
  }

  if (!process.argv.includes('--skip-index')) {
    const { Store } = require('../src/store');
    const store = new Store();
    store.load();
    await store.refresh();
    const failed = Object.entries(store.sections).filter(([, s]) => s.error);
    if (store.size === 0) throw new Error('Index is empty. Are you on a DhakaFlix connection?');
    if (failed.length) console.warn(`Warning: ${failed.map(([id]) => id).join(', ')} failed; deploying their previous data.`);
  }
  if (!fs.existsSync(path.join(ROOT, INDEX))) throw new Error(`${INDEX} is missing. Run without --skip-index.`);

  // Snapshot of HEAD + the index, built in a throwaway git index file.
  const tmpIndex = path.join(fs.mkdtempSync(path.join(os.tmpdir(), 'dhakaflix-deploy-')), 'index');
  const env = { GIT_INDEX_FILE: tmpIndex };
  git(['read-tree', 'HEAD'], env);
  git(['add', '--force', INDEX], env);
  const tree = git(['write-tree'], env);
  const head = git(['rev-parse', '--short', 'HEAD']);
  const commit = git(['commit-tree', tree, '-m', `Deploy ${head} with index of ${new Date().toISOString()}`]);
  fs.rmSync(path.dirname(tmpIndex), { recursive: true, force: true });

  console.log(`\nPushing to Beamup (${remote})...`);
  execFileSync('git', ['push', '--force', 'beamup', `${commit}:refs/heads/master`], { cwd: ROOT, stdio: 'inherit' });

  const url = addonUrl(remote);
  if (url) console.log(`\nDeployed. Install in Stremio:  ${url}/manifest.json`);
}

main().catch((err) => {
  console.error(`Deploy failed: ${err.message}`);
  process.exit(1);
});
