// Measured bench. Method: performance.now() around each phase, one run,
// corpus stated in output. Times move with machine and load.
import {CortexSeedMemory} from "./app/cortex.js";
import {tendency,recommendBan} from "./app/draft.js";
import {sampleMatches} from "./app/sample-data.js";
import {FixedDrive} from "./app/drive.js";
const ms=f=>{const s=performance.now();const r=f();return[performance.now()-s,r];};
const matches=sampleMatches();
let [tTend]=ms(()=>{for(let i=0;i<1000;i++)tendency(matches,"Sample Bravo");});
let [tRec]=ms(()=>{for(let i=0;i<1000;i++)recommendBan(matches,"Sample Bravo",new Set(),new Set());});
const c=new CortexSeedMemory();
let [tPut]=ms(()=>{for(let i=0;i<2000;i++)
  c.remember("Scout Agent",`draft note ${i} ban pick fearless evidence sample game ${i%5}`,i%7?"memory":"decision",i%3!==0);});
let [tRecall,hits]=ms(()=>c.recall("draft ban fearless","Coach",5));
let [tVerify,v]=ms(()=>c.verifyAll());
// Infinite Hard Drive bench: 10,000 scouting records (the 48 synthetic
// matches cycled with fresh ids, stored as the app stores them) into
// the fixed 4,194,304 B container; every open byte-compared.
const drive=new FixedDrive();
const sizeBefore=drive.byteSize;
const scout=i=>({kind:"match",seq:i,...matches[i%matches.length],id:`scout-${i}`});
const expected=Array.from({length:10000},(_,i)=>
  new TextEncoder().encode(JSON.stringify(scout(i))));
const totalRecordBytes=expected.reduce((a,b)=>a+b.length,0);
let [tInsert,accepted]=ms(()=>{let ok=0;
  for(let i=0;i<10000;i++)if(drive.insert(scout(i),"match").ok)ok++;return ok;});
let [tOpen,exact]=ms(()=>{let ok=0;
  for(let i=0;i<10000;i++){const o=drive.open(i);
    if(o.ok&&o.bytes.length===expected[i].length&&
       o.bytes.every((b,j)=>b===expected[i][j]))ok++;}return ok;});
const overflow=drive.insert(new Uint8Array(drive.freeBytes+1).fill(0x41),"match");
const victimOffset=drive.view.getUint32(16+5000*48,true);
drive.container[victimOffset]^=0xff;
const flipped=drive.open(5000);
drive.container[victimOffset]^=0xff;
const restored=drive.open(5000);
console.log(JSON.stringify({corpus:{synthetic_matches:matches.length,memories:2000},
  tendency_1000_ms:+tTend.toFixed(3),recommend_ban_1000_ms:+tRec.toFixed(3),
  remember_2000_ms:+tPut.toFixed(3),recall_ms:+tRecall.toFixed(3),recall_hits:hits.length,
  verify_ms:+tVerify.toFixed(3),verify_ok:v.ok,pieces_checked:v.pieces_checked,
  stats:c.stats(),
  infinite_hard_drive:{container_bytes_before:sizeBefore,
    container_bytes_after:drive.byteSize,
    size_identical:sizeBefore===drive.byteSize,
    inserts:accepted,record_bytes_total:totalRecordBytes,
    data_used_bytes:drive.stats().dataUsedBytes,
    free_bytes:drive.freeBytes,
    insert_10000_ms:+tInsert.toFixed(3),
    opens_byte_exact:exact,open_10000_ms:+tOpen.toFixed(3),
    never_says_no:overflow.ok,past_full_seated:overflow.ok,seed_layers:drive.stats().seedLayers,space_counting_up:drive.stats().spaceCountingUp,
    count_after_past_full:drive.stats().inserts,
    flipped_byte_detected:!flipped.ok,flipped_error:flipped.error,
    restored_opens:restored.ok}},null,2));
