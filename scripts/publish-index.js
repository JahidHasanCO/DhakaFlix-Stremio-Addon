#!/usr/bin/env node
'use strict';

// Build the index on this machine (it must be on a DhakaFlix connection),
// upload it to the GitHub release "index", and start the deploy workflow.
// Needs the GitHub CLI, logged in: brew install gh && gh auth login

const { execFileSync } = require('child_process');
const path = require('path');
const { Store } = require('../src/store');

const ROOT = path.join(__dirname, '..');
const INDEX = path.join(ROOT, 'data', 'index.json.gz');
const gh = (args, opts = {}) => execFileSync('gh', args, { cwd: ROOT, encoding: 'utf8', ...opts });

async function main() {
  try {
    gh(['auth', 'status'], { stdio: 'ignore' });
  } catch (err) {
    throw new Error(err.code === 'ENOENT' ? 'GitHub CLI not found. Install it: brew install gh' : 'Not logged in. Run: gh auth login');
  }

  const store = new Store();
  store.load();
  await store.refresh();
  if (store.size === 0) throw new Error('Index is empty. Are you on a DhakaFlix connection?');
  const failed = Object.entries(store.sections).filter(([, s]) => s.error).map(([id]) => id);
  if (failed.length) console.warn(`Warning: ${failed.join(', ')} failed; publishing their previous data.`);

  let exists = true;
  try {
    gh(['release', 'view', 'index'], { stdio: 'ignore' });
  } catch {
    exists = false;
  }
  if (!exists) {
    console.log('Creating the "index" release...');
    gh(['release', 'create', 'index', '--title', 'DhakaFlix index', '--latest=false',
      '--notes', 'Built on a DhakaFlix connection by npm run publish-index. The deploy workflow downloads index.json.gz from here.']);
  }

  console.log('Uploading index.json.gz...');
  gh(['release', 'upload', 'index', INDEX, '--clobber'], { stdio: 'inherit' });

  console.log('Starting the deploy workflow...');
  gh(['workflow', 'run', 'deploy.yml'], { stdio: 'inherit' });
  console.log('Done. Watch it with: gh run watch');
}

main().catch((err) => {
  console.error(`Publish failed: ${err.message}`);
  process.exit(1);
});
