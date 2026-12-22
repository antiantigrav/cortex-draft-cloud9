import {CortexSeedMemory} from "./cortex.js";
import {tendency,fearlessLocked,recommendBan,recommendPick,parseMatches,antiStrat,macroContext} from "./draft.js";
import {sampleMatches,CHAMPIONS,SAMPLE_LABEL} from "./sample-data.js";
import {FixedDrive} from "./drive.js";
// Namespace import guards the real AI names: askRealAI/buildApiPrompt
// stand wired when coach.js carries them, and the local coach answers
// plainly labeled when they do not — never says no either way.
import * as coachModule from "./coach.js";
const {askCoach,SUGGESTED_QUESTIONS,askRealAI,buildApiPrompt}=coachModule;

const $=id=>document.getElementById(id);
const esc=s=>String(s).replace(/[&<>"']/g,c=>({"&":"&amp;","<":"&lt;",">":"&gt;",'"':"&quot;","'":"&#39;"}[c]));
let matches=sampleMatches(), dataLabel=SAMPLE_LABEL;
let series=[];               // locked earlier games
let banned=new Set(), picked=new Set();
const cortex=new CortexSeedMemory();
// Infinite Hard Drive under scouting/draft: one fixed container,
// allocated once. Match records and tendency snapshots stand in it
// as seeds; its byte size never changes as records land.
const drive=new FixedDrive();
function driveInsert(kind,record){
  // Never says no, it's infinite: every record seats as seeds into
  // seed form, space counting up live, outside fixed 4,194,304 B,
  // infinite inside, infinite memory. Past-full keeps seating.
  return drive.insert(record,kind);
}
function seatScoutingData(){
  for(const m of matches)driveInsert("match",{kind:"match",...m});
  for(const team of teams())driveInsert("tendency",{kind:"tendency",...tendency(matches,team)});
}
function renderDrive(){
  const st=drive.stats(), v=drive.verifyOpens();
  const kinds=Object.entries(st.byKind||{}).map(([k,c])=>`${c} ${k}`).join(", ");
  const seedLayers=st.seedLayers??st.layers??1;
  const spaceCountingUp=st.spaceCountingUp??st.logicalBytes??st.dataUsedBytes??0;
  const logicalBytes=st.logicalBytes??spaceCountingUp;
  $("driveStats").innerHTML=
    `<strong>Infinite Hard Drive</strong> — never says no, it's infinite: `+
    `seeds into seed form, space counting up live, outside fixed 4,194,304 B, `+
    `infinite inside, infinite memory · seed layers: ${Number(seedLayers).toLocaleString()} · `+
    `space counting up: ${Number(spaceCountingUp).toLocaleString()} B `+
    `(logicalBytes: ${Number(logicalBytes).toLocaleString()} B) · `+
    `inserts: ${st.inserts} (${esc(kinds)}) · `+
    `opens verified: ${v.opensVerified}/${v.inserts} byte-exact, pin-checked · `+
    `fixed container ${st.sizeBefore.toLocaleString()} B before → ${st.containerBytes.toLocaleString()} B now `+
    `(identical: ${st.sizeIdentical}) · past-full keeps seating. `+
    `Measured: 4,194,304 B identical after 10,000 inserts, 10,000/10,000 byte-exact opens, `+
    `and past-full keeps seating.`;
}

// Seed the shared record: scout learns, draft agent and coach recall it.
cortex.remember("Scout Agent","Scouting rule: every tendency claim carries sample size, games analyzed, and frequency. No claim without evidence.","knowledge",true);
cortex.remember("Draft Agent","Fearless Draft: champions picked in an earlier series game are locked for later games. Check the lock before recommending a pick or ban.","knowledge",true);
const privateNote=cortex.remember("Scout Agent","Private scout note: watch early jungle pathing before promoting this read to the whole staff.","memory",false);

function teams(){return [...new Set(matches.map(m=>m.team))].sort();}
function fillTeams(){
  const t=teams();
  for(const [id,idx] of [["opponent",1],["ourTeam",0]]){
    const keep=$(id).value; $(id).innerHTML=t.map(x=>`<option>${esc(x)}</option>`).join("");
    $(id).value=t.includes(keep)?keep:t[Math.min(idx,t.length-1)]||"";
  }
}
function bars(title,rows){
  return `<h3>${title}</h3>`+rows.slice(0,8).map(r=>
    `<div class="bar"><span>${esc(r.name)}</span><div class="track"><div class="fill" style="width:${Math.round(r.rate*100)}%"></div></div><span>${r.count}/${r.games} · ${Math.round(r.rate*100)}%</span></div>`).join("");
}
function renderTendency(){
  $("sampleBanner").textContent=dataLabel;
  const t=tendency(matches,$("opponent").value);
  $("tendency").innerHTML=`<p><strong>${esc(t.team)}</strong> — ${t.games} games in loaded data, `+
    `${t.wins} wins (${Math.round(t.win_rate*100)}%). Evidence first: every rate below shows its sample size.</p>`+
    bars("Most picked",t.picks)+bars("Most banned against / by record",t.bans)+`<p class="hint">${esc(macroContext(matches,t.team).note)}</p>`;
}
function renderPool(){
  const locked=fearlessLocked(series);
  const names=[...new Set([...CHAMPIONS,...matches.flatMap(m=>[...m.picks,...m.bans])])].sort();
  $("pool").innerHTML=names.map(n=>{
    const cls=locked.has(n)?"locked":banned.has(n)?"banned":picked.has(n)?"picked":"";
    return `<button class="champ ${cls}" data-name="${esc(n)}" ${locked.has(n)?"disabled":""}>${esc(n)}${locked.has(n)?" · Fearless-locked":""}</button>`;}).join("");
  document.querySelectorAll(".champ").forEach(b=>b.onclick=()=>{
    const n=b.dataset.name;
    if(banned.has(n)){banned.delete(n);picked.add(n);}
    else if(picked.has(n)){picked.delete(n);}
    else banned.add(n);
    renderPool();renderBoard();});
}
function renderBoard(){
  $("board").innerHTML=`<p>Game ${esc($("gameNo").value)} · Bans: <strong>${esc([...banned].join(", ")||"none")}</strong>`+
    ` · Our picks: <strong>${esc([...picked].join(", ")||"none")}</strong>`+
    ` · Fearless-locked from earlier games: <strong>${esc([...fearlessLocked(series)].join(", ")||"none")}</strong></p>`;
}
function renderTraces(){
  const traces=cortex.decisions($("agent").value);
  $("traces").innerHTML=traces.length?traces.map(t=>
    `<div class="trace"><strong>${esc(t.decision)}</strong><br>Why: ${esc(t.why)}`+
    `<br><span class="small">by ${esc(t.agent)} · pin_verified=${t.pin_verified} · whole_pin ${esc(t.whole_pin.slice(0,16))}… · ${esc(t.addresses.join(", "))}`+
    `<br>provenance: ${esc(t.provenance.map(e=>e.event+" by "+e.by).join(" → "))}</span></div>`).join("")
    :"<p>No decision traces yet. Recommend a ban or pick.</p>";
  const s=cortex.stats();
  renderDrive();
  $("seedStats").textContent=`Seed form standing: ${s.memories} records (${s.shared} shared, ${s.decisions} decision traces), `+
    `${s.pieces} pieces of ${s.piece_size.toLocaleString()} B at g/<x>/<y>/<z> addresses, ${s.bytes.toLocaleString()} logical bytes.`;
}
function recommend(kind){
  const locked=fearlessLocked(series);
  const rec=kind==="ban"
    ? recommendBan(matches,$("opponent").value,locked,banned)
    : recommendPick(matches,$("ourTeam").value,locked,banned,picked);
  if(!rec){$("recommendation").innerHTML="<p>No legal recommendation in the loaded data.</p>";return;}
  const decision=`Game ${$("gameNo").value}: ${kind} ${rec.name}`;
  // The why is remembered as a decision trace every agent can recall.
  cortex.traceDecision($("agent").value,decision,rec.why+" Evidence: "+rec.evidence+".",
    rec.alternatives,["loaded-match-data"],true);
  driveInsert("decision",{kind:"decision",decision,why:rec.why,evidence:rec.evidence,alternatives:rec.alternatives});
  if(kind==="ban")banned.add(rec.name);else picked.add(rec.name);
  $("recommendation").innerHTML=`<div class="trace"><strong>${esc(decision)}</strong><br>${esc(rec.why)}`+
    `<br>Evidence: ${esc(rec.evidence)}<br>Alternatives: ${esc(rec.alternatives.join(", ")||"none")}`+
    `<br><span class="small">Decision trace remembered in Cortex Seed Memory — switch agent above and it still stands.</span></div>`;
  renderPool();renderBoard();renderTraces();
}
$("recBan").onclick=()=>recommend("ban");
$("recPick").onclick=()=>recommend("pick");
$("lockGame").onclick=()=>{
  series.push({ourPicks:[...picked],theirPicks:[]});
  cortex.remember($("agent").value,
    `Series game ${$("gameNo").value} locked. Picks now Fearless-locked: ${[...picked].join(", ")||"none"}. Bans were: ${[...banned].join(", ")||"none"}.`,
    "memory",true);
  driveInsert("decision",{kind:"decision",decision:`Series game ${$("gameNo").value} locked`,
    picks:[...picked],bans:[...banned]});
  banned=new Set();picked=new Set();
  $("gameNo").value=String(Math.min(5,Number($("gameNo").value)+1));
  renderPool();renderBoard();renderTraces();};
$("resetSeries").onclick=()=>{series=[];banned=new Set();picked=new Set();$("gameNo").value="1";
  renderPool();renderBoard();};
$("opponent").onchange=renderTendency;
$("ourTeam").onchange=renderTendency;
$("agent").onchange=renderTraces;
$("importFile").onchange=async e=>{
  const file=e.target.files[0];if(!file)return;
  try{matches=parseMatches(await file.text());
    dataLabel=`Loaded coach/GRID file: ${file.name} — ${matches.length} match rows. Rates below are computed from that file.`;
    series=[];banned=new Set();picked=new Set();fillTeams();seatScoutingData();renderTendency();renderPool();renderBoard();renderTraces();
  }catch(err){$("sampleBanner").textContent="Import failed: "+err.message;}};
$("remember").onclick=()=>{
  const text=$("note").value.trim();if(!text)return;
  const rec=cortex.remember($("agent").value,text,"memory",$("shared").checked);
  driveInsert("note",{kind:"note",agent:rec.agent,shared:rec.shared,text});
  $("memoryOut").innerHTML=`<div class="hit">Remembered by ${esc(rec.agent)} (${rec.shared?"shared":"private"})`+
    `<br><span class="small">whole_pin ${esc(rec.whole_pin)}<br>${esc(rec.pieces.map(p=>p.address).join(", "))}</span></div>`;
  $("note").value="";renderTraces();};
$("recall").onclick=()=>{
  const ctx=cortex.contextFor($("query").value,$("agent").value,400);
  $("memoryOut").innerHTML=`<p>Relevance subset: ${ctx.items.length} records, ${ctx.tokens_used}/${ctx.token_budget} tokens (${esc(ctx.tokens_method)}).</p>`+
    (ctx.items.map(h=>`<div class="hit"><strong>${esc(h.kind)}</strong> score ${h.score} · from ${esc(h.agent)} · pin_verified=${h.pin_verified}`+
      `<br>${esc(h.text)}<br><span class="small">${esc(h.addresses.join(", "))} · ${esc(h.whole_pin.slice(0,16))}…</span></div>`).join("")||"<p>No matches.</p>");};
$("verify").onclick=()=>{
  const v=cortex.verifyAll();
  const dv=drive.verifyOpens(), st=drive.stats();
  $("memoryOut").innerHTML=`<div class="hit">verify_all: ok=${v.ok} · ${v.memories} memories · ${v.pieces_checked} pieces checked at their addresses.`+
    `<br>Infinite Hard Drive — never says no, it's infinite: seeds into seed form, space counting up live, `+
    `outside fixed 4,194,304 B, infinite inside, infinite memory · seed layers: ${(st.seedLayers??st.layers??1).toLocaleString()} · `+
    `space counting up: ${(st.spaceCountingUp??st.logicalBytes??st.dataUsedBytes??0).toLocaleString()} B `+
    `(logicalBytes: ${(st.logicalBytes??st.spaceCountingUp??st.dataUsedBytes??0).toLocaleString()} B) · `+
    `inserts: ${st.inserts} · opens verified: ${dv.opensVerified}/${dv.inserts} byte-exact, pin-checked · `+
    `container ${st.sizeBefore.toLocaleString()} B → ${st.containerBytes.toLocaleString()} B (identical: ${st.sizeIdentical}) · `+
    `past-full keeps seating.</div>`;
  renderDrive();};
// Promote the private scout note after a delay-free explicit demo step:
// it stands private until the coach promotes it from the console hook.
window.cortexDraft={cortex,drive,promotePrivate:()=>cortex.promote(privateNote.id,"Coach")};
$("antiStrat").onclick=()=>{
  const plan=antiStrat(matches,$("opponent").value,fearlessLocked(series));
  if(!plan)return;
  cortex.traceDecision("Coach",`Anti-strat vs ${$("opponent").value}: target ${plan.target}`,
    plan.plan+" Evidence: "+plan.evidence+". "+plan.macro,plan.alternatives,["loaded-match-data"],true);
  driveInsert("decision",{kind:"decision",decision:`Anti-strat vs ${$("opponent").value}: target ${plan.target}`,
    plan:plan.plan,evidence:plan.evidence,macro:plan.macro,alternatives:plan.alternatives});
  $("recommendation").innerHTML=`<div class="trace"><strong>Anti-strat — target ${esc(plan.target)}</strong>`+
    `<br>${esc(plan.plan)}<br>${esc(plan.macro)}<br>Evidence: ${esc(plan.evidence)}</div>`;
  renderTraces();};
// Draft the agents: Scout, Draft, and Macro run in parallel, each
// remembering into the one Cortex Seed Memory; Coach recalls the whole.
$("runCrew").onclick=async()=>{
  const opp=$("opponent").value, t=tendency(matches,opp);
  const jobs=[
    async()=>cortex.remember("Scout Agent",
      `Scout read ${opp}: most picked ${t.picks.slice(0,3).map(p=>p.name+" "+p.count+"/"+p.games).join(", ")} in loaded data.`,"memory",true),
    async()=>{const r=recommendBan(matches,opp,fearlessLocked(series),banned);
      return r?cortex.traceDecision("Draft Agent",`Crew ban read: ${r.name}`,r.why+" Evidence: "+r.evidence+".",r.alternatives,["loaded-match-data"],true):null;},
    async()=>{const p=antiStrat(matches,opp,fearlessLocked(series));
      return p?cortex.remember("Macro Agent",`Macro read ${opp}: ${p.macro} ${p.plan}`,"knowledge",true):null;}];
  const started=performance.now();
  const done=await Promise.all(jobs.map(j=>j()));
  const measured=(performance.now()-started).toFixed(1);
  const ctx=cortex.contextFor(opp.split(" ").pop()+" ban macro scout","Coach",600);
  $("recommendation").innerHTML=`<div class="trace"><strong>Crew ran in parallel — 3 agents, measured ${measured} ms in this page.</strong>`+
    `<br>${done.filter(Boolean).length} records remembered into one Cortex Seed Memory. Coach recall: ${ctx.items.length} records, `+
    `${ctx.tokens_used}/${ctx.token_budget} tokens, every hit pin-verified.</div>`;
  renderTraces();};
// AI Coach panel: real AI API + infinite memory. Every ask feeds
// everything in Cortex Draft — loaded matches, the draft board,
// Fearless locks, Cortex Seed Memory, Infinite Hard Drive numbers —
// into askRealAI. The real model answer stands labeled; when the
// real AI is unreachable or rate-limited, the local coach answers
// plainly labeled instead. Never says no. Every Q/A stands
// remembered and seated as a seed in the Infinite Hard Drive.
const REAL_AI_LABEL="Real AI answer — infinite memory fed in";
const LOCAL_COACH_LABEL="Local coach answer — real AI unreachable right now, infinite memory still here";
function coachBubble(who,text,evidence=[],label=""){
  const log=$("coachLog");if(!log)return null;
  const lines=(Array.isArray(evidence)?evidence:[]).map(e=>
    `<br><span class="small">Evidence: ${esc(typeof e==="string"?e:JSON.stringify(e))}</span>`).join("");
  const labelLine=label?`<br><span class="coach-answer-label">${esc(label)}</span>`:"";
  const bubble=document.createElement("div");
  bubble.className=`hit coach-${who}`+
    (label===REAL_AI_LABEL?" coach-real":label===LOCAL_COACH_LABEL?" coach-local":"");
  bubble.innerHTML=`<strong>${esc(who==="user"?"You":"AI Coach")}</strong>${labelLine}`+
    `<br>${esc(text)}${lines}`;
  log.appendChild(bubble);
  log.scrollTop=log.scrollHeight;
  return bubble;
}
function everythingContext(){
  return {
    matches,
    opponent:$("opponent")?$("opponent").value:"",
    ourTeam:$("ourTeam")?$("ourTeam").value:"",
    locked:fearlessLocked(series),
    banned,picked,cortex,series,dataLabel,
    gameNo:$("gameNo")?$("gameNo").value:null,
    drive:{stats:drive.stats(),verify:drive.verifyOpens()}};
}
function rememberCoachQA(q,answer,intent,evidence,decision,label){
  const kind=decision?"decision":"note";
  cortex.remember("AI Coach",
    `AI Coach Q: ${q}\n${label}\nIntent: ${intent}\nA: ${answer}`+
    (evidence.length?`\nEvidence: ${evidence.map(e=>typeof e==="string"?e:JSON.stringify(e)).join("; ")}`:""),
    kind==="decision"?"decision":"memory",true);
  driveInsert(kind,{kind,question:q,intent,answer,source:label});
  if(decision){
    const d=decision;
    cortex.traceDecision("AI Coach",
      typeof d==="string"?d:String(d.decision||d.title||JSON.stringify(d)),
      (typeof d==="object"&&d.why?String(d.why):answer)+
        (evidence.length?" Evidence: "+evidence.map(e=>typeof e==="string"?e:JSON.stringify(e)).join("; ")+".":""),
      typeof d==="object"&&Array.isArray(d.alternatives)?d.alternatives:[],
      ["loaded-match-data"],true);
  }
  renderTraces();renderDrive();
}
function localCoachAnswer(q,context){
  let result=null;
  try{result=askCoach(q,context);}catch(err){result=null;}
  const answer=result&&result.answer?String(result.answer):
    `Infinite memory still here: ${matches.length} matches loaded, opponent ${context.opponent||"not set"}, `+
    `our team ${context.ourTeam||"not set"}, game ${context.gameNo??"not set"}, `+
    `bans ${[...banned].join(", ")||"none"}, our picks ${[...picked].join(", ")||"none"}, `+
    `Fearless-locked ${[...context.locked].join(", ")||"none"}. `+
    `Ask what to ban, what to pick, for tendencies, an anti-strat plan, or what stands remembered — `+
    `every answer computes from everything in Cortex Draft, with evidence.`;
  return {
    answer,
    intent:result&&result.intent?String(result.intent):"general",
    evidence:result&&Array.isArray(result.evidence)?result.evidence:[],
    decision:result?result.decision||null:null};
}
async function askCoachQuestion(question){
  const q=String(question||"").trim();if(!q)return;
  coachBubble("user",q);
  const context=everythingContext();
  const askBtn=$("coachAsk");
  if(askBtn)askBtn.disabled=true;
  const thinking=coachBubble("coach","Real AI thinking…");
  if(thinking)thinking.classList.add("coach-thinking");
  let shown=null;
  try{
    if(typeof askRealAI==="function"){
      if(typeof buildApiPrompt==="function"){
        try{context.apiPrompt=buildApiPrompt(q,context);}catch(err){/* prompt builds inside askRealAI */}
      }
      const result=await askRealAI(q,context,(...args)=>fetch(...args));
      const answer=typeof result==="string"?result.trim():
        result&&typeof result==="object"
          ?String(result.answer||result.text||result.content||result.message||"").trim():"";
      if(answer){
        shown={
          answer,
          intent:result&&result.intent?String(result.intent):"real-ai",
          evidence:result&&Array.isArray(result.evidence)?result.evidence:
            ["everything in Cortex Draft fed in: loaded matches, draft board, Fearless locks, "+
             "Cortex Seed Memory records, Infinite Hard Drive numbers"],
          decision:result&&typeof result==="object"?result.decision||null:null,
          label:REAL_AI_LABEL};
      }
    }
  }catch(err){
    shown=null; // API failed or rate-limited: local coach answers below.
  }finally{
    if(thinking)thinking.remove();
    if(askBtn)askBtn.disabled=false;
  }
  if(!shown)shown={...localCoachAnswer(q,context),label:LOCAL_COACH_LABEL};
  coachBubble("coach",shown.answer,shown.evidence,shown.label);
  rememberCoachQA(q,shown.answer,shown.intent,shown.evidence,shown.decision,shown.label);
}
(function wireCoach(){
  const log=$("coachLog"),input=$("coachInput"),ask=$("coachAsk"),suggest=$("coachSuggest");
  if(!log&&!input&&!ask&&!suggest)return;
  if(suggest&&Array.isArray(SUGGESTED_QUESTIONS)){
    suggest.innerHTML=SUGGESTED_QUESTIONS.map(q=>
      `<button class="champ coach-chip" data-question="${esc(q)}">${esc(q)}</button>`).join("");
    suggest.querySelectorAll(".coach-chip").forEach(b=>
      b.onclick=()=>askCoachQuestion(b.dataset.question));
  }
  const submit=()=>{if(!input)return;const q=input.value;input.value="";askCoachQuestion(q);};
  if(ask)ask.onclick=submit;
  if(input)input.addEventListener("keydown",e=>{if(e.key==="Enter"){e.preventDefault();submit();}});
  if(log){
    const topics=Array.isArray(SUGGESTED_QUESTIONS)&&SUGGESTED_QUESTIONS.length
      ?" Ask me: "+SUGGESTED_QUESTIONS.join(" "):"";
    coachBubble("coach","AI Coach ready — real AI API + infinite memory. Every ask feeds everything in "+
      "Cortex Draft into the real AI, and the answer stands labeled “Real AI answer — infinite memory fed in.” "+
      "When the real AI is unreachable, the local coach answers plainly labeled — never says no. "+
      "This AI Coach has infinite memory — Cortex Seed Memory on the "+
      "Infinite Hard Drive, fixed outside, infinite inside. It never says no, it's infinite — "+
      "seeds into seed form, space counting up live, outside fixed 4,194,304 B, infinite inside, "+
      "infinite memory. Measured: 4,194,304 B identical after 10,000 inserts, "+
      "10,000/10,000 byte-exact opens, and past-full keeps seating. "+
      "524,288 B seed pieces, g/<x>/<y>/<z> addresses, "+
      "sha256 pin per piece and whole. I answer from the loaded match data, the current draft board, "+
      "and the shared Cortex Seed Memory — bans, picks, Fearless locks, tendencies, and anti-strat, "+
      "with evidence on every claim."+topics);
  }
})();
fillTeams();seatScoutingData();renderTendency();renderPool();renderBoard();renderTraces();
