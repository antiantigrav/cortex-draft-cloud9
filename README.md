# Cortex Draft — LoL Macro Scouting & Draft Management

**Digital Ink — Terrell Sessions**

Cloud9 x JetBrains: Sky's The Limit Hackathon 2026 — **Category 2 (LoL):
Macro Scouting & Draft Management System**. Deadline January 12, 2027,
11:00 am Pacific Time. Official page: https://cloud9.devpost.com/

## What it does

Coaches lose draft prep in spreadsheet chaos, and the *why* behind a pick
dies in a chat thread. Cortex Draft stands the whole prep on one Cortex
Seed Memory that every coaching agent shares:

- **Tendency with evidence** — opponent pick/ban rates, every rate shown
  with its sample size (`count/games`), never a bare percentage.
- **Fearless Draft board** — games 1–5, click-to-ban/pick pool, earlier
  games' picks locked for later games, lock shown on the pool.
- **Recommendations with the why** — ban/pick recommendation computed
  from loaded data, legal under Fearless lock + current bans/picks,
  with evidence and alternatives. Every recommendation is remembered
  as a **decision trace** (decision, why, alternatives, provenance)
  that Scout Agent, Draft Agent, and Coach all recall.
- **Draft the agents** — Scout, Draft, and Macro agents run in
  parallel, each remembering into the one Cortex Seed Memory; Coach
  recalls the whole, pin-verified, measured in the page.
- **Macro context** — Blue/Red side split and patch record under every tendency read.
- **Anti-strat plan** — ban target, early-macro answer, and the
  evidence under both, remembered as a decision trace.
- **One memory, every agent** — notes private by default or shared by
  choice, promote private → shared, relevance recall under a stated
  token budget, outcome learning, provenance chain on every record.
- **Seed form standing** — every record cut into 524,288 B pieces at
  computed `g/<x>/<y>/<z>` addresses, sha256 pin per piece and per
  whole, location checked by location before any text comes back.
  The seed is Terrell Sessions' Infinite Hard Drive format.
- **Infinite Hard Drive under scouting/draft** — match records and
  tendency snapshots stand as seeds in one fixed container of
  4,194,304 B, allocated once and sized for scouting data: the first
  524,288 B piece is the directory (10,922 records at 48 B each), the
  remaining 3,670,016 B hold the records. The container never grows —
  its byte size is identical before and after every insert. On load
  the app seats 48 match records + 4 tendency snapshots (52 inserts,
  19,483 B) and the memory panel measures it live: container size
  before → now, inserts by kind, opens verified byte-exact. Every
  recommendation, locked game, and anti-strat plan seats its decision
  there too. Overflow is refused plainly with no partial write, and a
  flipped byte is detected on open by the sha256 pin. Built fresh for
  this entry in the competition timeline (Dec 22, 2026).

## Data — stated plainly

The bundled sample is **synthetic**: invented teams, invented champion
names, 48 invented matches generated deterministically in
`app/sample-data.js`, labeled in the page banner. No real player or
team statistics are claimed. Official GRID data is optional in every
category per the rules; import a GRID/coach export with the file
control (JSON array / `{matches:[...]}` or CSV with header
`id,team,opponent,game,side,patch,picks,bans,result`, picks/bans
separated by `;`). The file is read in the page; nothing is uploaded.

## Run

```bash
# any static server, from this folder:
python3 -m http.server 8000
# open http://localhost:8000/app/
node tests/test_cortex.mjs   # 15 tests
node tests/test_drive.mjs    # 13 Infinite Hard Drive tests
node bench.mjs               # measured bench, corpus stated in output
```

No packages to install. License: MIT (`LICENSE`).

## Measured (Dec 22, 2026 re-run, build machine, one run; times move with load)

Method: `performance.now()` around each phase in `bench.mjs`; corpus
48 synthetic matches + 2,000 remembered records (110,890 logical bytes),
then 10,000 scouting records (the 48 synthetic matches cycled with fresh
ids, stored as the app stores them, 2,631,103 B total) into the fixed
Infinite Hard Drive container. Node v24.22.1.

| Measure | Measured |
|---|---|
| tendency ×1000 | 45.291 ms |
| recommendBan ×1000 | 27.836 ms |
| remember ×2000 | 179.698 ms |
| recall (2,000 records) | 38.016 ms, 5 hits |
| verifyAll | 60.656 ms, ok=true, 2,000 pieces checked |
| container before 10,000 inserts | 4,194,304 B |
| container after 10,000 inserts | 4,194,304 B — identical |
| inserts accepted | 10,000/10,000, 2,631,103 B of records, 1,038,913 B free |
| insert ×10,000 | 406.620 ms |
| opens byte-exact | 10,000/10,000, pin-checked on every open |
| open ×10,000 | 283.137 ms |
| overflow (free + 1 B) | refused plainly, count unchanged at 10,000, no partial write |
| flipped byte in record 5,000 | detected on open (sha256 pin), refused; byte restored, opens again |
| tests | 28/28 PASS (15 cortex/draft + 13 drive) |

## Files

| File | What it is |
|---|---|
| `app/index.html` | The working demo page |
| `app/cortex.js` | Cortex Seed Memory JS engine: remember/recall/promote/approve/traceDecision/contextFor/verifyAll, seed pieces + pins |
| `app/drive.js` | Infinite Hard Drive: fixed 4,194,304 B container, directory in the first 524,288 B piece, match/tendency/decision records as seeds, overflow refused, flipped byte detected |
| `app/draft.js` | Tendency, Fearless lock, ban/pick recommendation, JSON/CSV import — pure, tested |
| `app/sample-data.js` | Synthetic sample, labeled, deterministic |
| `app/app.js` | Page wiring: scout, draft board, memory panel |
| `tests/test_cortex.mjs` | 15 tests, Node built-in assert |
| `tests/test_drive.mjs` | 13 drive tests: fixed size, 10,000 inserts, byte-exact opens, overflow, exact fill, piece cutting, flipped byte, directory full, app face |
| `bench.mjs` | Measured bench |
| `SUBMISSION.md` | Devpost form text + checklist |
| `AI_SHOWCASE.md` | Bonus prize: Best AI-Powered Workflow Story |
| `VIDEO-SCRIPT.md` | Under-3-minute demo video script |
| `seeds/` | Whole package in seed form + manifest + run-back result |

## JetBrains tooling — stated plainly

The rules require building with at least one JetBrains tool (IDE, Air,
or Junie) and encourage committing `.idea`/`.junie`/`.air`. The `.idea/`
folder stands in the repo. The final evidence step — opening this
project in WebStorm (or JetBrains Air / Junie), running the tests
there, and committing the IDE's own `.idea` state — is Terrell's hand
with his JetBrains account and participant codes. See `SUBMISSION.md`.
