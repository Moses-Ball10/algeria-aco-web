# Ant Colony Tour of Algeria — static website

The **static** (no server) version of the simulator from [`../algeria-aco`](../algeria-aco):

1. **Guided story** — the whole project explained step by step on the map (same as the local version).
2. **Race replay** — 3 races recorded with the real Python engine (1, 3 and 6 broken roads),
   played like a live view: play / pause / speed, click a truck to follow it, thinking clouds.
3. **Results** — the proof: step 5 (~1,000 re-planning runs + statistics).

No Python runs on the website: all the data is pre-computed into `public/data/` by `tools/export_data.py`.
(The live version, where you break roads yourself, is the one in `../algeria-aco`.)

## Run it locally
```bash
npm install
npm run dev          # http://localhost:5174
```

## Re-export the data (only if the engine in ../algeria-aco changed)
```bash
../algeria-aco/.venv/bin/python tools/export_data.py
```
It writes `public/data/network.json`, `story.json`, `races.json` and `race-{small,medium,big}.json` (~5 MB in total).
The 3 races use fixed random seeds. The medium and big ones were chosen to show the typical result of step 5;
each one is **one example** — the proof is the Results tab.

## Deploy on Vercel
**Option A — from GitHub (recommended):**
1. Push this folder to its own GitHub repository.
2. On [vercel.com](https://vercel.com) → **Add New… → Project** → import the repository.
3. Vercel detects **Vite** (also set in `vercel.json`): build `npm run build`, output `dist`. Click **Deploy**.

**Option B — from your terminal:**
```bash
npx vercel           # first time: log in and answer the questions (defaults are fine)
npx vercel --prod    # publish
```
