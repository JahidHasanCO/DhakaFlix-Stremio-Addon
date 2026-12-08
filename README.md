# DhakaFlix for Stremio

A Stremio addon for every DhakaFlix (BDIX) video section:

- **Streams on normal Stremio titles.** Open any movie or episode in Stremio and DhakaFlix copies appear in the stream list, labelled with quality, size, audio and which DhakaFlix section they come from.
- **DhakaFlix catalogs.** 20 rows on the Board and in Discover (English, 1080p, IMDb Top-250, Hindi, South, Bangla, Foreign, Animation, 3D, TV, Korean, Anime, Documentary, WWE/AEW, Awards). Each can be filtered by year or language folder and searched.

Works only on an internet connection that can reach DhakaFlix (172.16.50.x). Video plays straight from the DhakaFlix servers; this addon only tells Stremio where the files are.

## Run it

Needs Node.js 18 or newer.

```bash
npm install
npm start
```

The first start builds the index of all DhakaFlix files (about 20 seconds). After that it starts instantly from `data/index.json.gz` and re-indexes every 6 hours while running.

## Install in Stremio

| Device | Address |
|---|---|
| This computer (Stremio desktop) | `http://127.0.0.1:7010/manifest.json` |
| Phone, tablet, TV | an HTTPS address from `npm run tunnel` (below) |

In Stremio: **Addons → paste the address in the search box → Install**. Opening `http://127.0.0.1:7010/` in a browser also shows an Install button.

### Phones and TVs

Stremio only installs addons over HTTPS, except from `127.0.0.1` on the same machine. To use the addon on other devices, give it an HTTPS address with a free Cloudflare quick tunnel:

```bash
brew install cloudflared   # once
npm run tunnel
```

It prints an address like `https://something.trycloudflare.com/manifest.json`; install that on each device. The device must also be on a DhakaFlix-capable connection, because video comes directly from 172.16.50.x. The quick-tunnel address changes every time the tunnel restarts, so keep it running or reinstall the new address. Your computer has to stay on while you watch.

Stremio Web (web.stremio.com in a browser) can't play these streams, because browsers block plain-http video on an HTTPS page. Use the Stremio apps.

## Deploy free to Beamup (fixed HTTPS address, no computer needed while watching)

[Beamup](https://github.com/Stremio/stremio-beamup) is Stremio's free addon host. Neither Beamup nor GitHub can reach DhakaFlix, so the index is built on your computer (on a DhakaFlix connection) and uploaded to a GitHub release; GitHub Actions then deploys the code plus that index. Devices still need a DhakaFlix connection to play.

```
your Mac (DhakaFlix) --npm run publish-index--> GitHub release "index"
git push / new index --> GitHub Actions: test, then deploy code + index --> Beamup (HTTPS)
```

### One-time setup

1. **Push this repo to GitHub** (private is fine).
2. **Deploy key.** Make a key just for deploying, with no passphrase:
   ```bash
   ssh-keygen -t ed25519 -N "" -C beamup-dhakaflix -f ~/.ssh/beamup_dhakaflix
   ```
   - Public half (`~/.ssh/beamup_dhakaflix.pub`): GitHub → Settings → SSH and GPG keys → New SSH key. Beamup trusts the keys on your GitHub account.
   - Private half (`~/.ssh/beamup_dhakaflix`): the repo → Settings → Secrets and variables → Actions → New repository secret, named `BEAMUP_SSH_KEY`.
3. **GitHub CLI** for uploading the index: `brew install gh && gh auth login`.

### Updating

| You do | What happens |
|---|---|
| `npm run publish-index` (on DhakaFlix) | builds the index, uploads it to the `index` release, starts a deploy |
| `git push` | tests run; if they pass, the code is deployed with the latest uploaded index |

The workflow prints the install address in its summary: `https://<id>-dhakaflix.baby-beamup.club/manifest.json`. The hosted copy runs with `--no-crawl` (see `Procfile`) and serves the index it was deployed with until the next deploy.

Without GitHub, `npm run deploy` does the same from your computer (after `npx beamup-cli config a.baby-beamup.club <github-username>` and `npx beamup-cli init dhakaflix`); it pushes your last commit plus a fresh index.

## Settings

Environment variables:

| Variable | Default | Meaning |
|---|---|---|
| `PORT` | `7010` | Port to listen on (7000 is taken by AirPlay on macOS) |
| `REFRESH_HOURS` | `6` | How often to re-index while running |
| `CRAWL_CONCURRENCY` | `3` | Sections indexed at the same time |
| `DHAKAFLIX_DATA` | `./data` | Where the index is stored |
| `CRAWL` | `1` | `0` serves the saved index only, never crawls (same as `--no-crawl`) |

`npm run index` rebuilds the index without starting the addon and prints counts per section.

## How it works

- Every DhakaFlix server runs h5ai, a file index with a JSON search API. One search per section returns every video file with its size (TV and Anime are too big for one search, so they are split by letter folder automatically).
- `src/indexer.js` turns file paths into items: a folder named `Title (Year) …` is one item; files with `S01E02`, or inside `Season N` folders, make it a series. WWE weekly shows (`(2024) RAW/…`) become one series per show with a season per year.
- For Stremio's own titles (`tt…` ids), the addon looks up the title and year on Cinemeta and matches them against the index: titles must be equal after removing punctuation, years within one.
- Streams carry `filename` and `videoSize` so subtitle addons can find matching subtitles, and a `bingeGroup` so the next episode plays from the same release.

Sections live in `src/config.js`. If DhakaFlix adds or moves a section, edit that list.

## Tests

```bash
npm test
```
