import assert from "node:assert";
import {CortexSeedMemory,sha256,addressFor,PIECE_SIZE} from "../app/cortex.js";
import {tendency,fearlessLocked,recommendBan,recommendPick,parseMatches,antiStrat,macroContext} from "../app/draft.js";
import {sampleMatches,SAMPLE_LABEL} from "../app/sample-data.js";
let n=0; const t=(name,fn)=>{fn();n++;console.log("ok -",name);};

t("sha256 known vectors",()=>{
  assert.equal(sha256(""),"e3b0c44298fc1c149afbf4c8996fb92427ae41e4649b934ca495991b7852b855");
  assert.equal(sha256("abc"),"ba7816bf8f01cfea414140de5dae2223b00361a396177a9cb410ff61f20015ad");});
t("seed addresses computed g/x/y/z",()=>{
  assert.equal(addressFor(0),"g/0/0/0");assert.equal(addressFor(256),"g/0/1/0");
  assert.equal(addressFor(65536),"g/0/0/1");assert.equal(PIECE_SIZE,524288);});
t("shared memory recalled by another agent, pin verified",()=>{
  const c=new CortexSeedMemory();
  c.remember("Scout Agent","Vexal repeated on Blue side game one","memory",true);
  const hits=c.recall("Vexal Blue","Draft Agent");
  assert.equal(hits.length,1);assert.equal(hits[0].pin_verified,true);
  assert.equal(hits[0].agent,"Scout Agent");});
t("private stays private until promote",()=>{
  const c=new CortexSeedMemory();
  const r=c.remember("Scout Agent","private jungle pathing read","memory",false);
  assert.equal(c.recall("jungle pathing","Coach").length,0);
  c.promote(r.id,"Coach");
  assert.equal(c.recall("jungle pathing","Coach").length,1);});
t("decision trace carries why + alternatives + provenance",()=>{
  const c=new CortexSeedMemory();
  c.traceDecision("Draft Agent","Ban Vexal","picked 6 of 12 loaded games",["Ban Maris"],["loaded-data"],true);
  const d=c.decisions("Coach");assert.equal(d.length,1);
  assert.match(d[0].why,/6 of 12/);assert.equal(d[0].pin_verified,true);
  assert.equal(d[0].provenance[0].event,"put");});
t("tampered piece fails verify and recall",()=>{
  const c=new CortexSeedMemory();
  const r=c.remember("Scout Agent","evidence sample size frequency","knowledge",true);
  c.pieces.set(r.pieces[0].address,new TextEncoder().encode("tampered"));
  assert.equal(c.verifyAll().ok,false);
  assert.equal(c.recall("evidence","Coach").length,0);});
t("contextFor respects token budget",()=>{
  const c=new CortexSeedMemory();
  for(let i=0;i<10;i++)c.remember("Scout Agent","draft ban pick evidence ".repeat(20)+i,"memory",true);
  const ctx=c.contextFor("draft ban","Coach",200);
  assert.ok(ctx.tokens_used<=200);assert.ok(ctx.items.length>=1);});
t("outcome learning raises score",()=>{
  const c=new CortexSeedMemory();
  const r=c.remember("Scout Agent","fearless lock check","memory",true);
  const before=c.recall("fearless lock","Coach")[0].score;
  c.learnFromOutcome(r.id,true);
  assert.ok(c.recall("fearless lock","Coach")[0].score>before);});
t("synthetic sample labeled + deterministic",()=>{
  assert.match(SAMPLE_LABEL,/SYNTHETIC SAMPLE/);
  assert.deepEqual(sampleMatches(),sampleMatches());
  assert.equal(sampleMatches().length,48);});
t("tendency shows sample size",()=>{
  const rows=tendency(sampleMatches(),"Sample Alpha");
  assert.ok(rows.games>0);assert.ok(rows.picks[0].count<=rows.games);
  assert.equal(rows.picks[0].games,rows.games);});
t("fearless lock + recommendation legality",()=>{
  const m=sampleMatches(), locked=fearlessLocked([{ourPicks:["Vexal"],theirPicks:["Maris"]}]);
  assert.ok(locked.has("Vexal")&&locked.has("Maris"));
  const ban=recommendBan(m,"Sample Bravo",locked,new Set());
  assert.ok(ban&&!locked.has(ban.name));assert.match(ban.why,/loaded games/);
  const pick=recommendPick(m,"Sample Alpha",locked,new Set([ban.name]),new Set());
  assert.ok(pick&&pick.name!==ban.name&&!locked.has(pick.name));});
t("CSV import parse",()=>{
  const rows=parseMatches("id,team,opponent,game,side,patch,picks,bans,result\n1,A,B,1,Blue,p1,X;Y,Z,W");
  assert.deepEqual(rows[0].picks,["X","Y"]);assert.equal(rows[0].result,"W");});
t("JSON import parse",()=>{
  const rows=parseMatches(JSON.stringify([{team:"A",picks:["X"],bans:[],result:"L"}]));
  assert.equal(rows[0].team,"A");});
t("anti-strat carries evidence + macro",()=>{
  const a=antiStrat(sampleMatches(),"Sample Bravo");
  assert.ok(a&&a.target);assert.match(a.evidence,/games picked/);assert.match(a.macro,/loaded games/);});
t("macro context side split",()=>{
  const m=macroContext(sampleMatches(),"Sample Alpha");
  assert.equal(m.blue.games+m.red.games,m.games);assert.match(m.note,/Blue/);});
console.log(`${n} tests PASS`);
