// Cortex Seed Memory — JS port. Digital Ink — Terrell Sessions.
// Seed = Infinite Hard Drive format: 524,288 B pieces, computed
// g/<x>/<y>/<z> addresses, sha256 pin per piece and per whole,
// location checked by location. No keys stand in this code.
export const PIECE_SIZE = 524288;
export function addressFor(n){return `g/${n%256}/${Math.floor(n/256)%256}/${Math.floor(n/65536)}`;}
// Compact synchronous SHA-256 (FIPS 180-4), UTF-8 / byte input.
export function sha256(input){
  const bytes = typeof input==="string" ? new TextEncoder().encode(input) : input;
  const K=[0x428a2f98,0x71374491,0xb5c0fbcf,0xe9b5dba5,0x3956c25b,0x59f111f1,0x923f82a4,0xab1c5ed5,0xd807aa98,0x12835b01,0x243185be,0x550c7dc3,0x72be5d74,0x80deb1fe,0x9bdc06a7,0xc19bf174,0xe49b69c1,0xefbe4786,0x0fc19dc6,0x240ca1cc,0x2de92c6f,0x4a7484aa,0x5cb0a9dc,0x76f988da,0x983e5152,0xa831c66d,0xb00327c8,0xbf597fc7,0xc6e00bf3,0xd5a79147,0x06ca6351,0x14292967,0x27b70a85,0x2e1b2138,0x4d2c6dfc,0x53380d13,0x650a7354,0x766a0abb,0x81c2c92e,0x92722c85,0xa2bfe8a1,0xa81a664b,0xc24b8b70,0xc76c51a3,0xd192e819,0xd6990624,0xf40e3585,0x106aa070,0x19a4c116,0x1e376c08,0x2748774c,0x34b0bcb5,0x391c0cb3,0x4ed8aa4a,0x5b9cca4f,0x682e6ff3,0x748f82ee,0x78a5636f,0x84c87814,0x8cc70208,0x90befffa,0xa4506ceb,0xbef9a3f7,0xc67178f2];
  let h=[0x6a09e667,0xbb67ae85,0x3c6ef372,0xa54ff53a,0x510e527f,0x9b05688c,0x1f83d9ab,0x5be0cd19];
  const bitLen=bytes.length*8, padded=new Uint8Array(Math.ceil((bytes.length+9)/64)*64);
  padded.set(bytes); padded[bytes.length]=0x80;
  const dv=new DataView(padded.buffer); dv.setUint32(padded.length-4,bitLen>>>0); dv.setUint32(padded.length-8,Math.floor(bitLen/4294967296));
  const w=new Uint32Array(64), rr=(x,n)=>(x>>>n)|(x<<(32-n));
  for(let off=0;off<padded.length;off+=64){
    for(let i=0;i<16;i++)w[i]=dv.getUint32(off+i*4);
    for(let i=16;i<64;i++){const s0=rr(w[i-15],7)^rr(w[i-15],18)^(w[i-15]>>>3),s1=rr(w[i-2],17)^rr(w[i-2],19)^(w[i-2]>>>10);w[i]=(w[i-16]+s0+w[i-7]+s1)>>>0;}
    let[a,b,c,d,e,f,g,hh]=h;
    for(let i=0;i<64;i++){const S1=rr(e,6)^rr(e,11)^rr(e,25),ch=(e&f)^(~e&g),t1=(hh+S1+ch+K[i]+w[i])>>>0,S0=rr(a,2)^rr(a,13)^rr(a,22),mj=(a&b)^(a&c)^(b&c),t2=(S0+mj)>>>0;hh=g;g=f;f=e;e=(d+t1)>>>0;d=c;c=b;b=a;a=(t1+t2)>>>0;}
    h=[(h[0]+a)>>>0,(h[1]+b)>>>0,(h[2]+c)>>>0,(h[3]+d)>>>0,(h[4]+e)>>>0,(h[5]+f)>>>0,(h[6]+g)>>>0,(h[7]+hh)>>>0];
  }
  return h.map(x=>x.toString(16).padStart(8,"0")).join("");
}
const words=t=>(String(t).toLowerCase().match(/[a-z0-9]+/g)||[]);
let seq=0;
export class CortexSeedMemory{
  constructor(){this.records=new Map();this.pieces=new Map();this.next=0;}
  remember(agent,text,kind="memory",shared=true){
    const data=new TextEncoder().encode(text), chunks=[];
    for(let i=0;i<data.length;i+=PIECE_SIZE)chunks.push(data.slice(i,i+PIECE_SIZE));
    if(!chunks.length)chunks.push(new Uint8Array(0));
    const pieces=chunks.map(chunk=>{const n=this.next++,address=addressFor(n);
      this.pieces.set(address,chunk);return{n,address,pin:sha256(chunk),size:chunk.length};});
    const rec={id:"m"+(++seq)+"-"+sha256(text+agent+seq).slice(0,12),agent,kind,shared:!!shared,
      created_at:new Date().toISOString(),promoted_at:null,promoted_by:null,approved_by:null,approved_at:null,
      use_count:0,success_count:0,failure_count:0,outcome_score:0,bytes:data.length,
      whole_pin:sha256(data),pieces,
      provenance:[{event:"put",by:agent,at:new Date().toISOString(),detail:`kind=${kind} shared=${!!shared} bytes=${data.length}`}]};
    this.records.set(rec.id,rec);return structuredClone(rec);
  }
  _read(rec){const parts=[];
    for(const p of rec.pieces){const d=this.pieces.get(p.address);
      if(!d||d.length!==p.size||sha256(d)!==p.pin)return null;parts.push(d);}
    const whole=new Uint8Array(parts.reduce((s,p)=>s+p.length,0));let o=0;
    for(const p of parts){whole.set(p,o);o+=p.length;}
    return sha256(whole)===rec.whole_pin?new TextDecoder().decode(whole):null;}
  _visible(rec,agent){return rec.shared||rec.agent===agent;}
  recall(query,agent=null,limit=5){
    const q=new Set(words(query));if(!q.size)return[];
    const hits=[];
    for(const rec of this.records.values()){
      if(agent===null?!rec.shared:!this._visible(rec,agent))continue;
      const text=this._read(rec);if(text===null)continue;
      const tw=new Set(words(text));
      const overlap=[...q].filter(w=>tw.has(w));if(!overlap.length)continue;
      const base=overlap.length/q.size;
      const score=base+Math.min(rec.success_count,10)*0.01+Math.max(-0.2,Math.min(0.2,rec.outcome_score*0.04));
      hits.push({id:rec.id,text,score:+score.toFixed(4),matched_words:overlap,agent:rec.agent,kind:rec.kind,
        shared:rec.shared,created_at:rec.created_at,whole_pin:rec.whole_pin,
        addresses:rec.pieces.map(p=>p.address),pin_verified:true,provenance:structuredClone(rec.provenance)});
    }
    hits.sort((a,b)=>b.score-a.score||a.created_at.localeCompare(b.created_at));
    const out=hits.slice(0,limit);
    for(const hit of out)this.records.get(hit.id).use_count++;
    return out;
  }
  promote(id,agent=null){const rec=this.records.get(id);if(!rec)return null;
    if(!rec.shared){rec.shared=true;rec.promoted_at=new Date().toISOString();rec.promoted_by=agent||rec.agent;
      rec.provenance.push({event:"promote",by:rec.promoted_by,at:rec.promoted_at,detail:"private to shared"});}
    return structuredClone(rec);}
  approve(id,approver){const rec=this.records.get(id);if(!rec)return null;
    rec.approved_by=approver;rec.approved_at=new Date().toISOString();
    rec.provenance.push({event:"approve",by:approver,at:rec.approved_at,detail:`shared=${rec.shared}`});
    return structuredClone(rec);}
  learnFromOutcome(id,worked){const rec=this.records.get(id);if(!rec)return null;
    if(worked){rec.success_count++;rec.outcome_score++;}else{rec.failure_count++;rec.outcome_score--;}
    rec.provenance.push({event:"outcome",by:rec.agent,at:new Date().toISOString(),detail:`worked=${!!worked}`});
    return structuredClone(rec);}
  traceDecision(agent,decision,why,alternatives=[],based_on=[],shared=true){
    return this.remember(agent,JSON.stringify({decision,why,alternatives,based_on},null,2),"decision",shared);}
  decisions(agent=null){const out=[];
    for(const rec of this.records.values()){if(rec.kind!=="decision")continue;
      if(agent===null?!rec.shared:!this._visible(rec,agent))continue;
      const text=this._read(rec);if(text===null)continue;
      out.push({id:rec.id,agent:rec.agent,...JSON.parse(text),whole_pin:rec.whole_pin,pin_verified:true,
        addresses:rec.pieces.map(p=>p.address),provenance:structuredClone(rec.provenance)});}
    return out;}
  contextFor(query,agent,tokenBudget=400){
    const items=[];let used=0;
    for(const hit of this.recall(query,agent,10)){
      const tokens=Math.ceil(hit.text.split(/\s+/).filter(Boolean).length*1.33);
      if(used+tokens>tokenBudget)continue;used+=tokens;items.push({...hit,tokens});}
    return{query,agent,token_budget:tokenBudget,tokens_used:used,
      tokens_method:"ceil(words * 1.33) per item, words by whitespace split",items};}
  verifyAll(){let checked=0;const failures=[];
    for(const rec of this.records.values()){for(const p of rec.pieces){checked++;
      const d=this.pieces.get(p.address);
      if(!d||sha256(d)!==p.pin)failures.push({id:rec.id,address:p.address});}
      if(this._read(rec)===null&&!failures.some(f=>f.id===rec.id))failures.push({id:rec.id,address:null});}
    return{memories:this.records.size,pieces_checked:checked,ok:!failures.length,failures};}
  stats(){return{memories:this.records.size,pieces:this.pieces.size,piece_size:PIECE_SIZE,
    bytes:[...this.records.values()].reduce((s,r)=>s+r.bytes,0),
    shared:[...this.records.values()].filter(r=>r.shared).length,
    decisions:[...this.records.values()].filter(r=>r.kind==="decision").length};}
}
