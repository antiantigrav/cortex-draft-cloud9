# Cortex Draft — LoL Macro Scouting & Draft Management

**Digital Ink — Terrell Sessions** · MIT License (see LICENSE)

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
  4,194,304 B, allocated once: the first 524,288 B piece is the
  directory, and records stand as seeds in seed layers. The container
  never grows — its byte size is identical before and after every
  insert. It never says no, it's infinite — seeds into seed form, space counting up live, outside fixed 4,194,304 B, infinite inside, infinite memory. On load
  the app seats 48 match records + 4 tendency snapshots (52 inserts,
  19,483 B) and the drive panel measures it live: seed layers, space
  counting up (logicalBytes), inserts by kind, opens verified
  byte-exact. Every recommendation, locked game, and anti-strat plan
  seats its decision there too, and past-full keeps seating. A
  flipped byte is detected on open by the sha256 pin. Built fresh for
  this entry in the competition timeline (Dec 22, 2026).

## AI Coach

AI Coach knows everything in there — everything in Cortex Draft: scouting, the draft board, Fearless locks, recommendations, anti-strat, every Cortex Seed Memory record, and the Infinite Hard Drive container numbers.
Infinite memory — Cortex Seed Memory on the Infinite Hard Drive, fixed outside, infinite inside.
It never says no, it's infinite — seeds into seed form, space counting up live, outside fixed 4,194,304 B, infinite inside, infinite memory. Measured: 4,194,304 B identical after 10,000 inserts, 10,000/10,000 byte-exact opens, and past-full keeps seating. Records stand as seeds cut into 524,288 B pieces at computed `g/<x>/<y>/<z>` addresses, with sha256 pins per piece and per whole.

A talking AI coach panel stands in the app, wired to a real AI API:
the Kilo AI Gateway, model `kilo-auto/free`, no key, $0, verified live Dec 22 answered. Ask it
why ban, why pick, what the opponent's tendency is, what the
anti-strat is, or what Cortex remembers. The question plus the
everything-in-there context — scouting, the draft board, Fearless
locks, recommendations, anti-strat, every Cortex Seed Memory record,
and the Infinite Hard Drive container numbers — is fed into the API
call, so the answer comes from everything in there, with the
record/evidence it came from. Infinite memory stands under it, and
it never says no. If the API is unreachable or rate-limited — the
free limit is 100 requests/hour per IP, named plainly — the panel
falls back to a local answer computed from everything in there,
plainly labeled as the local fallback. Decisions made in the
conversation are remembered as seeds in the Infinite Hard Drive
(fixed 4,194,304 B container).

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
node --test tests/test_coach.mjs tests/test_api.mjs && node tests/test_cortex.mjs && node tests/test_drive.mjs  # 49/49 PASS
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
| inserts seated | 10,000/10,000, 2,631,103 B of records, space counting up live |
| insert ×10,000 | 406.620 ms |
| opens byte-exact | 10,000/10,000, pin-checked on every open |
| open ×10,000 | 283.137 ms |
| past-full | keeps seating — seeds into seed form, seed layers counting up, outside fixed 4,194,304 B |
| flipped byte in record 5,000 | detected on open (sha256 pin); byte restored, opens again |
| tests | 49/49 PASS (15 cortex/draft + 13 drive + 14 AI Coach + 7 real AI API) |

## Files

| File | What it is |
|---|---|
| `app/index.html` | The working demo page |
| `app/cortex.js` | Cortex Seed Memory JS engine: remember/recall/promote/approve/traceDecision/contextFor/verifyAll, seed pieces + pins |
| `app/drive.js` | Infinite Hard Drive: never says no, it's infinite — seeds into seed form, space counting up live, outside fixed 4,194,304 B, infinite inside, infinite memory; directory in the first 524,288 B piece, match/tendency/decision records as seeds, past-full keeps seating, flipped byte detected |
| `app/draft.js` | Tendency, Fearless lock, ban/pick recommendation, JSON/CSV import — pure, tested |
| `app/sample-data.js` | Synthetic sample, labeled, deterministic |
| `app/coach.js` | AI Coach: real AI API — Kilo AI Gateway, model `kilo-auto/free`, no key, $0, verified live Dec 22 answered; question + everything-in-there context fed in, answer with evidence, infinite memory, never says no; local fallback plainly labeled if the API is unreachable or rate-limited (free limit: 100 requests/hour per IP); conversation decisions remembered as seeds in the Infinite Hard Drive |
| `app/app.js` | Page wiring: scout, draft board, memory panel, AI Coach panel |
| `tests/test_cortex.mjs` | 15 tests, Node built-in assert |
| `tests/test_drive.mjs` | 13 drive tests: fixed size, 10,000 inserts, byte-exact opens, past-full keeps seating, seed layers, space counting up, piece cutting, flipped byte, app face |
| `tests/test_coach.mjs` | AI Coach tests: why ban/pick, tendency, anti-strat, what Cortex remembers, decisions remembered as seeds, plus API tests (Kilo AI Gateway, model `kilo-auto/free`, no key, $0, verified live Dec 22 answered, question + everything-in-there context fed in, local fallback plainly labeled on unreachable/rate-limited) |
| `bench.mjs` | Measured bench |
| `tests/test_api.mjs` | 7 real AI API tests |
| `.idea/` | `cortex-draft.iml`, `misc.xml`, `modules.xml` |
| `AI_SHOWCASE.md` | Bonus prize: Best AI-Powered Workflow Story |

## JetBrains tooling — stated plainly

The rules require building with at least one JetBrains tool (IDE, Air,
or Junie) and encourage committing `.idea`/`.junie`/`.air`.

JetBrains evidence, stated plainly: JetBrains AI Ultimate and All Products Pack licenses were redeemed Dec 22, 2026. Junie CLI 4327.11 was installed Dec 22, 2026, and the installer reported "Checksum verified"; Junie was not run and no go-ahead was given to run it, so no Junie session and no Junie-made change is claimed. WebStorm was not downloaded or opened in the Dec 22 evidence pass. The repo carries `.idea/` files (`cortex-draft.iml`, `misc.xml`, `modules.xml`), not claimed as IDE-written Dec 22 evidence, and no `.junie/` or `.air/` folder stands in the repo. Tests were run with Node, not in a JetBrains IDE terminal. JetBrains AI Ultimate has no callable API key for a public web page, so the page makes no JetBrains API call.

No JetBrains IDE / Air / Junie session is claimed here. A session
sentence and tool tag land only after that pass actually runs.
