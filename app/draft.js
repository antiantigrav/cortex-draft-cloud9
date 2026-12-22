// Draft + tendency engine. Pure functions, tested in tests/.
// Data shape (GRID export or coach CSV converted to this shape):
// {id, team, opponent, game, side, picks:[names], bans:[names], result:"W"|"L", patch}
export function tendency(matches, team){
  const rows=matches.filter(m=>m.team===team), n=rows.length;
  const count=(key)=>{const c=new Map();
    for(const m of rows)for(const name of m[key]||[])c.set(name,(c.get(name)||0)+1);
    return [...c.entries()].map(([name,count])=>({name,count,games:n,
      rate:n?+(count/n).toFixed(4):0})).sort((a,b)=>b.count-a.count||a.name.localeCompare(b.name));};
  const wins=rows.filter(m=>m.result==="W").length;
  return{team,games:n,wins,win_rate:n?+(wins/n).toFixed(4):0,picks:count("picks"),bans:count("bans")};
}
// Fearless Draft: a champion picked in an earlier game of the series
// cannot be picked again in a later game (either team, per series rules
// as configured by the league; this tool locks picks from both sides).
export function fearlessLocked(seriesGames){
  const locked=new Set();
  for(const g of seriesGames)for(const name of [...(g.ourPicks||[]),...(g.theirPicks||[])])locked.add(name);
  return locked;
}
export function recommendBan(matches, opponent, locked=new Set(), banned=new Set()){
  const t=tendency(matches,opponent);
  const candidates=t.picks.filter(p=>!locked.has(p.name)&&!banned.has(p.name));
  if(!candidates.length)return null;
  const top=candidates[0];
  return{name:top.name,evidence:`${top.count}/${top.games} games picked (${Math.round(top.rate*100)}%) in the loaded sample`,
    games:top.games,count:top.count,rate:top.rate,
    why:`${opponent} picked ${top.name} in ${top.count} of ${top.games} loaded games. `+
        `Banning it removes their most repeated pick that is still legal under Fearless lock and current bans.`,
    alternatives:candidates.slice(1,4).map(c=>`${c.name} (${c.count}/${c.games})`)};
}
export function recommendPick(matches, ourTeam, locked=new Set(), banned=new Set(), picked=new Set()){
  const t=tendency(matches,ourTeam);
  const candidates=t.picks.filter(p=>!locked.has(p.name)&&!banned.has(p.name)&&!picked.has(p.name));
  if(!candidates.length)return null;
  const top=candidates[0];
  return{name:top.name,evidence:`${top.count}/${top.games} games picked (${Math.round(top.rate*100)}%) in the loaded sample`,
    games:top.games,count:top.count,rate:top.rate,
    why:`${ourTeam} picked ${top.name} in ${top.count} of ${top.games} loaded games and it is still legal `+
        `under Fearless lock, current bans, and current picks.`,
    alternatives:candidates.slice(1,4).map(c=>`${c.name} (${c.count}/${c.games})`)};
}
export function parseMatches(text){
  const trimmed=text.trim();
  if(trimmed.startsWith("[")||trimmed.startsWith("{")){
    const data=JSON.parse(trimmed), rows=Array.isArray(data)?data:data.matches;
    if(!Array.isArray(rows))throw new Error("JSON must be an array or {matches:[...]}");
    return rows.map(normalize);
  }
  const lines=trimmed.split(/\r?\n/).filter(Boolean);
  const head=lines[0].split(",").map(s=>s.trim().toLowerCase());
  return lines.slice(1).map(line=>{
    const cells=line.split(",").map(s=>s.trim()), row={};
    head.forEach((h,i)=>row[h]=cells[i]||"");
    row.picks=(row.picks||"").split(";").map(s=>s.trim()).filter(Boolean);
    row.bans=(row.bans||"").split(";").map(s=>s.trim()).filter(Boolean);
    return normalize(row);});
}
function normalize(m){
  return{id:String(m.id||""),team:String(m.team||""),opponent:String(m.opponent||""),
    game:Number(m.game||1),side:String(m.side||""),patch:String(m.patch||""),
    picks:Array.isArray(m.picks)?m.picks.map(String):[],
    bans:Array.isArray(m.bans)?m.bans.map(String):[],
    result:String(m.result||"").toUpperCase()==="W"?"W":"L"};
}
// Anti-strat: answer the opponent's most repeated pick with a ban plan
// plus the macro note a coach acts on. Evidence rides on every line.
export function antiStrat(matches, opponent, locked=new Set()){
  const rec=recommendBan(matches,opponent,locked,new Set());
  if(!rec)return null;
  const t=tendency(matches,opponent);
  return{target:rec.name,evidence:rec.evidence,
    plan:`Ban ${rec.name} early. If it slips through, play away from its lane until first objective setup, `+
      `and trade the opposite side — the repeat pick is where ${opponent} rehearses its early macro.`,
    macro:`${opponent}: ${t.games} loaded games, ${t.wins} wins (${Math.round(t.win_rate*100)}%). `+
      `Most banned in their records: ${t.bans.slice(0,3).map(b=>`${b.name} ${b.count}/${b.games}`).join(", ")||"none"}.`,
    alternatives:rec.alternatives};
}
// Macro context: side split + early objective read from loaded rows.
export function macroContext(matches, team){
  const rows=matches.filter(m=>m.team===team);
  const side=s=>{const r=rows.filter(m=>m.side===s);
    return{games:r.length,wins:r.filter(m=>m.result==="W").length};};
  const blue=side("Blue"), red=side("Red");
  const patches=[...new Set(rows.map(m=>m.patch).filter(Boolean))];
  return{team,games:rows.length,blue,red,patches,
    note:`${team} loaded record: Blue ${blue.wins}/${blue.games} wins, Red ${red.wins}/${red.games} wins`+
      (patches.length?`, patches ${patches.join(", ")}`:"")+
      `. Plan first objective setup around the side they repeat picks on; confirm against GRID rows when loaded.`};
}
