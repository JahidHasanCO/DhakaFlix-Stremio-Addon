# DhakaFlix for Stremio

A Stremio addon for every DhakaFlix (BDIX) video section:

- **Streams on normal Stremio titles.** Open any movie or episode in Stremio and DhakaFlix copies appear in the stream list, labelled with quality, size, audio and which DhakaFlix section they come from.
- **DhakaFlix catalogs.** 20 rows on the Board and in Discover (English, 1080p, IMDb Top-250, Hindi, South, Bangla, Foreign, Animation, 3D, TV, Korean, Anime, Documentary, WWE/AEW, Awards). Each can be filtered by year or language folder and searched.

Works only on an internet connection that can reach DhakaFlix (172.16.50.x). Video plays straight from the DhakaFlix servers; this addon only tells Stremio where the files are.

## Install

Paste this address in Stremio (**Addons → search box → Install**) on any device:

```
https://dhakaflix-five.vercel.app/manifest.json
```

Or open [dhakaflix-five.vercel.app](https://dhakaflix-five.vercel.app) and press **Install**.

- The device must be on an internet connection with DhakaFlix access, because video plays straight from 172.16.50.x.
- Use the Stremio apps (desktop, Android, TV). Stremio Web (web.stremio.com) can't play these streams: browsers block plain-http video on an HTTPS page.
- The catalog is as fresh as the last `npm run publish-index` (see [Deploy](#deploy-free-to-vercel-fixed-https-address-no-computer-needed-while-watching)).

## Run it on your own computer

Needs Node.js 20 or newer.

```bash
npm install
npm start
```

The first start builds the index of all DhakaFlix files (about 20 seconds). After that it starts instantly from `data/index.json.gz` and re-indexes every 6 hours while running. Install `http://127.0.0.1:7010/manifest.json` in Stremio on the same computer (or open `http://127.0.0.1:7010/` for an Install button).

Other devices need HTTPS. For a temporary address without deploying, use a Cloudflare quick tunnel; it changes every restart and your computer must stay on:

```bash
brew install cloudflared   # once
npm run tunnel
```

## Deploy free to Vercel (fixed HTTPS address, no computer needed while watching)

The addon runs as a serverless function on Vercel's free Hobby plan. Neither Vercel nor GitHub can reach DhakaFlix, so the index is built on your computer (on a DhakaFlix connection) and uploaded to a GitHub release; GitHub Actions then deploys the code plus that index. Devices still need a DhakaFlix connection to play.

```
your Mac (DhakaFlix) --npm run publish-index--> GitHub release "index"
git push / new index --> GitHub Actions: test, then deploy code + index --> Vercel (HTTPS)
```

### One-time setup

1. A free [Vercel](https://vercel.com) account (sign in with GitHub).
2. A Vercel token: Vercel → Account Settings → Tokens → Create. Save it as a repository secret: the repo → Settings → Secrets and variables → Actions → New repository secret, named `VERCEL_TOKEN` (or `gh secret set VERCEL_TOKEN`).
3. GitHub CLI for uploading the index: `brew install gh && gh auth login`.

The first deploy creates a Vercel project named `dhakaflix`.

### Updating

| You do | What happens |
|---|---|
| `npm run publish-index` (on DhakaFlix) | builds the index, uploads it to the `index` release, starts a deploy |
| `git push` | tests run; if they pass, the code is deployed with the latest uploaded index |

The workflow checks the live addon and prints the install address in its summary. The production address is `https://dhakaflix-five.vercel.app/manifest.json`; it stays the same across deploys. The hosted copy serves the index it was deployed with until the next deploy. `api/index.js` is the Vercel entry point; `vercel.json` routes every path to it and ships `data/index.json.gz` with the function.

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
