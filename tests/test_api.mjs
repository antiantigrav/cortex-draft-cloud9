// Real AI API tests. Digital Ink — Terrell Sessions.
// Mock fetch only: no network call stands in these tests.
import {test} from "node:test";
import assert from "node:assert/strict";
import {buildApiPrompt,askRealAI} from "../app/coach.js";
import {CortexSeedMemory} from "../app/cortex.js";
import {sampleMatches} from "../app/sample-data.js";

const matches=sampleMatches();
const teams=[...new Set(matches.map(m=>m.team))];
const ourTeam=teams[0];
const opponent=teams.find(t=>t!==ourTeam);
const champions=[...new Set(matches.flatMap(m=>m.picks))];
const ENDPOINT="https://ai-gateway.kilo.ai/api/v1/chat/completions";
const MODEL="kilo-auto/free";

function makeCtx(overrides={}){
  const cortex=new CortexSeedMemory();
  const memChamp=matches.find(m=>m.team===opponent).picks[0];
  cortex.remember("Scout Agent",`${memChamp} repeated on Blue side game one`,"memory",true);
  return{ctx:{matches,opponent,ourTeam,gameNo:2,cortex,
    banned:new Set([champions[1]]),picked:new Set([champions[2]]),
    locked:new Set([champions[3]]),
    drive:{stats:{containerBytes:4194304,inserts:52,freeBytes:3650533,
      byKind:{match:48,tendency:4}},verify:{opensVerified:52,inserts:52}},
    ...overrides},memChamp};
}
const okFetch=(content,capture)=>async(url,options)=>{
  if(capture){capture.url=url;capture.options=options;}
  const body=JSON.stringify({choices:[{message:{content}}]});
  return{ok:true,status:200,text:async()=>body,json:async()=>JSON.parse(body)};
};
const rawFetch=(body,capture,status=200)=>async(url,options)=>{
  if(capture){capture.url=url;capture.options=options;}
  return{ok:status<400,status,text:async()=>body};
};

test("prompt carries infinite memory and everything",()=>{
  const {ctx,memChamp}=makeCtx();
  const question=`What should we ban against ${opponent}?`;
  const prompt=buildApiPrompt(question,ctx);
  assert.equal(typeof prompt,"string");
  assert.match(prompt,/infinite memory/i);
  assert.match(prompt,/never says no/i);
  assert.ok(prompt.includes(question),`prompt carries the question: ${prompt}`);
  assert.ok(prompt.includes(opponent),`prompt carries opponent ${opponent}`);
  assert.ok(prompt.includes(ourTeam),`prompt carries our team ${ourTeam}`);
  assert.ok(prompt.includes(memChamp),`prompt carries remembered ${memChamp}`);
  assert.ok(prompt.includes(champions[1]),`prompt carries banned ${champions[1]}`);
  assert.ok(prompt.includes(champions[2]),`prompt carries picked ${champions[2]}`);
  assert.ok(prompt.includes(champions[3]),`prompt carries Fearless-locked ${champions[3]}`);
  assert.ok(prompt.includes("4,194,304"),"prompt carries drive container bytes");
  assert.match(prompt,/Cortex Seed Memory/i);
  assert.match(prompt,/Infinite Hard Drive/i);
  assert.match(prompt,/Scout/i);
  assert.match(prompt,/Board game 2/i);
  assert.match(prompt,/Ban recommendation/i);
  assert.match(prompt,/Pick recommendation/i);
  assert.match(prompt,/Anti-strat/i);
  assert.match(prompt,/\d+\s*(?:\/|of)\s*\d+|\d+\s+games/i);
  assert.ok(prompt.length<1800,`prompt under 1,800 chars: ${prompt.length}`);
});

test("success returns choices content",async()=>{
  const {ctx}=makeCtx();
  const modelText=`Ban ${champions[0]}. The loaded games repeat it, and the evidence stands in the prompt.`;
  const r=await askRealAI(`What should we ban against ${opponent}?`,ctx,okFetch(modelText));
  assert.equal(r.answer,modelText);
  assert.equal(r.intent,"real-ai");
  assert.equal(r.model,MODEL);
  assert.equal(r.source,"kilo");
  assert.ok(Array.isArray(r.evidence)&&r.evidence.length>0);
  assert.ok("decision" in r);
});

test("POST Kilo endpoint, model kilo-auto/free, no Authorization",async()=>{
  const {ctx}=makeCtx();
  const capture={};
  const question="What should we ban & pick / why?";
  await askRealAI(question,ctx,okFetch("Ban the repeated pick, evidence in the loaded games.",capture));
  assert.equal(capture.url,ENDPOINT);
  assert.equal(capture.options.method,"POST");
  const headers=capture.options.headers||{};
  assert.equal(headers["Content-Type"],"application/json");
  assert.ok(!Object.keys(headers).some(k=>k.toLowerCase()==="authorization"),
    `no Authorization header: ${Object.keys(headers).join(",")}`);
  const body=JSON.parse(capture.options.body);
  assert.equal(body.model,MODEL);
  assert.ok(Array.isArray(body.messages)&&body.messages.length===1);
  assert.equal(body.messages[0].role,"user");
  const prompt=body.messages[0].content;
  assert.equal(typeof prompt,"string");
  assert.ok(prompt.includes(question),`prompt carries the question: ${prompt.slice(0,200)}`);
  assert.match(prompt,/infinite memory/i);
  assert.match(prompt,/Cortex Seed Memory/i);
  assert.match(prompt,/Infinite Hard Drive/i);
  assert.match(prompt,/Ban recommendation/i);
  assert.match(prompt,/Pick recommendation/i);
  assert.match(prompt,/Anti-strat/i);
  assert.ok(prompt.includes(opponent),`prompt carries opponent ${opponent}`);
  assert.ok(prompt.includes(ourTeam),`prompt carries our team ${ourTeam}`);
});

test("error body rejects plainly",async()=>{
  const {ctx}=makeCtx();
  await assert.rejects(
    askRealAI(`What should we ban against ${opponent}?`,ctx,
      rawFetch(JSON.stringify({error:{message:"model unavailable for this request"}}))),
    /Real AI error: model unavailable/i);
});

test("HTTP 429 rejects plainly",async()=>{
  const {ctx}=makeCtx();
  const fetchFn=async()=>({ok:false,status:429,text:async()=>"Too Many Requests"});
  await assert.rejects(
    askRealAI(`What should we ban against ${opponent}?`,ctx,fetchFn),
    /rate limit.*HTTP 429|HTTP 429/i);
});

test("HTTP failure rejects plainly",async()=>{
  const {ctx}=makeCtx();
  const fetchFn=async()=>({ok:false,status:500,text:async()=>"Internal Server Error"});
  await assert.rejects(
    askRealAI(`What should we ban against ${opponent}?`,ctx,fetchFn),
    /Real AI request failed \(HTTP 500\)/);
});

test("empty choices content rejects plainly",async()=>{
  const {ctx}=makeCtx();
  await assert.rejects(
    askRealAI(`What should we ban against ${opponent}?`,ctx,okFetch("   ")),
    /empty answer/i);
  await assert.rejects(
    askRealAI(`What should we ban against ${opponent}?`,ctx,
      rawFetch(JSON.stringify({choices:[]}))),
    /empty answer|no answer/i);
  await assert.rejects(
    askRealAI(`What should we ban against ${opponent}?`,ctx,rawFetch("")),
    /empty answer/i);
});
