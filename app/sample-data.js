// SYNTHETIC SAMPLE DATA — invented teams, invented champion names,
// invented matches, generated deterministically below. These are NOT
// real player, team, or match statistics. Load GRID / coach data with
// the import control to scout real opponents.
export const SAMPLE_LABEL="SYNTHETIC SAMPLE — invented teams/champions/matches, not real statistics";
export const CHAMPIONS=["Vexal","Thornwick","Maris","Kovath","Selune","Brannok","Ilyra","Duskfen",
 "Ondine","Ravager-9","Petra","Hallow","Jinxer","Morvain","Tessell","Umbra","Kaelis","Fenwick","Sorrel","Vantage"];
const TEAMS=["Sample Alpha","Sample Bravo","Sample Charlie","Sample Delta"];
// Deterministic generator (mulberry32, fixed seed) so every load and
// every test sees the same synthetic sample.
function rng(seed){return()=>{seed|=0;seed=seed+0x6D2B79F5|0;let t=Math.imul(seed^seed>>>15,1|seed);
  t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296;};}
export function sampleMatches(){
  const rand=rng(20261218), matches=[];
  // Each synthetic team has a weighted comfort pool so tendencies repeat.
  const pools=TEAMS.map((_,i)=>CHAMPIONS.filter((__,j)=>(j+i)%3!==0));
  for(let i=0;i<48;i++){
    const ti=i%4, oi=(i+1+(i%3))%4, pool=pools[ti];
    const pick=()=>pool[Math.floor(Math.pow(rand(),1.6)*pool.length)];
    const picks=[...new Set(Array.from({length:9},pick))].slice(0,5);
    const bans=[...new Set(Array.from({length:8},()=>CHAMPIONS[Math.floor(rand()*CHAMPIONS.length)]))]
      .filter(c=>!picks.includes(c)).slice(0,5);
    matches.push({id:"synthetic-"+(i+1),team:TEAMS[ti],opponent:TEAMS[oi],game:(i%5)+1,
      side:i%2?"Red":"Blue",patch:"synthetic-1.0",picks,bans,result:rand()>0.45?"W":"L"});
  }
  return matches;
}
export const SAMPLE_TEAMS=TEAMS;
