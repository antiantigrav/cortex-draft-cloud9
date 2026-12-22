// AI coach tests. Digital Ink — Terrell Sessions.
import {test} from "node:test";
import assert from "node:assert/strict";
import {askCoach,SUGGESTED_QUESTIONS} from "../app/coach.js";
import {CortexSeedMemory} from "../app/cortex.js";
import {sampleMatches} from "../app/sample-data.js";

const matches=sampleMatches();
const teams=[...new Set(matches.map(m=>m.team))];
const ourTeam=teams[0];
const opponent=teams.find(t=>t!==ourTeam);
const champions=[...new Set(matches.flatMap(m=>m.picks))];
const gamesFor=team=>matches.filter(m=>m.team===team).length;

function makeCtx(overrides={}){
  return{matches,opponent,ourTeam,locked:new Set(),banned:new Set(),
    picked:new Set(),cortex:new CortexSeedMemory(),...overrides};
}
function assertShape(r){
  assert.equal(typeof r.intent,"string");
  assert.ok(r.intent.length>0);
  assert.equal(typeof r.answer,"string");
  assert.ok(r.answer.trim().length>0);
  assert.ok(Array.isArray(r.evidence));
  assert.ok("decision" in r);
}
const textOf=r=>[r.answer,JSON.stringify(r.evidence),JSON.stringify(r.decision??"")].join(" ");
const namedChampion=r=>champions.find(c=>r.answer.includes(c));

test("ban answer names a champion with evidence count/games",()=>{
  const r=askCoach(`What should we ban against ${opponent}?`,makeCtx());
  assertShape(r);
  assert.equal(r.intent,"ban");
  assert.ok(namedChampion(r),`answer names a champion from the loaded data: ${r.answer}`);
  assert.ok(r.evidence.length>0);
  assert.match(textOf(r),/\d+\s*(?:\/|of)\s*\d+|\d+\s+games/i);
});

test("pick answer names a champion",()=>{
  const r=askCoach(`What should we pick for ${ourTeam}?`,makeCtx());
  assertShape(r);
  assert.equal(r.intent,"pick");
  assert.ok(namedChampion(r),`answer names a champion from the loaded data: ${r.answer}`);
  assert.ok(r.evidence.length>0);
  assert.match(textOf(r),/\d+\s*(?:\/|of)\s*\d+|\d+\s+games/i);
});

test("tendency answer carries games count",()=>{
  const r=askCoach(`What are the tendencies of ${opponent}?`,makeCtx());
  assertShape(r);
  assert.equal(r.intent,"tendency");
  assert.match(textOf(r),/games/i);
  assert.ok(textOf(r).includes(String(gamesFor(opponent))),
    `answer/evidence carries ${gamesFor(opponent)} games for ${opponent}: ${textOf(r)}`);
});

test("anti-strat answer",()=>{
  const r=askCoach(`What is the anti-strat against ${opponent}?`,makeCtx());
  assertShape(r);
  assert.equal(r.intent,"anti-strat");
  assert.ok(r.evidence.length>0);
  assert.ok(namedChampion(r)||champions.some(c=>textOf(r).includes(c)),
    `answer/evidence names a champion from the loaded data: ${textOf(r)}`);
});

test("memory answer after cortex.remember",()=>{
  const cortex=new CortexSeedMemory();
  const champ=matches.find(m=>m.team===opponent).picks[0];
  cortex.remember("Scout Agent",`${champ} repeated on Blue side game one`,"memory",true);
  const r=askCoach(`What do you remember about ${champ} Blue side?`,makeCtx({cortex}));
  assertShape(r);
  assert.equal(r.intent,"memory");
  assert.ok(textOf(r).includes(champ),`answer/evidence recalls ${champ}: ${textOf(r)}`);
  assert.match(textOf(r),/Blue|repeated/i);
});

test("help lists abilities",()=>{
  const r=askCoach("help, what can you do?",makeCtx());
  assertShape(r);
  assert.equal(r.intent,"help");
  const lower=r.answer.toLowerCase();
  const abilities=["ban","pick","tendenc","anti","memory","remember"]
    .filter(word=>lower.includes(word));
  assert.ok(abilities.length>=2,`help lists abilities, found: ${abilities.join(", ")}`);
});

test("unknown fallback is plain",()=>{
  const r=askCoach("flibberty gibbet quantum banana",makeCtx());
  assertShape(r);
  assert.equal(r.intent,"unknown");
  assert.ok(r.answer.trim().length>0);
});

test("deterministic: same question twice, same answer",()=>{
  const ctx=makeCtx();
  const question=`What should we ban against ${opponent}?`;
  const first=askCoach(question,ctx);
  const second=askCoach(question,ctx);
  assert.equal(second.intent,first.intent);
  assert.equal(second.answer,first.answer);
});

test("SUGGESTED_QUESTIONS are non-empty strings",()=>{
  assert.ok(Array.isArray(SUGGESTED_QUESTIONS));
  assert.ok(SUGGESTED_QUESTIONS.length>0);
  for(const q of SUGGESTED_QUESTIONS){
    assert.equal(typeof q,"string");
    assert.ok(q.trim().length>0);
  }
});

// Widened knowledge: everything / drive / board / locks.
const driveCtx={stats:{containerBytes:4194304,inserts:52,freeBytes:3650533,
  byKind:{match:48,tendency:4}},verify:{opensVerified:52,inserts:52}};
function makeWideCtx(overrides={}){
  const cortex=new CortexSeedMemory();
  const memChamp=matches.find(m=>m.team===opponent).picks[0];
  cortex.remember("Scout Agent",`${memChamp} repeated on Blue side game one`,"memory",true);
  return{ctx:makeCtx({cortex,drive:driveCtx,gameNo:2,
    banned:new Set([champions[1]]),picked:new Set([champions[2]]),
    locked:new Set([champions[3],champions[4]]),...overrides}),memChamp};
}

test("everything answer cites scouting, draft, memory, and drive",()=>{
  const {ctx,memChamp}=makeWideCtx();
  const r=askCoach("Tell me everything you know for this draft.",ctx);
  assertShape(r);
  assert.equal(r.intent,"everything");
  assert.ok(r.evidence.length>0);
  const text=textOf(r);
  assert.ok(text.includes(opponent),`everything cites scouting opponent ${opponent}: ${text}`);
  assert.match(text,/tendenc|scout/i);
  assert.match(text,/\d+\s*(?:\/|of)\s*\d+|\d+\s+games/i);
  assert.match(text,/ban/i);
  assert.match(text,/pick/i);
  assert.match(text,/remember|memory/i);
  assert.ok(text.includes(memChamp),`everything cites remembered ${memChamp}: ${text}`);
  assert.ok(text.includes("4,194,304"),`everything cites drive container bytes: ${text}`);
  assert.match(text,/drive/i);
});

test("drive answer cites container bytes, inserts, and opens",()=>{
  const {ctx}=makeWideCtx();
  const r=askCoach("What does the drive hold?",ctx);
  assertShape(r);
  assert.equal(r.intent,"drive");
  assert.ok(r.evidence.length>0);
  const text=textOf(r);
  assert.ok(text.includes("4,194,304"),`drive cites 4,194,304: ${text}`);
  assert.match(text,/52/);
  assert.match(text,/insert/i);
  assert.match(text,/open/i);
});

test("board answer cites current bans and picks from ctx",()=>{
  const {ctx}=makeWideCtx();
  const r=askCoach("What is on the board right now?",ctx);
  assertShape(r);
  assert.equal(r.intent,"board");
  assert.ok(r.evidence.length>0);
  const text=textOf(r);
  assert.ok(text.includes(champions[1]),`board cites banned ${champions[1]}: ${text}`);
  assert.ok(text.includes(champions[2]),`board cites picked ${champions[2]}: ${text}`);
  assert.match(text,/ban/i);
  assert.match(text,/pick/i);
});

test("locks answer cites Fearless-locked names from ctx",()=>{
  const {ctx}=makeWideCtx();
  const r=askCoach("Which champions are Fearless-locked locks?",ctx);
  assertShape(r);
  assert.equal(r.intent,"locks");
  assert.ok(r.evidence.length>0);
  const text=textOf(r);
  assert.match(text,/fearless/i);
  assert.ok(text.includes(champions[3]),`locks cites locked ${champions[3]}: ${text}`);
  assert.ok(text.includes(champions[4]),`locks cites locked ${champions[4]}: ${text}`);
});

test("every answer carries non-empty evidence",()=>{
  const {ctx,memChamp}=makeWideCtx();
  const questions=[
    `What should we ban against ${opponent}?`,
    `What should we pick for ${ourTeam}?`,
    `What are the tendencies of ${opponent}?`,
    `What is the anti-strat against ${opponent}?`,
    `What do you remember about ${memChamp} Blue side?`,
    "Tell me everything you know for this draft.",
    "What does the drive hold?",
    "What is on the board right now?",
    "Which champions are Fearless-locked locks?",
    "help, what can you do?",
    "flibberty gibbet quantum banana",
  ];
  for(const q of questions){
    const r=askCoach(q,ctx);
    assertShape(r);
    assert.ok(r.evidence.length>0,`evidence non-empty for "${q}" (intent ${r.intent})`);
    assert.ok(r.evidence.every(e=>String(e).trim().length>0),
      `evidence entries non-empty for "${q}" (intent ${r.intent})`);
  }
});
