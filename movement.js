/* Stocktake Guard v0.2 — local movement evidence replay; no stock writes. MIT. */
'use strict';
(function(root,factory){
 if(typeof module==='object'&&module.exports)module.exports=factory(require('./core.js'));
 else root.StocktakeReplay=factory(root.StocktakeGuard);
})(typeof globalThis!=='undefined'?globalThis:this,function(G){
 const STATES={
  blocked:{label:'Replay held',tone:'red'},
  unexplained:{label:'Unexplained drift',tone:'red'},
  'aligned-untimed':{label:'Ledger aligns · count timing unresolved',tone:'amber'},
  'no-events':{label:'No in-window movement rows',tone:'amber'},
  aligned:{label:'Arithmetic aligns',tone:'blue'}
 };
 const ORDER=['blocked','unexplained','aligned-untimed','no-events','aligned'];
 const KINDS=new Set(['receipt','shipment','return','adjustment','transfer']);
 const ID=/^[A-Za-z0-9][A-Za-z0-9_.:-]{0,159}$/;
 const fold=s=>s.normalize('NFKC').trim().toLowerCase();
 const keyOf=parts=>JSON.stringify(parts);
 const foldedKey=parts=>JSON.stringify(parts.map(fold));
 const itemLabel=(profile,parts)=>profile==='shopify'?parts.slice(0,-1).filter(Boolean).join(' / '):parts[0];
 const issue=(code,message)=>({code,message});
 function parseTimestamp(value){
  // Explicit offset plus a valid Gregorian date/time. No browser-local time,
  // rollover, leap-second guessing, -00:00 unknown offset, or implicit zone.
  if(typeof value!=='string')return null;
  const m=/^(\d{4})-(\d{2})-(\d{2})T(\d{2}):(\d{2}):(\d{2})(?:\.(\d{1,3}))?(Z|[+-]\d{2}:\d{2})$/.exec(value);
  if(!m)return null;
  const [,ys,mos,ds,hs,mis,ss,frac='',zone]=m,y=Number(ys),mo=Number(mos),d=Number(ds),h=Number(hs),mi=Number(mis),s=Number(ss);
  if(y<1900||y>2200||mo<1||mo>12||d<1||d>31||h>23||mi>59||s>59||zone==='-00:00')return null;
  const local=Date.UTC(y,mo-1,d,h,mi,s,Number(frac.padEnd(3,'0')||0)),check=new Date(local);
  if(check.getUTCFullYear()!==y||check.getUTCMonth()!==mo-1||check.getUTCDate()!==d)return null;
  let offset=0;if(zone!=='Z'){const oh=Number(zone.slice(1,3)),om=Number(zone.slice(4,6));if(oh>14||om>59||oh===14&&om!==0)return null;offset=(oh*60+om)*(zone[0]==='-'?-1:1)}
  const ms=local-offset*60000;
  return Number.isSafeInteger(ms)?ms:null;
 }
 function requireColumn(names,name,required=true){
  const i=names.indexOf(name);if(i<0&&required)throw new G.InputError('Movement log required column missing: '+name+'.');return i;
 }
 function signedDelta(raw){
  if(typeof raw!=='string'||!/^-(?:[1-9][0-9]*)$|^[1-9][0-9]*$/.test(raw))return null;
  const v=Number(raw);return Number.isSafeInteger(v)&&Math.abs(v)<=G.LIMIT.qty?v:null;
 }
 function classifyScope(e,before,after){
  // When either timestamp ties the snapshot timestamp, the snapshot's
  // transaction inclusivity is unknown. Never infer a before/after position.
  const a=e.effectiveMs,r=e.recordedMs;
  if(a===null||r===null)return 'held';
  if(a===before||a===after||r===before||r===after){e.issues.push(issue('snapshot-tie','Event effective/recorded time equals a snapshot boundary; inclusion order is unknown.'));return 'held'}
  if(a<before&&r<before)return 'outside-before';
  if(a>after&&r>after)return 'outside-after';
  if(r<a){e.issues.push(issue('recorded-before-effective','Recorded time precedes effective time in or across the window. A future-dated entry is not safely replayable.'));return 'held'}
  if(a<before&&r>before){e.issues.push(issue('backdated-baseline','Effective before baseline but recorded later. Baseline inclusion cannot be inferred.'));return 'held'}
  if(a<after&&r>after){e.issues.push(issue('late-record','Effective in/before the current window but recorded after the current snapshot.'));return 'held'}
  if(a>before&&a<after&&r>before&&r<after)return 'inside';
  e.issues.push(issue('cross-boundary','Effective and recorded times cross snapshot boundaries.'));return 'held';
 }
 function loadEvents(text,profile,before,after){
  const csv=G.parseCSV(text),keyIndexes=G.identityColumns(csv.names,profile);
  const indexes=Object.fromEntries(['event_id','effective_at','recorded_at','kind','delta'].map(n=>[n,requireColumn(csv.names,n)]));
  indexes.transfer_id=requireColumn(csv.names,'transfer_id',false);
  const events=[],unkeyed=[],ids=new Map(),transfers=new Map();
  for(const rec of csv.rows){
   const parts=keyIndexes.map(i=>rec.cells[i]);
   if(!G.validateIdentity(parts,profile)){unkeyed.push({line:rec.line,reason:'Missing or unsupported movement identity. Event may belong to any selected key.'});continue}
   const get=n=>indexes[n]>=0?rec.cells[indexes[n]]:'';
   const e={line:rec.line,parts,key:keyOf(parts),eventId:get('event_id'),kind:get('kind'),deltaRaw:get('delta'),effectiveAt:get('effective_at'),recordedAt:get('recorded_at'),transferId:get('transfer_id'),issues:[]};
   e.delta=signedDelta(e.deltaRaw);e.effectiveMs=parseTimestamp(e.effectiveAt);e.recordedMs=parseTimestamp(e.recordedAt);
   if(!ID.test(e.eventId))e.issues.push(issue('event-id','Event ID must be a unique short ASCII opaque row identifier.'));
   // A malformed whitespace/width alias still makes an otherwise valid ID
   // uncertain. Do not let a lookalike duplicate escape the group by failing
   // syntax validation on just one leg.
   if(ID.test(e.eventId.normalize('NFKC').trim())){const f=fold(e.eventId);if(!ids.has(f))ids.set(f,[]);ids.get(f).push(e)}
   if(parts.some(v=>v!==v.trim()))e.issues.push(issue('identity-space','Movement key has leading/trailing space.'));
   if(!KINDS.has(e.kind))e.issues.push(issue('kind','Only signed on-hand receipt, shipment, return, adjustment, or paired transfer rows are supported. Reservations, absolute set, and other bases are not interpreted.'));
   if(e.delta===null)e.issues.push(issue('delta','Movement must be a nonzero signed integer within the on-hand unit bound.'));
   else if((['receipt','return'].includes(e.kind)&&e.delta<0)||(e.kind==='shipment'&&e.delta>0))e.issues.push(issue('delta-sign','Receipt/return must be positive and shipment negative. Check the on-hand movement direction.'));
   if(e.effectiveMs===null||e.recordedMs===null)e.issues.push(issue('timestamp','Use valid ISO date/time with explicit known UTC offset for effective_at and recorded_at.'));
   e.scope=classifyScope(e,before,after);
   if(e.kind==='transfer'){
    if(!ID.test(e.transferId))e.issues.push(issue('transfer-id','Transfer requires a short opaque pair ID.'));
   }else if(e.transferId!=='')e.issues.push(issue('transfer-kind','transfer_id is valid only on a transfer leg.'));
   if(e.transferId&&ID.test(e.transferId.normalize('NFKC').trim())){const f=fold(e.transferId);if(!transfers.has(f))transfers.set(f,[]);transfers.get(f).push(e)}
   events.push(e);
  }
  for(const group of ids.values())if(group.length!==1)for(const e of group)e.issues.push(issue('duplicate-event','Event ID is repeated or case/Unicode-lookalike. No duplicate is silently summed or deduplicated.'));
  for(const legs of transfers.values()){
   const [a,b]=legs;
   const ok=legs.length===2&&a.kind==='transfer'&&b.kind==='transfer'&&a.transferId===b.transferId&&a.key!==b.key&&
    keyOf(a.parts.slice(0,-1))===keyOf(b.parts.slice(0,-1))&&a.delta!==null&&b.delta!==null&&a.delta===-b.delta&&
    a.effectiveMs!==null&&b.effectiveMs===a.effectiveMs&&a.scope===b.scope&&a.scope!=='held'&&
    a.issues.length===0&&b.issues.length===0;
   if(!ok)for(const e of legs)e.issues.push(issue('transfer-pair','Transfer must contain exactly two distinct-location legs for the same exact item, opposite equal deltas, equal effective instant, and compatible snapshot scope. Missing, malformed, non-atomic, or ambiguous pairs are held.'));
  }
  return {events,unkeyed,sourceRows:csv.rows.length};
 }
 function replay(inputs,profile,movementText,{baselineAt,currentAt}={}){
  const before=parseTimestamp(baselineAt),after=parseTimestamp(currentAt);
  if(before===null||after===null||before>=after)throw new G.InputError('Supply valid known-offset before/current snapshot times in chronological order.');
  const base=G.compile(inputs,profile),counts=G.load(inputs.count,profile,'count'),log=loadEvents(movementText,profile,before,after);
  const byKey=new Map(base.rows.map(row=>[keyOf(row.parts),{parts:row.parts,base:row,events:[]}]));
  for(const e of log.events){if(!byKey.has(e.key))byKey.set(e.key,{parts:e.parts,base:null,events:[]});byKey.get(e.key).events.push(e)}
  const look=new Map();
  for(const [key,v] of byKey){const f=foldedKey(v.parts);if(!look.has(f))look.set(f,[]);look.get(f).push(key)}
  // If a transfer leg's identity is ambiguous in this snapshot collection,
  // its counterpart is also held; pairing alone is not sufficient evidence.
  for(const [,v] of byKey)if(look.get(foldedKey(v.parts)).length>1)for(const e of v.events)e.issues.push(issue('key-lookalike','Movement key resembles a distinct snapshot or movement key; exact keys were not merged.'));
  const paired=new Map();
  for(const e of log.events)if(e.kind==='transfer'&&e.transferId){const f=fold(e.transferId);if(!paired.has(f))paired.set(f,[]);paired.get(f).push(e)}
  const usableBase=r=>r&&!['identity','invalid','missing','unstocked'].includes(r.state)&&r.baseline?.kind==='number'&&r.current?.kind==='number';
  for(const legs of paired.values())if(legs.some(e=>e.issues.length||!usableBase(byKey.get(e.key)?.base)))for(const e of legs)
    if(!e.issues.some(x=>x.code==='transfer-counterpart'))e.issues.push(issue('transfer-counterpart','A transfer counterpart is unverified, lacks a matching snapshot identity, or requires review.'));
  const globalCoverage=base.complete&&log.unkeyed.length===0;
  const rows=[];
  for(const [key,v] of byKey){
   const orig=v.base,b=orig?.baseline?.kind==='number'?orig.baseline.value:null,c=orig?.count?.kind==='number'?orig.count.value:null,n=orig?.current?.kind==='number'?orig.current.value:null;
   const countRows=counts.byKey.get(key)||[],rawCountTime=countRows.length===1?countRows[0].countAtRaw:null,countMs=parseTimestamp(rawCountTime);
   const notes=[];
   if(!globalCoverage)notes.push(issue('source-coverage','At least one snapshot or movement record had no usable key. Replay is held for all keys because missing evidence cannot be attributed.'));
   if(!orig)notes.push(issue('movement-only','Movement key has no matching row in the three snapshots.'));
   else if(['identity','invalid','missing','unstocked'].includes(orig.state)||b===null||n===null)
    notes.push(issue('snapshot-uncertain','Original comparison has an unverified identity, nonnumeric/missing ledger, or invalid quantity.'));
   if(look.get(foldedKey(v.parts)).length>1)notes.push(issue('identity-lookalike','Distinct keys resemble each other after normalization; not merged.'));
   const problematic=v.events.filter(e=>e.issues.length||e.scope==='held');
   if(problematic.length)notes.push(issue('movement-uncertain',problematic.length+' movement row(s) have unresolved evidence issues.'));
   const eligible=v.events.filter(e=>e.scope==='inside'&&!e.issues.length);
   const ignored=v.events.filter(e=>e.scope.startsWith('outside')&&!e.issues.length);
   let state='blocked',net=null,replayed=null,residual=null,preCountNet=null,postCountNet=null,expectedAtCount=null,timedVariance=null;
   if(!notes.length){
    net=eligible.reduce((s,e)=>s+e.delta,0);replayed=b+net;residual=n-replayed;
    if(residual!==0){state='unexplained';notes.push(issue('residual','Supplied in-window movement deltas do not reproduce the current ledger. Count-time arithmetic is withheld.'))}
    else if(!eligible.length){state='no-events';notes.push(issue('no-movements','No eligible in-window movement rows were supplied. Equal ledger quantities do not establish absence of movement.'))}
    else if(c===null||countMs===null||countMs<before||countMs>after||eligible.some(e=>e.effectiveMs===countMs||e.recordedMs===countMs||(e.effectiveMs<countMs&&e.recordedMs>countMs))){
     state='aligned-untimed';notes.push(issue('count-time','Ledger arithmetic agrees, but the exact count time is missing, invalid, out of window, tied with a movement, or crossed by a delayed recording. Count-time variance is withheld.'));
    }else{
     state='aligned';preCountNet=eligible.filter(e=>e.effectiveMs<countMs).reduce((s,e)=>s+e.delta,0);
     postCountNet=net-preCountNet;expectedAtCount=b+preCountNet;timedVariance=c-expectedAtCount;
     notes.push(issue('arithmetic-only','Supplied deltas reproduce the ledger. This is arithmetic consistency, not verified movement completeness or authorization to adjust stock.'));
    }
   }
   const eventRows=v.events.map(e=>({line:e.line,eventId:e.eventId,kind:e.kind,delta:e.delta,deltaRaw:e.deltaRaw,effectiveAt:e.effectiveAt,recordedAt:e.recordedAt,transferId:e.transferId,scope:e.issues.length?'held':e.scope,issues:e.issues,effectiveMs:e.effectiveMs}))
      .sort((a,b)=>(a.effectiveMs??Infinity)-(b.effectiveMs??Infinity)||a.line-b.line).map(({effectiveMs,...e})=>e);
   rows.push({parts:v.parts,item:itemLabel(profile,v.parts),location:v.parts.at(-1),baseState:orig?.state??null,state,
    baseline:b,physicalCount:c,current:n,countAt:rawCountTime,net,replayed,residual,preCountNet,postCountNet,expectedAtCount,timedVariance,
    eligibleEvents:eligible.length,outsideEvents:ignored.length,notes,events:eventRows,
    sourceLines:orig?Object.fromEntries(G.SOURCES.map(role=>[role,orig.sourceRows[role].map(x=>x.line)])):null});
  }
  rows.sort((a,b)=>ORDER.indexOf(a.state)-ORDER.indexOf(b.state)||a.location.localeCompare(b.location,'en')||a.item.localeCompare(b.item,'en'));
  const stats=Object.fromEntries(ORDER.map(s=>[s,0]));for(const row of rows)stats[row.state]++;
  return {schemaVersion:1,kind:'movement-evidence-review',profile,scope:'Observed signed on-hand delta replay only. No stock adjustment, completeness proof, or store import.',
   baselineAt,currentAt,identityCoverage:globalCoverage,unkeyedMovementRows:log.unkeyed,unkeyedSnapshotRows:base.unkeyedTotal,eventSourceRows:log.sourceRows,
   stats,rows};
 }
 return {STATES,ORDER,parseTimestamp,loadEvents,replay};
});
