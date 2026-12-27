'use strict';
const {test}=require('node:test');
const assert=require('node:assert/strict');
const G=require('../core.js');
const ledger=(rows)=>'sku,location,on_hand\r\n'+rows.join('\r\n')+'\r\n';
const counts=rows=>'sku,location,counted\r\n'+rows.join('\r\n')+'\r\n';
const compile=(b,c,n)=>G.compile({baseline:ledger(b),count:counts(c),current:ledger(n)});
const row=(r,sku,location)=>r.rows.find(x=>x.parts[0]===sku&&x.location===location);
test('RFC-style quoted cells, doubled quotes, BOM, CRLF and physical line starts',()=>{
 const p=G.parseCSV('\ufeffsku,location,n\r\n"a,b","line1\nline2",0\r\n"a""b",Main,10\r\n');
 assert.deepEqual(p.rows,[{line:2,cells:['a,b','line1\nline2','0']},{line:4,cells:['a"b','Main','10']}]);
 assert.deepEqual(G.parseCSV('a,b\n1,\n').rows[0].cells,['1','']);
});
test('malformed CSV, duplicate normalized headers, row widths and size limits fail closed',()=>{
 for(const t of ['a,b\n"x,1','a,b\n"x"y,1','a,b\nx"y,1','a,A\n1,2','a,b\n1','a,b\n1,2,3','a,,b\n1,2,3','a,b\n\0,2'])assert.throws(()=>G.parseCSV(t),G.InputError);
 assert.throws(()=>G.parseCSV('a\n'+('x'.repeat(G.LIMIT.cell+1))),G.InputError);
});
test('three observations, correct drift/variance and conflict prioritized even when count equals current',()=>{
 const r=compile(['001,North,10','002,North,8'],['001,North,8','002,North,7'],['001,North,7','002,North,7']);
 assert.equal(row(r,'001','North').state,'conflict');assert.equal(row(r,'001','North').drift,-3);assert.equal(row(r,'001','North').variance,-2);
 assert.equal(row(r,'002','North').state,'conflict');assert.equal(row(r,'002','North').variance,-1);
 assert.equal('adjustment' in row(r,'001','North'),false);
});
test('exact SKU and location separation; leading zero distinct from ordinary number',()=>{
 const r=compile(['001,North,10','001,South,4','1,North,12'],['001,North,8','001,South,4','1,North,12'],['001,North,10','001,South,4','1,North,12']);
 assert.equal(r.rows.length,3);assert.equal(row(r,'001','North').state,'variance');assert.equal(row(r,'001','South').state,'matched');assert.equal(row(r,'1','North').state,'matched');
});
test('blank/missing count, explicit zero, new current/count keys and missing ledger are different',()=>{
 const r=compile(['a,Main,0','b,Main,9','c,Main,7','d,Main,3'],['a,Main,0','b,Main,','c,Main,0','e,Main,3'],['a,Main,0','b,Main,9','c,Main,7','f,Main,2']);
 assert.equal(row(r,'a','Main').state,'matched');assert.equal(row(r,'b','Main').state,'uncounted');assert.equal(row(r,'c','Main').state,'variance');assert.equal(row(r,'c','Main').variance,-7);
 for(const id of ['d','e','f'])assert.equal(row(r,id,'Main').state,'missing');
});
test('duplicate rows are never summed; lookalike case/space/Unicode identities not merged',()=>{
 const r=compile(['x,Main,2','x,Main,3','ABC,Main,1','ＡＢＣ,Main,1','edge ,Main,2'],['x,Main,5','abc,Main,1','edge,Main,2'],['x,Main,5','ABC,Main,1','edge ,Main,2']);
 for(const d of r.rows)assert.equal(d.state,'identity');
 assert.equal(row(r,'x','Main').baseline,null);assert.equal(row(r,'x','Main').drift,null);assert.equal(row(r,'x','Main').sourceRows.baseline.length,2);
});
test('unkeyed records explicitly mark coverage incomplete, not missing-zero',()=>{
 const r=compile(['x,Main,1',',Main,2'],['x,Main,1'],['x,Main,1']);
 assert.equal(r.complete,false);assert.equal(r.unkeyedTotal,1);assert.equal(r.issues.baseline.unkeyed[0].line,3);
});
test('integer exactness, negative ledger permitted, invalid count/decimal/scientific/oversized rejected',()=>{
 const r=compile(['a,Main,-1','b,Main,1','c,Main,1','d,Main,','e,Main,1'],['a,Main,0','b,Main,-2','c,Main,1e3','d,Main,0','e,Main,1000000001'],['a,Main,-1','b,Main,1','c,Main,1','d,Main,0','e,Main,1']);
 assert.equal(row(r,'a','Main').state,'variance');assert.equal(row(r,'a','Main').variance,1);
 for(const id of ['b','c','d','e'])assert.equal(row(r,id,'Main').state,'invalid');
});
const SH='Handle,Option 1 Value,Option 2 Value,Option 3 Value,Location,SKU,On hand (current),On hand (new)\n';
const CH='Handle,Option 1 Value,Option 2 Value,Option 3 Value,Location,counted\n';
test('Shopify all-state exact variant + location, duplicate SKU not used as variant key; Not stocked separate',()=>{
 const r=G.compile({baseline:SH+'mug,Blue,,,A,same,5,\nmug,Green,,,A,same,2,\nmug,Blue,,,B,same,Not stocked,\n',count:CH+'mug,Blue,,,A,4\nmug,Green,,,A,2\nmug,Blue,,,B,0\n',current:SH+'mug,Blue,,,A,same,5,\nmug,Green,,,A,same,2,\nmug,Blue,,,B,same,Not stocked,\n'},'shopify');
 assert.equal(r.rows.length,3);assert.equal(r.counts.variance,1);assert.equal(r.counts.matched,1);assert.equal(r.counts.unstocked,1);
});
test('Shopify new columns, SKU change, and Not stocked -> zero state transition hold for review',()=>{
 const r=G.compile({baseline:SH+'mug,Blue,,,A,sku,5,0\nmug,Green,,,A,old,2,\nmug,Blue,,,B,same,Not stocked,\n',count:CH+'mug,Blue,,,A,4\nmug,Green,,,A,2\nmug,Blue,,,B,0\n',current:SH+'mug,Blue,,,A,sku,5,\nmug,Green,,,A,new,2,\nmug,Blue,,,B,same,0,\n'},'shopify');
 assert.equal(r.counts.identity,2);assert.equal(r.counts.conflict,1);assert.equal(r.issues.baseline.warnings.length,1);
});
test('Shopify requires complete option columns, allows alternate documented spelling, rejects available-only',()=>{
 const b='Handle,Option1 Value,Option2 Value,Option3 Value,Location,On hand (current)\nmug,Blue,,,Main,5\n';
 const c='Handle,Option1 Value,Option2 Value,Option3 Value,Location,counted\nmug,Blue,,,Main,5\n';
 assert.equal(G.compile({baseline:b,count:c,current:b},'shopify').counts.matched,1);
 assert.throws(()=>G.compile({baseline:'Handle,Location,Main\nmug,Main,5',count:c,current:b},'shopify'),/Required column/);
 assert.throws(()=>G.compile({baseline:b.replace('Option2 Value,','').replace('Blue,,,','Blue,,'),count:c,current:b},'shopify'),/Required column/);
});
test('template key roundtrips exact identity and blocks a stale baseline',()=>{
 const b=ledger(['0001,North,10','=hyperlink,South,4']),template=G.parseCSV(G.templateCSV(b,'generic'));
 assert.equal(template.rows[0].cells[1],'text:0001');assert.equal(template.rows[1].cells[1],'text:=hyperlink');
 const edited=[template.header,...template.rows.map((r,i)=>[...r.cells.slice(0,-1),i?'4':'8'])].map(cs=>cs.map(v=>G.csvCell(v)).join(',')).join('\n');
 const good=G.compile({baseline:b,count:edited,current:b});assert.equal(row(good,'0001','North').variance,-2);assert.equal(row(good,'=hyperlink','South').state,'matched');
 const stale=G.compile({baseline:ledger(['0001,North,11','=hyperlink,South,4']),count:edited,current:b});
 assert.equal(row(stale,'0001','North').state,'identity');assert.ok(row(stale,'0001','North').flags.some(f=>f.code==='template-stale'));
 assert.throws(()=>G.templateCSV(ledger(['x,A,1','x,A,2']),'generic'),/Fix duplicate/);
});
test('count template cannot mix token and raw key; invalid token creates unkeyed evidence issue',()=>{
 const b=ledger(['x,A,1']);
 assert.throws(()=>G.compile({baseline:b,count:'count_key,sku,location,counted\nK1:bad,x,A,1',current:b}),/must not mix/);
 const r=G.compile({baseline:b,count:'count_key,counted\nK1:bad,1',current:b});
 assert.equal(r.complete,false);assert.equal(r.issues.count.unkeyed.length,1);
});
test('review CSV uses nonformula text display and exact JSON preserves raw key',()=>{
 const r=compile(['"=HYPERLINK(""https://example.invalid"")",0001,2'],['"=HYPERLINK(""https://example.invalid"")",0001,2'],['"=HYPERLINK(""https://example.invalid"")",0001,2']);
 const csv=G.parseCSV(G.reviewCSV(r)), cs=csv.rows[0].cells;
 assert.ok(cs[1].startsWith('text:=HYPERLINK'));assert.equal(cs[2],'text:0001');assert.equal(r.rows[0].location,'0001');
 assert.deepEqual(JSON.parse(JSON.stringify(r)).rows[0].parts,r.rows[0].parts);
});
test('row source literals retain zeros and provenance; report does not contain full nonessential source columns',()=>{
 const b='sku,location,on_hand,private_note\nx,A,000,secret\n';
 const r=G.compile({baseline:b,count:counts(['x,A,0']),current:b});
 assert.equal(r.rows[0].sourceRows.baseline[0].quantity,'000');
 assert.equal(r.rows[0].baseline.value,0);assert.equal(JSON.stringify(r).includes('secret'),false);
});
test('CSV record count and total per-location state accounting are consistent',()=>{
 const r=compile(['a,A,1','b,A,2','a,B,3'],['a,A,1','b,A,1','a,B,3'],['a,A,1','b,A,2','a,B,4']);
 assert.equal(Object.values(r.counts).reduce((a,b)=>a+b,0),r.rows.length);
 assert.equal(r.locationSummary.reduce((a,x)=>a+Object.values(x.counts).reduce((q,n)=>q+n,0),0),r.rows.length);
});

test('review CSV makes incomplete identity coverage and unkeyed source-line reasons visible',()=>{
 const r=compile([',A,2'],['x,A,1'],['x,A,1']);
 const table=G.parseCSV(G.reviewCSV(r));
 assert.equal(table.rows.length,2);
 assert.ok(table.rows.every(x=>x.cells[12]==='Incomplete identity coverage'&&x.cells[13]==='1'));
 const issue=table.rows.find(x=>x.cells[0]==='Unkeyed source row');assert.equal(issue.cells[8],'2');assert.match(issue.cells[11],/identity/);
});
test('template output is guaranteed to meet cell/size contract for supported keys',()=>{
 assert.throws(()=>G.templateCSV(ledger([]),'generic'),/no countable/);
 const key='界'.repeat(160);
 const sh=SH+'mug,"'+key+'","'+key+'","'+key+'","'+key+'",same,1,\n';
 assert.throws(()=>G.templateCSV(sh,'shopify'),/too long/);
});

test('generated template hints cannot disagree with the encoded key or baseline quantity',()=>{
 const b=ledger(['A,North,10','B,South,7']),t=G.parseCSV(G.templateCSV(b,'generic'));
 const c=[t.header,...t.rows.map((r,i)=>i?r.cells:[r.cells[0],'text:B','text:South','7','0'])].map(r=>r.map(v=>G.csvCell(v)).join(',')).join('\n');
 const r=G.compile({baseline:b,count:c,current:b});
 const a=row(r,'A','North');
 assert.equal(a.state,'identity');assert.equal(a.variance,null);assert.equal(a.drift,null);
 assert.ok(a.flags.some(f=>f.code==='template-hints'&&f.message.includes('baseline_hint')));
 const minimal='count_key,counted\n'+G.csvCell(t.rows[0].cells[0])+',8\n';
 assert.equal(row(G.compile({baseline:b,count:minimal,current:b}),'A','North').state,'variance');
});
