'use strict';
const {test,before,after}=require('node:test');
const assert=require('node:assert/strict');
const {chromium}=require('playwright');
const fs=require('node:fs/promises');
const path=require('node:path');
const {pathToFileURL}=require('node:url');
const G=require('../core.js');
const root=path.resolve(__dirname,'..'),entry=pathToFileURL(path.join(root,'index.html')).href;
let browser;
before(async()=>{browser=await chromium.launch({headless:true,...(process.env.STOCKTAKE_CHROMIUM?{executablePath:process.env.STOCKTAKE_CHROMIUM}:{}),args:['--disable-dev-shm-usage']})});
after(async()=>{await browser?.close()});
async function withPage(fn,viewport={width:1440,height:1050}){
 const ctx=await browser.newContext({viewport,acceptDownloads:true,reducedMotion:'reduce'});
 const allowed=new Set(['index.html','app.js','core.js','movement.js','styles.css','icon.svg'].map(n=>pathToFileURL(path.join(root,n)).href)),unexpected=[],errors=[];
 await ctx.route('**/*',route=>{const u=route.request().url();if(allowed.has(u)||u.startsWith('blob:')||u.startsWith('data:'))return route.continue();unexpected.push(u);return route.abort()});
 const page=await ctx.newPage();page.on('pageerror',e=>errors.push(String(e)));
 try{await page.goto(entry);await page.locator('#result-body').waitFor({state:'visible'});await fn(page);assert.deepEqual(unexpected,[]);assert.deepEqual(errors,[])}finally{await ctx.close()}
}
async function inputs(page,b,c,n){
 await page.locator('#text-baseline').fill(b);await page.locator('#text-count').fill(c);await page.locator('#text-current').fill(n);
 await page.getByRole('button',{name:'Run triple check'}).click();
 await page.locator('#result-body').waitFor({state:'visible'});
}
test('actual offline app displays three distinct observed quantities and no automatic adjustment',()=>withPage(async page=>{
 const tr=page.locator('#rows tr').filter({has:page.getByRole('button',{name:'Inspect 001 at North',exact:true})});
 assert.equal(await tr.count(),1);assert.deepEqual(await tr.locator('td').allTextContents().then(a=>a.slice(1,6)),['10','8','7','-3','-2']);
 assert.match(await tr.innerText(),/Ledger changed/);
 await tr.getByRole('button').click();assert.match(await page.locator('#details').innerText(),/Trace|Investigate movements/i);
 assert.match(await page.locator('#details').innerText(),/baseline: line 2 = "10"/);
 assert.match(await page.locator('#details').innerText(),/variance is count − baseline, not a suggested adjustment/i);
 await page.locator('#state-filter').selectOption('matched');assert.ok(await page.locator('#rows tr').count()>1);assert.doesNotMatch(await page.locator('#rows').innerText(),/Ledger changed/);
}));
test('actual count import and JSON output: exact SKU/location and blank/zero; unsafe filename/content are text only',()=>withPage(async page=>{
 const b='sku,location,on_hand\n0001,A,2\n0001,B,0\n"=cmd",A,3\n"<img src=https://probe.invalid/x>",A,4\n';
 const c='sku,location,counted\n0001,A,\n0001,B,0\n"=cmd",A,2\n"<img src=https://probe.invalid/x>",A,4\n';
 for(const [id,txt] of [['baseline',b],['count',c],['current',b]]){
  await page.locator('#file-'+id).setInputFiles({name:'<img src=x>.csv',mimeType:'text/csv',buffer:Buffer.from(txt)});
  await page.waitForFunction(id=>document.getElementById('text-'+id).value.length>0&&document.getElementById('name-'+id).textContent.includes('KiB'),id);
 }
 await page.locator('#analyze').click();await page.locator('#result-body').waitFor();
 await page.locator('#state-filter').selectOption('all');
 assert.equal(await page.locator('#rows img').count(),0);
 assert.match(await page.locator('#rows').innerText(),/<img src=https:\/\/probe.invalid\/x>/);
 const jsonPromise=page.waitForEvent('download');await page.locator('#export-json').click();const r=JSON.parse(await fs.readFile(await (await jsonPromise).path(),'utf8'));
 assert.equal(r.rows.find(x=>x.parts[0]==='0001'&&x.location==='A').state,'uncounted');
 assert.equal(r.rows.find(x=>x.parts[0]==='0001'&&x.location==='B').state,'matched');
 const csvPromise=page.waitForEvent('download');await page.locator('#export-csv').click();const csv=G.parseCSV(await fs.readFile(await (await csvPromise).path(),'utf8'));
 assert.ok(csv.rows.some(x=>x.cells[1]==='text:=cmd'));assert.ok(csv.rows.some(x=>x.cells[1]==='text:0001'));
}));
test('actual generated count key template, edit only counted, then stale snapshot rejects the template',()=>withPage(async page=>{
 const b='sku,location,on_hand\n00001,A,10\n00001,B,5\n';
 await page.locator('#text-baseline').fill(b);
 const promise=page.waitForEvent('download');await page.locator('#template').click();const raw=await fs.readFile(await (await promise).path(),'utf8');
 const p=G.parseCSV(raw);assert.equal(p.rows[0].cells[1],'text:00001');assert.ok(p.rows[0].cells[0].startsWith('K1:'));
 const c=[p.header,...p.rows.map((r,i)=>[...r.cells.slice(0,-1),i?'5':'8'])].map(cs=>cs.map(v=>G.csvCell(v)).join(',')).join('\n');
 await inputs(page,b,c,b);assert.match(await page.locator('#rows').innerText(),/Count discrepancy/);
 await inputs(page,b.replace('A,10','A,11'),c,b);assert.match(await page.locator('#rows').innerText(),/Identity review/);
 await page.getByRole('button',{name:'Inspect 00001 at A'}).click();assert.match(await page.locator('#details').innerText(),/different baseline quantity/);
}));
test('Shopify mode requires full identity and separates repeated SKU across variants; available-only fails',()=>withPage(async page=>{
 await page.locator('#profile').selectOption('shopify');
 page.once('dialog',d=>d.accept());await page.locator('#demo').click();
 await page.locator('#result-body').waitFor();
 assert.match(await page.locator('#rows').innerText(),/cloud-mug \/ Blue/);
 assert.match(await page.locator('#rows').innerText(),/Not stocked/);
 // Leave demo mode, then supply all three explicit local-role inputs.
 await page.locator('#text-baseline').fill('Handle,Option 1 Value,Option 2 Value,Option 3 Value,Location,On hand (current)\nmug,Blue,,,North,2\n');
 await page.locator('#text-count').fill('Handle,Option 1 Value,Option 2 Value,Option 3 Value,Location,counted\nmug,Blue,,,North,2\n');
 await page.locator('#text-current').fill('Handle,Location,North\nmug,North,2');
 await page.locator('#analyze').click();assert.equal(await page.locator('#result-body').isHidden(),true);assert.match(await page.locator('#input-message').innerText(),/Required column missing/);
}));
test('invalid UTF-8 replacement never leaves stale data or stale result, and clear action clears inputs',()=>withPage(async page=>{
 await page.locator('#file-baseline').setInputFiles({name:'broken.csv',mimeType:'text/csv',buffer:Buffer.from([0xff,0xfe,0x13])});
 await page.waitForFunction(()=>document.getElementById('input-message').textContent.includes('valid UTF-8'));
 assert.equal(await page.locator('#text-baseline').inputValue(),'');assert.equal(await page.locator('#result-body').isHidden(),true);
 page.once('dialog',d=>d.accept());await page.locator('#clear').click();
 for(const s of ['baseline','count','current'])assert.equal(await page.locator('#text-'+s).inputValue(),'');
}));
test('portrait dark mode stays viewport-width, table scrolls internally, controls keyboard reachable',()=>withPage(async page=>{
 await page.locator('#theme').click();assert.equal(await page.locator('html').getAttribute('data-theme'),'dark');
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 assert.ok(await page.locator('#result-body .table-scroll').evaluate(e=>e.scrollWidth>=e.clientWidth));
 await page.locator('#state-filter').focus();assert.equal(await page.locator('#state-filter').evaluate(e=>e===document.activeElement),true);
},{width:390,height:844}));

test('replacing one sample role clears other fictional observations instead of silently mixing them',()=>withPage(async page=>{
 const b='sku,location,on_hand\n001,North,10\n';
 await page.locator('#text-baseline').fill(b);
 assert.equal(await page.locator('#text-count').inputValue(),'');
 assert.equal(await page.locator('#text-current').inputValue(),'');
 await page.locator('#analyze').click();
 assert.equal(await page.locator('#result-body').isHidden(),true);
 assert.match(await page.locator('#input-message').innerText(),/no header/i);
}));

test('editing template hints without matching token is blocked in actual browser',()=>withPage(async page=>{
 const b='sku,location,on_hand\nA,North,10\nB,South,7\n',p=G.parseCSV(G.templateCSV(b,'generic'));
 const bad=[p.header,[p.rows[0].cells[0],'text:B','text:South','7','0'],p.rows[1].cells].map(r=>r.map(v=>G.csvCell(v)).join(',')).join('\n');
 await inputs(page,b,bad,b);
 await page.getByRole('button',{name:'Inspect A at North'}).click();
 assert.match(await page.locator('#details').innerText(),/does not agree with count_key/);
 const tr=page.locator('#rows tr').filter({has:page.getByRole('button',{name:'Inspect A at North'})});
 assert.match(await tr.innerText(),/Identity review/);
 assert.deepEqual(await tr.locator('td').allTextContents().then(x=>x.slice(4,6)),['—','—']);
}));

test('movement lab: real Chrome renders aligned, held, residual, no-event and untimed cases; JSON preserves original conflict',()=>withPage(async page=>{
 page.once('dialog',d=>d.accept());await page.locator('#movement-demo').click();
 await page.locator('#movement-results').waitFor({state:'visible'});
 assert.equal(await page.locator('#movement-state').innerText(),'Synthetic replay · review');
 const r=page.locator('#movement-rows tr').filter({has:page.getByRole('button',{name:'Inspect movement 001 at North',exact:true})});
 assert.match(await r.innerText(),/Arithmetic aligns/);
 assert.deepEqual((await r.locator('td').allTextContents()).slice(1,6),['10 → 7','-3','7','0','0']);
 assert.match(await page.locator('#movement-details').innerText(),/Timed count variance: 0/);
 assert.match(await page.locator('#movement-details').innerText(),/Original three-way finding: Ledger changed/);
 assert.match(await page.locator('#movement-details').innerText(),/S01/);
 const p=page.waitForEvent('download');await page.locator('#movement-export').click();const doc=JSON.parse(await fs.readFile(await (await p).path(),'utf8'));
 assert.deepEqual(doc.stats,{blocked:3,unexplained:1,'aligned-untimed':1,'no-events':1,aligned:3});
 assert.equal(doc.rows.find(x=>x.parts[0]==='002').residual,-2);
 assert.equal(doc.rows.find(x=>x.parts[0]==='002').timedVariance,null);
 assert.match(doc.scope,/No stock adjustment/);
 await page.locator('#movement-before').fill('2026-01-15T09:59:00Z');assert.equal(await page.locator('#movement-results').isHidden(),true);
}));
test('movement imported files use local roles, no stale result, exact source rows and hostile markup remains text',()=>withPage(async page=>{
 const b='sku,location,on_hand\n"<img src=https://probe.invalid/x>",A,10\n',c='sku,location,counted,count_at\n"<img src=https://probe.invalid/x>",A,8,2026-01-15T10:05:00Z\n',n=b.replace('A,10','A,7');
 await inputs(page,b,c,n);
 const m='event_id,sku,location,effective_at,recorded_at,kind,delta\nEV1,"<img src=https://probe.invalid/x>",A,2026-01-15T10:02:00Z,2026-01-15T10:02:00Z,shipment,-3\n';
 await page.locator('#movement-file').setInputFiles({name:'<img src=x>.csv',mimeType:'text/csv',buffer:Buffer.from(m)});
 await page.waitForFunction(()=>document.getElementById('movement-text').value.includes('EV1'));
 await page.locator('#movement-before').fill('2026-01-15T10:00:00Z');await page.locator('#movement-current').fill('2026-01-15T10:10:00Z');await page.locator('#movement-run').click();
 await page.locator('#movement-results').waitFor();assert.equal(await page.locator('#movement-rows img').count(),0);
 assert.match(await page.locator('#movement-rows').innerText(),/<img src=https:\/\/probe.invalid\/x>/);
 await page.locator('#movement-file').setInputFiles({name:'broken.csv',mimeType:'text/csv',buffer:Buffer.from([0xff,0xfe])});await page.waitForFunction(()=>document.getElementById('movement-message').textContent.includes('valid UTF-8'));
 assert.equal(await page.locator('#movement-text').inputValue(),'');assert.equal(await page.locator('#movement-results').isHidden(),true);
}));
test('actual timed template carries a blank count_at column; original template remains unchanged',()=>withPage(async page=>{
 const p=page.waitForEvent('download');await page.locator('#template-timed').click();const parsed=G.parseCSV(await fs.readFile(await (await p).path(),'utf8'));
 assert.deepEqual(parsed.header,['count_key','item_hint','location_hint','baseline_hint','count_at','counted']);assert.equal(parsed.rows[0].cells.at(-2),'');
 const q=page.waitForEvent('download');await page.locator('#template').click();const old=G.parseCSV(await fs.readFile(await (await q).path(),'utf8'));assert.equal(old.header.includes('count_at'),false);
}));
test('portrait sample actions jump to visible result focus; movement-only real input clears fictional snapshots',()=>withPage(async page=>{
 page.once('dialog',d=>d.accept());await page.locator('#demo').click();
 await page.waitForFunction(()=>document.activeElement.id==='review');assert.ok(await page.locator('#review').evaluate(e=>Math.abs(e.getBoundingClientRect().top)<80));
 page.once('dialog',d=>d.accept());await page.locator('#movement-demo').click();
 await page.waitForFunction(()=>document.activeElement.id==='movement-results');assert.ok(await page.locator('#movement-results').evaluate(e=>Math.abs(e.getBoundingClientRect().top)<80));
 assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
 await page.locator('#movement-text').fill('event_id,sku,location,effective_at,recorded_at,kind,delta\n');
 for(const r of ['baseline','count','current'])assert.equal(await page.locator('#text-'+r).inputValue(),'');
 assert.equal(await page.locator('#movement-before').inputValue(),'');assert.equal(await page.locator('#movement-results').isHidden(),true);
},{width:390,height:844}));
