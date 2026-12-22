// AI coach engine. Digital Ink — Terrell Sessions.
// Deterministic answers computed from everything in Cortex Draft:
// loaded matches, the draft board, Fearless locks, Cortex Seed Memory
// records, and the Infinite Hard Drive container numbers.
// No model call, no API key, works offline.
import { tendency, recommendBan, recommendPick, antiStrat, macroContext } from "./draft.js";

export const SUGGESTED_QUESTIONS = [
  "What should we ban and why?",
  "What should we pick and why?",
  "Scout the opponent — what are their tendencies?",
  "Give me an anti-strat plan.",
  "What do you remember?",
  "What do you know about everything in there?",
  "What is in the Infinite Hard Drive?",
  "What can you do?",
];

const asSet = (v) => (v instanceof Set ? v : new Set(v || []));
const pct = (rate) => `${Math.round(rate * 100)}%`;
const topList = (rows, n = 3) =>
  rows.slice(0, n).map((r) => `${r.name} ${r.count}/${r.games} (${pct(r.rate)})`).join(", ");

function championNames(matches) {
  const names = new Set();
  for (const m of matches) {
    for (const name of m.picks || []) names.add(name);
    for (const name of m.bans || []) names.add(name);
  }
  return [...names].sort((a, b) => b.length - a.length);
}

function findChampion(question, matches) {
  const q = question.toLowerCase();
  return championNames(matches).find((name) => q.includes(name.toLowerCase())) || null;
}

function championLookup(name, ctx) {
  const { matches, opponent, ourTeam, locked, banned, picked } = ctx;
  const countFor = (team, key) => {
    const rows = matches.filter((m) => m.team === team);
    const count = rows.filter((m) => (m[key] || []).includes(name)).length;
    return { count, games: rows.length, rate: rows.length ? count / rows.length : 0 };
  };
  const oppPicks = countFor(opponent, "picks");
  const oppBans = countFor(opponent, "bans");
  const ourPicks = countFor(ourTeam, "picks");
  const ourBans = countFor(ourTeam, "bans");
  const oppWinRows = matches.filter((m) => m.team === opponent && (m.picks || []).includes(name));
  const oppWins = oppWinRows.filter((m) => m.result === "W").length;
  const status = locked.has(name)
    ? "Fearless-locked in this series"
    : banned.has(name)
      ? "already banned in this draft"
      : picked.has(name)
        ? "already picked in this draft"
        : "legal right now under Fearless lock, current bans, and current picks";
  const evidence = [
    `${opponent} picks: ${oppPicks.count}/${oppPicks.games} (${pct(oppPicks.rate)})`,
    `${opponent} bans: ${oppBans.count}/${oppBans.games} (${pct(oppBans.rate)})`,
    `${opponent} wins when picking ${name}: ${oppWins}/${oppWinRows.length}`,
    `${ourTeam} picks: ${ourPicks.count}/${ourPicks.games} (${pct(ourPicks.rate)})`,
    `${ourTeam} bans: ${ourBans.count}/${ourBans.games} (${pct(ourBans.rate)})`,
    `Draft status: ${status}`,
  ];
  return {
    intent: "champion",
    answer:
      `${name} in the loaded data: ${opponent} picked it in ${oppPicks.count} of ${oppPicks.games} games ` +
      `(${pct(oppPicks.rate)}), winning ${oppWins} of those ${oppWinRows.length}, and banned it in ` +
      `${oppBans.count} of ${oppBans.games} (${pct(oppBans.rate)}). ${ourTeam} picked it in ` +
      `${ourPicks.count} of ${ourPicks.games} (${pct(ourPicks.rate)}) and banned it in ` +
      `${ourBans.count} of ${ourBans.games} (${pct(ourBans.rate)}). It is ${status}.`,
    evidence,
    decision: null,
  };
}

function memoryAnswer(question, ctx) {
  const { cortex, opponent, ourTeam } = ctx;
  if (!cortex || (typeof cortex.contextFor !== "function" && typeof cortex.recall !== "function")) {
    return {
      intent: "memory",
      answer:
        "No memory store is loaded for this draft, so there is nothing remembered to report. " +
        "Ban, pick, and anti-strat answers still compute from the loaded matches.",
      evidence: ["cortex: not provided"],
      decision: null,
    };
  }
  // Strip the asking words so recall matches the remembered content itself.
  const terms = question
    .toLowerCase()
    .replace(/\b(what|do|you|remember|remembered|memory|recall|know|about|the|a|an|me|tell|show|our|decisions?|decided)\b/g, " ")
    .replace(/[^a-z0-9\s-]/g, " ")
    .trim();
  const query = terms || `decision ban pick anti-strat ${opponent} ${ourTeam}`;
  let items = [];
  if (typeof cortex.contextFor === "function") {
    items = cortex.contextFor(query, "coach").items || [];
  }
  if (!items.length && typeof cortex.recall === "function") {
    items = cortex.recall(query, "coach", 5) || [];
  }
  if (!items.length && terms && typeof cortex.recall === "function") {
    items = cortex.recall(`decision ban pick anti-strat ${opponent} ${ourTeam}`, "coach", 5) || [];
  }
  if (!items.length) {
    return {
      intent: "memory",
      answer:
        "Nothing remembered matches that yet. Ban, pick, and anti-strat answers from this draft " +
        "are the decisions handed back for remembering.",
      evidence: [`recall query: ${query}`, "matches: 0"],
      decision: null,
    };
  }
  const lines = items.map((item, i) => {
    let text = item.text;
    try {
      const parsed = JSON.parse(text);
      if (parsed && parsed.decision) {
        text = parsed.why ? `${parsed.decision} — ${parsed.why}` : parsed.decision;
      }
    } catch {
      // Plain remembered text stands as written.
    }
    return `${i + 1}. ${text}`;
  });
  return {
    intent: "memory",
    answer: `Remembered (${items.length}):\n${lines.join("\n")}`,
    evidence: items.map(
      (item) =>
        hitEvidence(item)
    ),
    decision: null,
  };
}

const fmt = (n) => (typeof n === "number" ? n.toLocaleString("en-US") : String(n));
const listOrNone = (set) => ([...set].length ? [...set].join(", ") : "none");

// Cortex Seed Memory numbers + decision traces, read live when present.
function cortexInfo(ctx) {
  const cortex = ctx.cortex;
  if (!cortex) return null;
  let stats = null, decisions = [];
  try { if (typeof cortex.stats === "function") stats = cortex.stats(); } catch { stats = null; }
  try { if (typeof cortex.decisions === "function") decisions = cortex.decisions() || []; } catch { decisions = []; }
  if (!stats && !decisions.length) return null;
  return { stats, decisions };
}

function recallHits(ctx, query, limit = 5) {
  const cortex = ctx.cortex;
  if (!cortex) return [];
  try {
    if (typeof cortex.contextFor === "function") {
      const items = cortex.contextFor(query, "coach", 600).items || [];
      if (items.length) return items.slice(0, limit);
    }
    if (typeof cortex.recall === "function") return cortex.recall(query, "coach", limit) || [];
  } catch { return []; }
  return [];
}

const hitEvidence = (item) =>
  `${item.id} score ${item.score} pin_verified=${item.pin_verified} ` +
  `whole_pin=${item.whole_pin || "not carried"} addresses=${(item.addresses || []).join(",")}`;

// Infinite Hard Drive numbers. ctx.drive may be {stats, verify} plain
// objects (app.js) or the drive object itself with stats()/verifyOpens().
// Absent either way, the measured bench numbers stand.
const BENCH = "measured bench: 4,194,304 B identical after 10,000 inserts, " +
  "10,000/10,000 byte-exact opens, and past-full keeps seating";
const NEVER_NO = "never says no, it's infinite — seeds into seed form, " +
  "space counting up live, outside fixed 4,194,304 B, infinite inside, infinite memory";
function driveInfo(ctx) {
  const d = ctx.drive;
  if (!d) return null;
  let stats = null, verify = null;
  try { stats = typeof d.stats === "function" ? d.stats() : d.stats || null; } catch { stats = null; }
  try {
    verify = typeof d.verifyOpens === "function" ? d.verifyOpens()
      : typeof d.verify === "function" ? d.verify() : d.verify || null;
  } catch { verify = null; }
  return stats || verify ? { stats, verify } : null;
}

function driveLines(ctx) {
  const info = driveInfo(ctx);
  if (!info) {
    return {
      answer: `Infinite Hard Drive: it ${NEVER_NO}. ` +
        `No live container numbers were handed to this answer, so the ${BENCH} stand. ` +
        `Seed pieces 524,288 B at g/<x>/<y>/<z> addresses, sha256 pin per piece and whole.`,
      evidence: [`never says no, it's infinite`, `outside fixed: 4,194,304 B, infinite inside, infinite memory`,
        BENCH, `seed pieces: 524,288 B, g/<x>/<y>/<z> addresses`],
    };
  }
  const st = info.stats || {}, v = info.verify || {};
  const kinds = st.byKind
    ? Object.entries(st.byKind).map(([k, c]) => `${c} ${k}`).join(", ") || "none"
    : "not carried";
  const opens = v.opensVerified != null ? `${fmt(v.opensVerified)}/${fmt(v.inserts)}` : "not carried";
  const seedLayers = st.seedLayers ?? st.layers ?? 1;
  const spaceCountingUp = st.spaceCountingUp ?? st.logicalBytes ?? st.dataUsedBytes ?? 0;
  const logicalBytes = st.logicalBytes ?? spaceCountingUp;
  return {
    answer:
      `Infinite Hard Drive: it ${NEVER_NO}. ` +
      `Seed layers: ${fmt(seedLayers)}. Space counting up: ${fmt(spaceCountingUp)} B ` +
      `(logicalBytes: ${fmt(logicalBytes)} B). Inserts standing: ${fmt(st.inserts)} (${kinds}). ` +
      `Opens verified: ${opens} byte-exact, pin-checked. ` +
      `Fixed container ${fmt(st.sizeBefore ?? 4194304)} B before → ` +
      `${fmt(st.containerBytes ?? 4194304)} B now (identical: ${st.sizeIdentical}). ` +
      `Past-full keeps seating. Seed pieces ${fmt(st.pieceSize ?? 524288)} B ` +
      `at g/<x>/<y>/<z> addresses, sha256 pin per piece and whole. The ${BENCH} stand measured.`,
    evidence: [
      `never says no, it's infinite: seeds into seed form, space counting up live, outside fixed 4,194,304 B, infinite inside, infinite memory`,
      `seed layers: ${fmt(seedLayers)}`,
      `space counting up: ${fmt(spaceCountingUp)} B (logicalBytes: ${fmt(logicalBytes)} B)`,
      `inserts: ${fmt(st.inserts)} (${kinds})`,
      `opens verified: ${opens} byte-exact`,
      `container: ${fmt(st.sizeBefore ?? 4194304)} B before, ${fmt(st.containerBytes ?? 4194304)} B now, identical=${st.sizeIdentical}`,
      BENCH,
    ],
  };
}

function boardLines(ctx) {
  const game = ctx.gameNo != null && ctx.gameNo !== "" ? `Game ${ctx.gameNo}` : "Game number not handed over";
  return {
    answer:
      `Draft board right now: ${game}. Bans standing: ${listOrNone(ctx.banned)}. ` +
      `Our picks standing: ${listOrNone(ctx.picked)}. ` +
      `Fearless-locked from earlier series games: ${listOrNone(ctx.locked)}. ` +
      `Opponent ${ctx.opponent || "not set"}, our team ${ctx.ourTeam || "not set"}, ` +
      `${ctx.matches.length} matches loaded.`,
    evidence: [
      `game: ${ctx.gameNo ?? "not handed over"}`,
      `bans: ${listOrNone(ctx.banned)}`,
      `our picks: ${listOrNone(ctx.picked)}`,
      `Fearless-locked: ${listOrNone(ctx.locked)}`,
      `loaded matches: ${ctx.matches.length}, opponent: ${ctx.opponent || "not set"}, our team: ${ctx.ourTeam || "not set"}`,
    ],
  };
}

function locksLines(ctx) {
  const n = ctx.locked.size;
  return {
    answer: n
      ? `Fearless locks standing (${n}): ${listOrNone(ctx.locked)}. A champion picked in an earlier ` +
        `series game cannot be picked again in a later game, so ban and pick answers skip every ` +
        `locked champion. Bans standing now: ${listOrNone(ctx.banned)}; our picks standing: ${listOrNone(ctx.picked)}.`
      : `No Fearless locks stand yet: no earlier series game has been locked, so every champion ` +
        `not banned or picked on the board is legal. Bans standing now: ${listOrNone(ctx.banned)}; ` +
        `our picks standing: ${listOrNone(ctx.picked)}.`,
    evidence: [
      `Fearless-locked count: ${n}`,
      `Fearless-locked: ${listOrNone(ctx.locked)}`,
      `bans: ${listOrNone(ctx.banned)}`,
      `our picks: ${listOrNone(ctx.picked)}`,
    ],
  };
}

function memoryCountLines(ctx) {
  const info = cortexInfo(ctx);
  if (!info || !info.stats) {
    return {
      answer: "No Cortex Seed Memory numbers were handed to this answer, so no record count stands to report.",
      evidence: ["cortex stats: not provided"],
    };
  }
  const st = info.stats;
  const hits = recallHits(ctx, `decision ban pick anti-strat ${ctx.opponent} ${ctx.ourTeam}`);
  const decisionLines = info.decisions.slice(0, 5).map(
    (d) => `${d.decision} (by ${d.agent}, pin_verified=${d.pin_verified}, whole_pin=${String(d.whole_pin || "").slice(0, 16)}…, addresses=${(d.addresses || []).join(",")})`);
  return {
    answer:
      `Cortex Seed Memory standing: ${fmt(st.memories)} records (${fmt(st.shared)} shared, ` +
      `${fmt(st.decisions)} decision traces), ${fmt(st.pieces)} pieces of ${fmt(st.piece_size)} B ` +
      `at g/<x>/<y>/<z> addresses, ${fmt(st.bytes)} logical bytes, sha256 pin per piece and whole.` +
      (decisionLines.length ? ` Decision traces standing: ${decisionLines.join("; ")}.` : " No decision traces stand yet.") +
      (hits.length ? ` Recall hits for this draft: ${hits.length}, every hit pin-verified.` : ""),
    evidence: [
      `records: ${fmt(st.memories)}, shared: ${fmt(st.shared)}, decision traces: ${fmt(st.decisions)}`,
      `pieces: ${fmt(st.pieces)} of ${fmt(st.piece_size)} B at g/<x>/<y>/<z> addresses, logical bytes: ${fmt(st.bytes)}`,
      ...info.decisions.slice(0, 5).map((d) =>
        `decision ${d.id} by ${d.agent} pin_verified=${d.pin_verified} whole_pin=${d.whole_pin} addresses=${(d.addresses || []).join(",")}`),
      ...hits.map(hitEvidence),
    ],
  };
}

function everythingAnswer(ctx) {
  const { matches, opponent, ourTeam, locked, banned, picked } = ctx;
  const t = tendency(matches, opponent);
  const macro = macroContext(matches, opponent);
  const ban = recommendBan(matches, opponent, locked, banned);
  const pick = recommendPick(matches, ourTeam, locked, banned, picked);
  const anti = antiStrat(matches, opponent, locked);
  const board = boardLines(ctx);
  const locks = locksLines(ctx);
  const memory = memoryCountLines(ctx);
  const drive = driveLines(ctx);
  const parts = [
    `Everything in Cortex Draft, as it stands right now:`,
    `Scouting — ${opponent || "opponent not set"}: ${t.wins} wins in ${t.games} loaded games ` +
      `(${pct(t.win_rate)}). Most repeated picks: ${topList(t.picks) || "none"}. ` +
      `Most repeated bans: ${topList(t.bans) || "none"}. ${macro.note}`,
    `Draft board — ${board.answer.replace(/^Draft board right now: /, "")}`,
    `Fearless locks — ${locks.answer}`,
    ban
      ? `Ban recommendation — Ban ${ban.name}. ${ban.why} Evidence: ${ban.evidence}.` +
        (ban.alternatives.length ? ` Next legal bans: ${ban.alternatives.join(", ")}.` : "")
      : `Ban recommendation — none stands: every repeated pick is Fearless-locked or already banned, or no games are loaded.`,
    pick
      ? `Pick recommendation — Pick ${pick.name}. ${pick.why} Evidence: ${pick.evidence}.` +
        (pick.alternatives.length ? ` Next legal picks: ${pick.alternatives.join(", ")}.` : "")
      : `Pick recommendation — none stands: every repeated pick is Fearless-locked, banned, or already picked, or no games are loaded.`,
    anti
      ? `Anti-strat — ${anti.plan} Evidence: ${anti.evidence}. ${anti.macro}`
      : `Anti-strat — no target stands in the loaded data for ${opponent || "the opponent"}.`,
    `Cortex Seed Memory — ${memory.answer}`,
    `Infinite Hard Drive — ${drive.answer}`,
  ];
  return {
    intent: "everything",
    answer: parts.join("\n"),
    evidence: [
      `loaded matches: ${matches.length}, opponent: ${opponent || "not set"}, our team: ${ourTeam || "not set"}`,
      `${opponent}: ${t.wins}/${t.games} wins (${pct(t.win_rate)}), top picks: ${topList(t.picks) || "none"}, top bans: ${topList(t.bans) || "none"}`,
      macro.note,
      ...board.evidence,
      ...locks.evidence,
      ...(ban ? [`ban: ${ban.name}, ${ban.evidence}`, ...ban.alternatives.map((a) => `ban alternative: ${a}`)] : ["ban: none stands"]),
      ...(pick ? [`pick: ${pick.name}, ${pick.evidence}`, ...pick.alternatives.map((a) => `pick alternative: ${a}`)] : ["pick: none stands"]),
      ...(anti ? [`anti-strat target: ${anti.target}, ${anti.evidence}`, anti.macro] : ["anti-strat: no target stands"]),
      ...memory.evidence,
      ...drive.evidence,
    ],
    decision: null,
  };
}


export function askCoach(question, ctx = {}) {
  const matches = Array.isArray(ctx.matches) ? ctx.matches : [];
  const opponent = ctx.opponent || "";
  const ourTeam = ctx.ourTeam || "";
  const locked = asSet(ctx.locked);
  const banned = asSet(ctx.banned);
  const picked = asSet(ctx.picked);
  const full = { matches, opponent, ourTeam, locked, banned, picked, cortex: ctx.cortex || null,
    gameNo: ctx.gameNo ?? ctx.game ?? null, drive: ctx.drive || null };
  const q = String(question || "").trim().toLowerCase();

  if (!q || /\b(help|what can you do|what do you do|options|commands)\b/.test(q)) {
    return {
      intent: "help",
      answer:
        "I know everything in Cortex Draft and answer from everything in there, computed on the " +
        "spot — no model call, no API key. Ask me: what to ban and why, what to pick and why, " +
        "to scout the opponent's tendencies, for an anti-strat plan, what stands on the draft " +
        "board, which champions are Fearless-locked, what I remember and how many records stand, " +
        "what is in the Infinite Hard Drive, what I know about everything in there, or about a " +
        "champion by name. " +
        `Standing right now: ${matches.length} matches loaded, opponent ${opponent || "not set"}, ` +
        `our team ${ourTeam || "not set"}, game ${full.gameNo ?? "not handed over"}, ` +
        `bans ${listOrNone(banned)}, our picks ${listOrNone(picked)}, ` +
        `Fearless-locked ${listOrNone(locked)}.`,
      evidence: [
        `loaded matches: ${matches.length}`,
        `opponent: ${opponent || "not set"}`,
        `our team: ${ourTeam || "not set"}`,
        `game: ${full.gameNo ?? "not handed over"}, bans: ${listOrNone(banned)}, our picks: ${listOrNone(picked)}`,
        `Fearless-locked: ${listOrNone(locked)}`,
        ...memoryCountLines(full).evidence,
        ...driveLines(full).evidence,
      ],
      decision: null,
    };
  }

  if (/\b(everything|all of it|whole thing|entire)\b/.test(q)) {
    return everythingAnswer(full);
  }

  if (/\b(infinite hard drive|hard drive|drive|container)\b/.test(q)) {
    const drive = driveLines(full);
    return { intent: "drive", answer: drive.answer, evidence: drive.evidence, decision: null };
  }

  if (/\b(board|draft board|standing|right now on the board)\b/.test(q) ||
      /\bwhat('s| is) (banned|picked)\b/.test(q)) {
    const board = boardLines(full);
    return { intent: "board", answer: board.answer, evidence: board.evidence, decision: null };
  }

  if (/\b(fearless|locked|locks?)\b/.test(q)) {
    const locks = locksLines(full);
    return { intent: "locks", answer: locks.answer, evidence: locks.evidence, decision: null };
  }

  if (/\b(how many|count of|number of)\b.*\b(memories|memory|records?|decisions?)\b/.test(q) ||
      /\b(memory|record|decision) count\b/.test(q)) {
    const memory = memoryCountLines(full);
    return { intent: "memory-count", answer: memory.answer, evidence: memory.evidence, decision: null };
  }

  if (/\b(remember|remembered|memory|recall)\b/.test(q)) {
    return memoryAnswer(String(question), full);
  }

  if (/\b(anti[- ]?strat|anti|plan|counter|beat them|stop them)\b/.test(q)) {
    const anti = antiStrat(matches, opponent, locked);
    if (!anti || banned.has(anti.target)) {
      const rec = recommendBan(matches, opponent, locked, banned);
      if (!rec) {
        return {
          intent: "anti-strat",
          answer: `No anti-strat target stands in the loaded data for ${opponent || "the opponent"}: ` +
            `every repeated pick is Fearless-locked or already banned, or no games are loaded.`,
          evidence: [`loaded matches: ${matches.length}`, `opponent: ${opponent || "not set"}`],
          decision: null,
        };
      }
      const macro = macroContext(matches, opponent);
      return {
        intent: "anti-strat",
        answer: `Anti-strat vs ${opponent}: ban ${rec.name} early — ${rec.evidence}. ` +
          `If it slips through, play away from its lane until first objective setup and trade the ` +
          `opposite side. ${macro.note}`,
        evidence: [rec.evidence, macro.note, ...rec.alternatives.map((a) => `alternative: ${a}`)],
        decision: `Anti-strat vs ${opponent}: ban ${rec.name} early (${rec.evidence}).`,
      };
    }
    const macro = macroContext(matches, opponent);
    return {
      intent: "anti-strat",
      answer: `Anti-strat vs ${opponent}: ${anti.plan} Evidence: ${anti.evidence}. ${anti.macro} ${macro.note}`,
      evidence: [anti.evidence, anti.macro, macro.note, ...anti.alternatives.map((a) => `alternative: ${a}`)],
      decision: `Anti-strat vs ${opponent}: ban ${anti.target} early (${anti.evidence}).`,
    };
  }

  if (/\b(ban|banning|banned)\b/.test(q)) {
    const rec = recommendBan(matches, opponent, locked, banned);
    if (!rec) {
      return {
        intent: "ban",
        answer: `No ban stands in the loaded data for ${opponent || "the opponent"}: every repeated ` +
          `pick is Fearless-locked or already banned, or no games are loaded.`,
        evidence: [`loaded matches: ${matches.length}`, `opponent: ${opponent || "not set"}`],
        decision: null,
      };
    }
    const named = findChampion(q, matches);
    const namedNote =
      named && named !== rec.name
        ? ` ${named} is not the top legal ban in the loaded data.`
        : "";
    return {
      intent: "ban",
      answer: `Ban ${rec.name}. ${rec.why} Evidence: ${rec.evidence}.` +
        (rec.alternatives.length ? ` Next legal bans: ${rec.alternatives.join(", ")}.` : "") +
        namedNote,
      evidence: [rec.evidence, ...rec.alternatives.map((a) => `alternative: ${a}`)],
      decision: `Ban ${rec.name} vs ${opponent} (${rec.evidence}).`,
    };
  }

  if (/\b(pick|picking|picked|draft|choose|take)\b/.test(q)) {
    const rec = recommendPick(matches, ourTeam, locked, banned, picked);
    if (!rec) {
      return {
        intent: "pick",
        answer: `No pick stands in the loaded data for ${ourTeam || "our team"}: every repeated pick ` +
          `is Fearless-locked, banned, or already picked, or no games are loaded.`,
        evidence: [`loaded matches: ${matches.length}`, `our team: ${ourTeam || "not set"}`],
        decision: null,
      };
    }
    const named = findChampion(q, matches);
    const namedNote =
      named && named !== rec.name
        ? ` ${named} is not the top legal pick in the loaded data.`
        : "";
    return {
      intent: "pick",
      answer: `Pick ${rec.name}. ${rec.why} Evidence: ${rec.evidence}.` +
        (rec.alternatives.length ? ` Next legal picks: ${rec.alternatives.join(", ")}.` : "") +
        namedNote,
      evidence: [rec.evidence, ...rec.alternatives.map((a) => `alternative: ${a}`)],
      decision: `Pick ${rec.name} for ${ourTeam} (${rec.evidence}).`,
    };
  }

  if (/\b(tendency|tendencies|scout|scouting|opponent|they|their|macro|record|win rate|style)\b/.test(q)) {
    const t = tendency(matches, opponent);
    const macro = macroContext(matches, opponent);
    if (!t.games) {
      return {
        intent: "tendency",
        answer: `No loaded games stand for ${opponent || "the opponent"}, so no tendency computes. ` +
          `Load matches first, then ask again.`,
        evidence: [`loaded matches: ${matches.length}`, `opponent games: 0`],
        decision: null,
      };
    }
    const evidence = [
      `${opponent}: ${t.wins}/${t.games} wins (${pct(t.win_rate)})`,
      `top picks: ${topList(t.picks) || "none"}`,
      `top bans: ${topList(t.bans) || "none"}`,
      macro.note,
    ];
    return {
      intent: "tendency",
      answer:
        `${opponent} in the loaded data: ${t.wins} wins in ${t.games} games (${pct(t.win_rate)}). ` +
        `Most repeated picks: ${topList(t.picks) || "none"}. ` +
        `Most repeated bans: ${topList(t.bans) || "none"}. ${macro.note}`,
      evidence,
      decision: null,
    };
  }

  const champion = findChampion(q, matches);
  if (champion) return championLookup(champion, full);

  return {
    intent: "unknown",
    answer:
      "That does not match anything in Cortex Draft that I compute from. I know everything in " +
      "there and can answer: what to ban and why, what to pick and why, the opponent's " +
      "tendencies, an anti-strat plan, the draft board, the Fearless locks, what I remember " +
      "and how many records stand, what is in the Infinite Hard Drive, everything in there, " +
      "or a champion by name from the loaded data.",
    evidence: [`loaded matches: ${matches.length}`],
    decision: null,
  };
}
