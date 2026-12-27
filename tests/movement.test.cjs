'use strict';
const {test}=require('node:test'), assert=require('node:assert/strict');
const G=require('../core.js'), M=require('../movement.js');
const B='2026-01-15T10:00:00Z',C='2026-01-15T10:05:00Z',N='2026-01-15T10:10:00Z';
const ts=t=>'2026-01-15T'+t+':00Z', opts={baselineAt:B,currentAt:N};
const ledger=rows=>'sku,location,on_hand\n'+rows.join('\n')+'\n';
const counted=rows=>'sku,location,counted,count_at\n'+rows.join('\n')+'\n';
const log=rows=>'event_id,sku,location,effective_at,recorded_at,kind,delta,transfer_id\n'+rows.join('\n')+'\n';
const event=(id,sku,loc,eff,rec,kind,d,pair='')=>[id,sku,loc,ts(eff),ts(rec),kind,d,pair].join(',');
const inputs=(b,c,n)=>({baseline:ledger(b),count:counted(c),current:ledger(n)});
const single=(before=10,actual=8,after=7,at=C)=>inputs(['a,North,'+before],['a,North,'+actual+','+at],['a,North,'+after]);
const replay=(i,events)=>M.replay(i,'generic',log(events),opts);
const by=(r,sku,loc='North')=>r.rows.find(x=>x.parts[0]===sku&&x.location===loc);
test('strict known-offset timestamps, equivalent instants and rejection of rollover/unknown zones',()=>{
 assert.equal(M.parseTimestamp('2026-01-15T12:00:00+02:00'),M.parseTimestamp(B));
 assert.equal(M.parseTimestamp('2024-02-29T23:59:59.123Z'),Date.parse('2024-02-29T23:59:59.123Z'));
 for(const v of ['2026-02-29T10:00:00Z','2026-01-32T10:00:00Z','2026-01-15T10:00:00','2026-01-15T24:00:00Z','2026-01-15T10:00:60Z','2026-01-15T10:00:00-00:00','2026-01-15T10:00:00+14:01','2026-01-15T10:00:00+25:00'])assert.equal(M.parseTimestamp(v),null,v);
 assert.throws(()=>M.replay(single(),'generic',log([]),{baselineAt:N,currentAt:B}),/chronological/);
});
test('effective before and after count reconstruct 10→8→7; original conflict is preserved',()=>{
 const i=single(),r=by(replay(i,[event('x','a','North','10:02','10:02','shipment',-2),event('y','a','North','10:08','10:08','shipment',-1)]),'a');
 assert.equal(G.compile(i).rows[0].state,'conflict');assert.equal(r.baseState,'conflict');assert.equal(r.state,'aligned');
 assert.deepEqual([r.net,r.replayed,r.residual,r.preCountNet,r.postCountNet,r.expectedAtCount,r.timedVariance],[-3,7,0,-2,-1,8,0]);
 assert.deepEqual(r.events.map(e=>e.line),[2,3]);assert.equal('adjustment' in r,false);
});
test('nonzero replay residual withholds count-time inference even when timestamp known',()=>{
 const r=by(replay(single(),[event('x','a','North','10:03','10:03','shipment',-1)]),'a');
 assert.equal(r.state,'unexplained');assert.equal(r.replayed,9);assert.equal(r.residual,-2);
 assert.equal(r.expectedAtCount,null);assert.equal(r.timedVariance,null);
});
test('empty log is not proof of no movement; drift with no rows is unexplained',()=>{
 let r=by(replay(single(10,10,10),[]),'a');assert.equal(r.state,'no-events');assert.equal(r.residual,0);assert.equal(r.timedVariance,null);
 r=by(replay(single(),[]),'a');assert.equal(r.state,'unexplained');assert.equal(r.residual,-3);
});
test('header-only log with actual explicit zero remains zero, not absent or proof',()=>{
 const r=by(replay(single(0,0,0),[]),'a');assert.equal(r.baseline,0);assert.equal(r.physicalCount,0);assert.equal(r.state,'no-events');
});
test('duplicate event IDs including case collisions hold affected keys, never dedup',()=>{
 const i=inputs(['a,North,10','a,South,5'],['a,North,8,'+C,'a,South,5,'+C],['a,North,7','a,South,6']);
 const r=replay(i,[event('x','a','North','10:02','10:02','shipment',-3),event('X','a','South','10:02','10:02','receipt',1)]);
 for(const row of r.rows){assert.equal(row.state,'blocked');assert.equal(row.net,null);assert.ok(row.events[0].issues.some(i=>i.code==='duplicate-event'))}
});
test('atomic transfer requires two equal opposite legs on distinct locations, same item/effective instant',()=>{
 const i=inputs(['a,North,8','a,South,2'],['a,North,6,'+C,'a,South,4,'+C],['a,North,6','a,South,4']);
 const x=event('ta','a','North','10:03','10:03','transfer',-2,'pair'),y=event('tb','a','South','10:03','10:03','transfer',2,'pair');
 const good=replay(i,[x,y]);assert.equal(by(good,'a','North').net,-2);assert.equal(by(good,'a','South').net,2);assert.equal(good.stats.aligned,2);
 for(const invalid of [[x],[x,event('tb','a','South','10:03','10:03','transfer',3,'pair')],[x,event('tb','a','South','10:04','10:04','transfer',2,'pair')],[x,event('tb','b','South','10:03','10:03','transfer',2,'pair')]]){
   const bad=replay(i,invalid);assert.equal(by(bad,'a','North').state,'blocked');assert.equal(by(bad,'a','North').net,null);assert.ok(by(bad,'a','North').events[0].issues.some(v=>v.code==='transfer-pair'));
 }
});
test('a transfer counterpart with missing/invalid snapshot or lookalike key holds the other leg',()=>{
 const i=inputs(['a,North,8','a,South,2'],['a,North,6,'+C,'a,South,4,'+C],['a,North,6']);
 const r=replay(i,[event('ta','a','North','10:03','10:03','transfer',-2,'pair'),event('tb','a','South','10:03','10:03','transfer',2,'pair')]);
 assert.equal(by(r,'a','North').state,'blocked');assert.ok(by(r,'a','North').events[0].issues.some(x=>x.code==='transfer-counterpart'));
});
test('snapshot ties, backdated baseline, late record and future posting are held',()=>{
 const cases=[
 [event('a','a','North','10:00','10:00','shipment',-3),'snapshot-tie'],
 [event('a','a','North','10:10','10:10','shipment',-3),'snapshot-tie'],
 [event('a','a','North','09:59','10:01','shipment',-3),'backdated-baseline'],
 [event('a','a','North','10:03','10:11','shipment',-3),'late-record'],
 [event('a','a','North','10:05','10:02','shipment',-3),'recorded-before-effective']
 ];
 for(const [e,code] of cases){const r=by(replay(single(),[e]),'a');assert.equal(r.state,'blocked');assert.equal(r.residual,null);assert.ok(r.events[0].issues.some(x=>x.code===code),code);}
});
test('valid wholly outside-window rows ignored and explicitly retained as outside evidence',()=>{
 const r=by(replay(single(),[event('old','a','North','09:58','09:59','receipt',5),event('new','a','North','10:11','10:12','shipment',-8),event('in','a','North','10:02','10:03','shipment',-3)]),'a');
 assert.equal(r.state,'aligned');assert.equal(r.net,-3);assert.equal(r.outsideEvents,2);assert.deepEqual(r.events.map(x=>x.scope),['outside-before','inside','outside-after']);
});
test('effective or recorded count-time ties, delayed recording across count, missing time withhold split',()=>{
 const variants=[
 [C,event('x','a','North','10:05','10:05','shipment',-3)],
 [C,event('x','a','North','10:02','10:05','shipment',-3)],
 [C,event('x','a','North','10:02','10:07','shipment',-3)],
 ['',event('x','a','North','10:02','10:02','shipment',-3)],
 ['2026-01-15T11:00:00Z',event('x','a','North','10:02','10:02','shipment',-3)]
 ];
 for(const [at,e] of variants){const r=by(replay(single(10,8,7,at),[e]),'a');assert.equal(r.state,'aligned-untimed');assert.equal(r.residual,0);assert.equal(r.timedVariance,null);assert.equal(r.preCountNet,null);}
});
test('unkeyed movement record holds every key; event-only key is held, exact keyed unaffected where valid',()=>{
 const i=inputs(['a,North,10','b,North,2'],['a,North,8,'+C,'b,North,2,'+C],['a,North,7','b,North,2']);
 const r=replay(i,[event('bad','','North','10:02','10:02','shipment',-3),event('x','a','North','10:03','10:03','shipment',-3)]);
 assert.equal(r.identityCoverage,false);assert.equal(r.unkeyedMovementRows[0].line,2);assert.ok(r.rows.every(q=>q.state==='blocked'&&q.net===null));
 const x=replay(i,[event('x','a','North','10:03','10:03','shipment',-3),event('other','z','North','10:03','10:03','receipt',1)]);
 assert.equal(by(x,'z').state,'blocked');assert.equal(by(x,'a').state,'aligned');
});
test('case/Unicode lookalike movement keys never silently merge into exact snapshot',()=>{
 const r=replay(single(),[event('x','Ａ','North','10:02','10:02','shipment',-3)]);
 assert.ok(r.rows.every(x=>x.state==='blocked'));assert.equal(by(r,'a').net,null);
});
test('absolute set, reserved, improper signed direction, zero, malformed numeric are rejected',()=>{
 for(const [kind,delta] of [['reservation',-3],['set',7],['receipt',-3],['shipment',3],['adjustment',0],['adjustment','1e3'],['adjustment','+3']]){
  const r=by(replay(single(),[event('x','a','North','10:02','10:02',kind,delta)]),'a');assert.equal(r.state,'blocked',kind+delta);assert.equal(r.net,null);
 }
});
test('Shopify movement requires complete variant/location key and Not stocked is held',()=>{
 const h='Handle,Option 1 Value,Option 2 Value,Option 3 Value,Location,On hand (current)\n';
 const c='Handle,Option 1 Value,Option 2 Value,Option 3 Value,Location,counted,count_at\n';
 const i={baseline:h+'mug,Blue,,,North,10\nmug,Green,,,North,Not stocked\n',count:c+'mug,Blue,,,North,8,'+C+'\nmug,Green,,,North,0,'+C+'\n',current:h+'mug,Blue,,,North,7\nmug,Green,,,North,Not stocked\n'};
 const m='Handle,Option 1 Value,Option 2 Value,Option 3 Value,Location,event_id,effective_at,recorded_at,kind,delta\nmug,Blue,,,North,x,'+ts('10:02')+','+ts('10:02')+',shipment,-3\n';
 const r=M.replay(i,'shopify',m,opts);assert.equal(r.rows.find(x=>x.parts[1]==='Blue').state,'aligned');assert.equal(r.rows.find(x=>x.parts[1]==='Green').state,'blocked');
});
test('timed generated count template preserves v0.1 default and detects stale/hint mismatch',()=>{
 const b=ledger(['a,North,10']);
 assert.deepEqual(G.parseCSV(G.templateCSV(b,'generic')).header,['count_key','item_hint','location_hint','baseline_hint','counted']);
 const t=G.parseCSV(G.templateCSV(b,'generic',{timed:true}));assert.equal(t.header.at(-2),'count_at');
 const row=[...t.rows[0].cells];row[row.length-2]=C;row[row.length-1]='8';
 const cnt=[t.header,row].map(r=>r.map(v=>G.csvCell(v)).join(',')).join('\n');
 const i={baseline:b,count:cnt,current:b};
 assert.equal(G.load(cnt,'generic','count').byKey.values().next().value[0].countAtRaw,C);
 const r=by(replay(i,[event('i','a','North','10:02','10:02','shipment',-2),event('j','a','North','10:08','10:08','receipt',2)]),'a');
 assert.equal(r.state,'aligned');assert.equal(r.timedVariance,0);
});
test('10,000 uniquely identified signed movements replay exactly without order guessing',()=>{
 const rows=Array.from({length:10000},(_,i)=>event('evt-'+i,'a','North','10:02','10:02','receipt',1));
 const r=by(replay(single(0,10000,10000),rows),'a');assert.equal(r.state,'aligned');assert.equal(r.net,10000);assert.equal(r.timedVariance,0);assert.equal(r.events.length,10000);
});
test('original exact example JSON comparison is backward compatible',()=>{
 const fs=require('node:fs'),path=require('node:path'),dir=path.resolve(__dirname,'../examples');
 const i=Object.fromEntries(G.SOURCES.map(s=>[s,fs.readFileSync(path.join(dir,s+'.csv'),'utf8')]));
 assert.deepEqual(G.compile(i),JSON.parse(fs.readFileSync(path.join(dir,'review.json'),'utf8')));
});

test('a malformed width/space event alias still blocks its valid duplicate on another key',()=>{
 const i=inputs(['a,North,10','a,South,5'],['a,North,8,'+C,'a,South,5,'+C],['a,North,7','a,South,6']);
 for(const alias of [' X ','Ｘ']){const r=replay(i,[event('X','a','North','10:02','10:02','shipment',-3),event(alias,'a','South','10:02','10:02','receipt',1)]);
  assert.ok(r.rows.every(x=>x.state==='blocked'));assert.ok(by(r,'a','North').events[0].issues.some(x=>x.code==='duplicate-event'));}
});
test('an extra malformed/nontransfer pair-ID occurrence invalidates both otherwise balanced transfer legs',()=>{
 const i=inputs(['a,North,8','a,South,2','b,North,1'],['a,North,6,'+C,'a,South,4,'+C,'b,North,2,'+C],['a,North,6','a,South,4','b,North,2']);
 const r=replay(i,[event('ta','a','North','10:03','10:03','transfer',-2,'pair'),event('tb','a','South','10:03','10:03','transfer',2,'pair'),event('bad','b','North','10:04','10:04','receipt',1,'ＰＡＩＲ')]);
 assert.equal(by(r,'a','North').state,'blocked');assert.equal(by(r,'a','South').state,'blocked');assert.equal(by(r,'a','North').net,null);
});
