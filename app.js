'use strict';
(()=>{
 const G=window.StocktakeGuard,M=window.StocktakeReplay,$=id=>document.getElementById(id),roles=G.SOURCES;
 const el=(tag, cls, text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
 let report=null, pageIndex=0, dark=false, loads={baseline:0,count:0,current:0}, origins={baseline:'empty',count:'empty',current:'empty'};
 const pageSize=30;
 let movementReport=null,movementPage=0,movementLoad=0,movementOrigin='empty';
 const examples={
 generic:{
 baseline:'sku,location,on_hand\n001,North,10\n002,North,20\n003,North,7\n004,North,5\n001,South,12\n005,South,0\n006,South,4\n007,South,8\n008,South,9\n009,South,3\n010,North,16\n011,East,8\n012,East,3\n013,East,5\n001,East,2\n014,East,14\n015,East,10\n016,East,5\n017,East,10\n018,East,4\n',
 count:'sku,location,counted\n001,North,8\n002,North,20\n003,North,0\n004,North,\n001,South,12\n005,South,0\n006,South,5\n006,South,5\n007,South,7\n008,South,2.5\n009,South,4\n010,North,15\n011,East,8\n012,East,4\n013,East,5\n001,East,2\n014,East,14\n015,East,11\n016,East,0\n017,East,10\n018,East,4\n019,East,2\n',
 current:'sku,location,on_hand\n001,North,7\n002,North,20\n003,North,7\n004,North,5\n001,South,12\n005,South,0\n006,South,4\n007,South,8\n008,South,9\n010,North,16\n011,East,8\n012,East,5\n013,East,5\n001,East,2\n014,East,14\n015,East,10\n016,East,5\n017,East,10\n018,East,4\n020,East,6\n'
 },
 shopify:{
 baseline:'Handle,Option 1 Value,Option 2 Value,Option 3 Value,Location,SKU,On hand (current),On hand (new)\ncloud-mug,Blue,,,North,0004,10,\ncloud-mug,Blue,,,South,0004,5,\ncloud-mug,Green,,,North,0004,4,\nlinen-bag,Natural,Large,,North,0010,7,\nlinen-bag,Natural,Small,,North,0011,0,\ncoaster,Default Title,,,East,0012,Not stocked,\n',
 count:'Handle,Option 1 Value,Option 2 Value,Option 3 Value,Location,counted\ncloud-mug,Blue,,,North,8\ncloud-mug,Blue,,,South,5\ncloud-mug,Green,,,North,4\nlinen-bag,Natural,Large,,North,0\nlinen-bag,Natural,Small,,North,\ncoaster,Default Title,,,East,0\n',
 current:'Handle,Option 1 Value,Option 2 Value,Option 3 Value,Location,SKU,On hand (current),On hand (new)\ncloud-mug,Blue,,,North,0004,7,\ncloud-mug,Blue,,,South,0004,5,\ncloud-mug,Green,,,North,0004,4,\nlinen-bag,Natural,Large,,North,0010,7,\nlinen-bag,Natural,Small,,North,0011,0,\ncoaster,Default Title,,,East,0012,Not stocked,\n'
 }};
 function message(s,error=false){$('input-message').textContent=s;$('input-message').dataset.error=String(error)}
 function resetResult(clearFictionalMovement=true){
  report=null;pageIndex=0;$('result-body').hidden=true;$('empty').hidden=false;
  $('run-label').textContent='Awaiting analysis';$('run-label').className='pill neutral';
  resetMovementResult();if(clearFictionalMovement&&movementOrigin==='sample')clearMovementInputs();
 }
 function formatHelp(){
  const isShop=$('profile').value==='shopify';
  $('format-help').textContent=isShop?'Shopify All states only: Handle, Option 1/2/3 Value, Location, On hand (current). Keep all three option columns (unused options blank). Count sheet uses the same identity + counted. Available-only CSVs and edited On hand (new) snapshots are not treated as safe.':'Generic: ledger columns sku, location, on_hand; count columns sku, location, counted. Exact text keys preserve leading zeros. The generated count_key template is also accepted.';
  $('text-baseline').placeholder=isShop?'Handle,Option 1 Value,Option 2 Value,Option 3 Value,Location,On hand (current)':'sku,location,on_hand\n001,Main,10';
  $('text-current').placeholder=$('text-baseline').placeholder;
  $('movement-format').textContent=isShop?'Movement CSV uses the full Shopify variant/location identity plus event_id, effective_at, recorded_at, kind, delta, optional transfer_id. Count sheet can include count_at. This tool expects normalized signed on-hand movement rows, not a native Shopify ledger export.':'Movement CSV needs event_id, sku, location, effective_at, recorded_at, kind, delta, and optional transfer_id. Physical count file can include count_at per row.';
  $('text-count').placeholder=isShop?'Handle,Option 1 Value,Option 2 Value,Option 3 Value,Location,counted':'sku,location,counted\n001,Main,8';
 }
 function data(){return Object.fromEntries(roles.map(s=>[s,$('text-'+s).value]))}
 function discardOtherSample(editedRole){
  // A real upload/paste must not quietly compare against untouched fictional
  // inputs. Keep the edited role and any other user inputs, clear only demo roles.
  let cleared=false;
  for(const s of roles)if(s!==editedRole&&origins[s]==='sample'){
   loads[s]++;$('text-'+s).value='';$('name-'+s).textContent='No file selected';$('file-'+s).value='';origins[s]='empty';cleared=true;
  }
  origins[editedRole]='local';
  return cleared;
 }
 function run(jump=false){
  resetResult(false);
  try{if(roles.some(s=>origins[s]==='sample')&&!roles.every(s=>origins[s]==='sample'))throw new G.InputError('Do not mix fictional sample and local snapshots. Load three corresponding files.');report=G.compile(data(),$('profile').value);render();message('Compared '+report.rows.length+' exact item/location keys. Review any exceptions before stock changes.');if(jump)jumpTo('review')}
  catch(e){message((e.line?'Line '+e.line+' · ':'')+e.message,true)}
 }
 function loadDemo(jump=true){
  if(roles.some(s=>$('text-'+s).value.trim())&&!confirm('Replace the current in-memory inputs with the synthetic example?'))return;
  clearMovementInputs();
  for(const role of roles){loads[role]++;origins[role]='sample';$('text-'+role).value=examples[$('profile').value][role];$('name-'+role).textContent='Synthetic '+role+'.csv';$('file-'+role).value=''}
  run(jump);
 }
 const qty=q=>q===null?'—':q.kind==='number'?String(q.value):q.kind==='not-stocked'?'Not stocked':q.kind==='blank'?'Blank':'Invalid';
 const signed=n=>n===null?'—':n>0?'+'+n:String(n);
 function badge(state){return el('span','pill '+G.STATES[state].tone,G.STATES[state].label)}
 function render(){
  $('empty').hidden=true;$('result-body').hidden=false;
  const r=report;
  $('run-label').textContent=r.complete?(roles.every(s=>origins[s]==='sample')?'Synthetic sample · review':'Compared · review required'):'Incomplete inputs';$('run-label').className='pill '+(r.complete?'green':'red');
  $('coverage').textContent='Source rows: '+roles.map(s=>s+' '+r.sourceCounts[s]).join(' · ')+'. '+(r.complete?'All rows had a usable identity; conflicts and missing quantities still require review.':r.unkeyedTotal+' row(s) lacked usable identity and could not be compared. Fix source files; coverage is incomplete.')+' Timing, movements and unit basis are not independently verified.';
  $('coverage').dataset.warning=String(!r.complete);
  const stats=$('stats');stats.replaceChildren();
  const groups=[['Compared keys',r.rows.length,'neutral'],['Ledger changed',r.counts.conflict,'red'],['Identity / invalid',r.counts.identity+r.counts.invalid,'red'],['Count discrepancy',r.counts.variance,'blue'],['Three-way match',r.counts.matched,'green'],['Missing / not counted',r.counts.missing+r.counts.uncounted,'amber'],['Not stocked',r.counts.unstocked,'amber']];
  for(const [label,n,tone] of groups){const card=el('div','stat');card.dataset.tone=tone;card.append(el('small','',label),el('strong','',String(n)));stats.append(card)}
  const loc=$('locations');loc.replaceChildren();
  for(const l of r.locationSummary.slice(0,100)){
   const row=el('div','location-row'),name=el('div','location-name',l.location),bar=el('div','bar'),total=Object.values(l.counts).reduce((a,b)=>a+b,0);
   name.title=l.location;
   for(const state of G.ORDER){if(!l.counts[state])continue;const block=el('span',G.STATES[state].tone);block.style.flexGrow=l.counts[state];block.title=G.STATES[state].label+': '+l.counts[state];bar.append(block)}
   bar.setAttribute('aria-label',G.ORDER.map(s=>G.STATES[s].label+' '+l.counts[s]).join(', '));row.append(name,bar,el('div','location-total',(total-l.counts.matched)+' / '+total+' review'));loc.append(row);
  }
  if(r.locationSummary.length>100)loc.append(el('p','minor','First 100 locations shown; all locations are in the JSON report.'));
  const states=$('state-filter');states.replaceChildren(new Option('Needs review','attention'),new Option('All statuses','all'));
  for(const s of G.ORDER)states.append(new Option(G.STATES[s].label,s));
  const locations=$('location-filter');locations.replaceChildren(new Option('All locations',''));for(const l of r.locationSummary.slice(0,500))locations.append(new Option(l.location,l.location));if(r.locationSummary.length>500)locations.append(new Option('First 500 shown · search other locations','__display_only__',false,false));if(r.locationSummary.length>500)locations.lastElementChild.disabled=true;
  $('state-filter').value='attention';$('search').value='';pageIndex=0;$('details').hidden=true;
  const issues=$('issues');issues.replaceChildren();const sourceIssues=[];
  for(const s of roles){for(const item of r.issues[s].unkeyed)sourceIssues.push(s+' line '+item.line+': '+item.reason);for(const item of r.issues[s].warnings)sourceIssues.push(s+' line '+item.line+': '+item.reason)}
  if(sourceIssues.length){issues.hidden=false;issues.append(el('strong','','Source-level issues ('+sourceIssues.length+')'));const ul=el('ul');for(const v of sourceIssues.slice(0,30))ul.append(el('li','',v));issues.append(ul);if(sourceIssues.length>30)issues.append(el('span','','Additional issues in exact JSON report.'))}else issues.hidden=true;
  renderTable();
 }
 function filtered(){
  const status=$('state-filter').value,loc=$('location-filter').value,q=$('search').value.trim().toLowerCase();
  return report.rows.filter(r=>(status==='all'||(status==='attention'?r.state!=='matched':r.state===status))&&(!loc||r.location===loc)&&(!q||r.parts.join(' ').toLowerCase().includes(q)));
 }
 function renderTable(){
  if(!report)return;
  const rows=filtered(),max=Math.max(0,Math.ceil(rows.length/pageSize)-1);pageIndex=Math.min(pageIndex,max);
  const dst=$('rows');dst.replaceChildren();
  for(const r of rows.slice(pageIndex*pageSize,(pageIndex+1)*pageSize)){
   const tr=el('tr'),td=el('td'),button=el('button','row-btn',r.item);button.type='button';button.setAttribute('aria-label','Inspect '+r.item+' at '+r.location);button.addEventListener('click',()=>showDetails(r));
   td.append(button,el('small','',r.location));tr.append(td);
   for(const v of [qty(r.baseline),qty(r.count),qty(r.current),signed(r.drift),signed(r.variance)])tr.append(el('td','',v));
   const status=el('td');status.append(badge(r.state));tr.append(status);dst.append(tr);
  }
  if(!rows.length){const tr=el('tr'),td=el('td','','No rows match this filter.');td.colSpan=7;tr.append(td);dst.append(tr)}
  $('page-info').textContent=rows.length?('Showing '+(pageIndex*pageSize+1)+'–'+Math.min((pageIndex+1)*pageSize,rows.length)+' of '+rows.length):'0 rows';
  $('prev').disabled=pageIndex===0;$('next').disabled=pageIndex>=max;
 }
 function showDetails(r){
  const details=$('details');details.hidden=false;details.replaceChildren();
  const h=el('h3','',r.item+' · '+r.location);details.append(h,badge(r.state),el('p','',G.STATES[r.state].description));
  const list=el('ul');
  for(const role of roles){const rs=r.sourceRows[role],li=el('li');li.textContent=role+': '+(rs.length?rs.map(v=>'line '+v.line+' = '+JSON.stringify(v.quantity)+(v.sku!==null?' (SKU '+JSON.stringify(v.sku)+')':'')).join(' · '):'No matching row');list.append(li)}
  details.append(list);
  if(r.flags.length){const extra=el('ul');for(const f of r.flags)extra.append(el('li','',f.message));details.append(extra)}
  details.append(el('p','minor','Exact key: '+JSON.stringify(r.parts)+'; variance is count − baseline, not a suggested adjustment.'));
 }
 function download(name,text,type){const uri=URL.createObjectURL(new Blob([text],{type}));const a=el('a');a.href=uri;a.download=name;document.body.append(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(uri),1200)}
 function jumpTo(id){const node=$(id);if(!node)return;node.focus({preventScroll:true});node.scrollIntoView({block:'start',behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth'})}
 function movementMessage(text,error=false){$('movement-message').textContent=text;$('movement-message').dataset.error=String(error)}
 function resetMovementResult(){
  movementReport=null;movementPage=0;$('movement-results').hidden=true;$('movement-details').hidden=true;
  $('movement-state').textContent='Not replayed';$('movement-state').className='pill neutral';
 }
 function clearMovementInputs(){
  movementLoad++;movementOrigin='empty';$('movement-text').value='';$('movement-before').value='';$('movement-current').value='';
  $('movement-file').value='';$('movement-filename').textContent='No movement file selected';
  resetMovementResult();movementMessage('');
 }
 function movementInputIsLocal(){
  if(movementOrigin==='sample'){$('movement-before').value='';$('movement-current').value=''}
  let cleared=false;
  for(const r of roles)if(origins[r]==='sample'){loads[r]++;origins[r]='empty';$('text-'+r).value='';$('name-'+r).textContent='No file selected';$('file-'+r).value='';cleared=true}
  movementOrigin='local';if(cleared)resetResult(false);else resetMovementResult();
  return cleared;
 }
 function replayMovement(jump=true){
  resetMovementResult();
  try{
   const baseSample=roles.some(s=>origins[s]==='sample');
   if(baseSample!== (movementOrigin==='sample')||baseSample&&!roles.every(s=>origins[s]==='sample'))throw new G.InputError('Do not mix fictional and local snapshots or movement logs.');
   if(!report){run(false);if(!report)throw new G.InputError('Correct all three original snapshot inputs before replaying movement evidence.')}
   movementReport=M.replay(data(),$('profile').value,$('movement-text').value,{baselineAt:$('movement-before').value,currentAt:$('movement-current').value});
   renderMovement();movementMessage('Reviewed '+movementReport.eventSourceRows+' supplied movement rows. The original three-way findings remain unchanged.');
   if(jump)jumpTo('movement-results');
  }catch(e){movementMessage((e.line?'Line '+e.line+' · ':'')+e.message,true)}
 }
 function movementBadge(state){return el('span','pill '+M.STATES[state].tone,M.STATES[state].label)}
 function renderMovement(){
  const r=movementReport;$('movement-results').hidden=false;
  $('movement-state').textContent=movementOrigin==='sample'?'Synthetic replay · review':'Evidence reviewed';$('movement-state').className='pill '+(r.identityCoverage?'neutral':'red');
  const cov=$('movement-coverage');cov.dataset.warning=String(!r.identityCoverage);
  cov.textContent=r.eventSourceRows+' movement source row(s) · '+r.rows.length+' exact keys. '+(!r.identityCoverage?'Unkeyed source evidence: replay held for every key. ':'Only arithmetic consistency of supplied movement rows is evaluated; missing offsetting events can still cancel. ')+'No stock update or completeness assertion.';
  const stats=$('movement-stats');stats.replaceChildren();
  for(const key of M.ORDER){const card=el('div','stat');card.dataset.tone=M.STATES[key].tone;card.append(el('small','',M.STATES[key].label),el('strong','',String(r.stats[key])));stats.append(card)}
  const filter=$('movement-filter');filter.replaceChildren(new Option('All findings','all'));for(const s of M.ORDER)filter.append(new Option(M.STATES[s].label,s));
  $('movement-search').value='';movementPage=0;$('movement-details').hidden=true;
  const issues=$('movement-issues');issues.replaceChildren();issues.hidden=r.identityCoverage;
  if(!r.identityCoverage){issues.append(el('strong','','Unkeyed evidence — replay held'));const list=el('ul');if(r.unkeyedSnapshotRows)list.append(el('li','',r.unkeyedSnapshotRows+' original snapshot row(s) lacked usable keys. See original review.'));for(const x of r.unkeyedMovementRows.slice(0,30))list.append(el('li','','Movement line '+x.line+': '+x.reason));issues.append(list);if(r.unkeyedMovementRows.length>30)issues.append(el('span','','Additional source issues are in the exact JSON.'))}
  renderMovementTable();
 }
 const number=v=>v===null?'—':String(v);
 function movementFiltered(){
  const state=$('movement-filter').value,query=$('movement-search').value.trim().toLowerCase();
  return movementReport.rows.filter(x=>(state==='all'||x.state===state)&&(!query||x.parts.join(' ').toLowerCase().includes(query)));
 }
 function renderMovementTable(){
  if(!movementReport)return;
  const rows=movementFiltered(),max=Math.max(0,Math.ceil(rows.length/pageSize)-1);movementPage=Math.min(movementPage,max);
  const dst=$('movement-rows');dst.replaceChildren();
  for(const r of rows.slice(movementPage*pageSize,(movementPage+1)*pageSize)){
   const tr=el('tr'),td=el('td'),button=el('button','row-btn',r.item);button.type='button';button.setAttribute('aria-label','Inspect movement '+r.item+' at '+r.location);button.addEventListener('click',()=>showMovementDetails(r));
   td.append(button,el('small','',r.location));tr.append(td);
   for(const v of [number(r.baseline)+' → '+number(r.current),signed(r.net),number(r.replayed),signed(r.residual),signed(r.timedVariance)])tr.append(el('td','',v));
   const status=el('td');status.append(movementBadge(r.state));tr.append(status);dst.append(tr);
  }
  if(!rows.length){const tr=el('tr'),td=el('td','','No keys match this filter.');td.colSpan=7;tr.append(td);dst.append(tr)}
  $('movement-page-info').textContent=rows.length?'Showing '+(movementPage*pageSize+1)+'–'+Math.min((movementPage+1)*pageSize,rows.length)+' of '+rows.length:'0 rows';
  $('movement-prev').disabled=movementPage===0;$('movement-next').disabled=movementPage>=max;
 }
 function showMovementDetails(r){
  const d=$('movement-details');d.hidden=false;d.replaceChildren();
  d.append(el('h3','',r.item+' · '+r.location),movementBadge(r.state),el('p','minor','Original three-way finding: '+(r.baseState?G.STATES[r.baseState].label:'No matching snapshot key')+'. Original finding remains in effect; this view never authorizes an adjustment.'));
  const proof=el('div','proof-flow');
  const steps=[['Baseline',number(r.baseline),'Observed before export'],['Reconstructed at count',number(r.expectedAtCount),r.preCountNet===null?'Timing/coverage unresolved':'In-window pre-count net '+signed(r.preCountNet)+' · counted '+number(r.physicalCount)],['Replay end',number(r.replayed),r.net===null?'Replay held':'Total logged net '+signed(r.net)],['Current / residual',number(r.current),r.residual===null?'Residual withheld':'Observed minus replay '+signed(r.residual)]];
  for(const [label,value,caption] of steps){const card=el('div','proof-step');card.append(el('small','',label),el('strong','',value),el('p','',caption));proof.append(card)}
  d.append(proof);
  if(r.timedVariance!==null)d.append(el('p','evidence-info','Timed count variance: '+signed(r.timedVariance)+' (count − reconstructed ledger at the count time; not an adjustment instruction).'));
  if(r.residual!==null&&r.residual!==0)d.append(el('p','evidence-warning','Unexplained residual: '+signed(r.residual)+'. The supplied movement sum does not reproduce the current ledger; count-time comparison was withheld.'));
  const notes=el('ul','movement-notes');for(const v of r.notes)notes.append(el('li','',v.message));d.append(notes);
  d.append(el('p','minor','Count time: '+(r.countAt||'not supplied')+'. Snapshot source lines: '+(r.sourceLines?roles.map(s=>s+' '+(r.sourceLines[s].join(', ')||'none')).join(' · '):'none')+'.'));
  d.append(el('h4','','Source movement rows ('+r.events.length+')'),el('p','minor','Shown in effective-time order for review only. Events at the same instant do not establish internal transaction order.'));
  for(const e of r.events.slice(0,50)){
   const card=el('div','event-evidence');card.append(el('strong','',e.eventId+' · '+e.kind+' · '+(e.delta===null?'invalid delta':signed(e.delta))),
   el('small','','Line '+e.line+' · effective '+e.effectiveAt+' · recorded '+e.recordedAt+(e.transferId?' · pair '+e.transferId:'')),
   el('span','pill '+(e.scope==='held'?'red':e.scope==='inside'?'blue':'neutral'),e.scope));
   if(e.issues.length){const ul=el('ul','movement-notes');for(const v of e.issues)ul.append(el('li','',v.message));card.append(ul)}d.append(card);
  }
  if(r.events.length>50)d.append(el('p','minor','First 50 source events shown; the exact JSON includes all.'));
  if(!r.events.length)d.append(el('p','minor','No movement rows match this exact key.'));
 }
 function loadMovementDemo(){
  if(roles.some(s=>$('text-'+s).value.trim())&&!confirm('Replace all current input roles with the fictional movement lab example?'))return;
  clearMovementInputs();$('profile').value='generic';formatHelp();
  const b='sku,location,on_hand\n001,North,10\n001,South,12\n002,North,5\n003,East,6\n004,East,4\n005,Mid,9\n007,North,8\n007,East,2\n008,East,10\n';
  const at='2026-01-15T10:05:00Z';
  const c='sku,location,counted,count_at\n'+[['001','North',8],['001','South',12],['002','North',4],['003','East',6],['004','East',4],['005','Mid',8],['007','North',6],['007','East',4],['008','East',9]].map(x=>x.join(',')+','+at).join('\n')+'\n';
  const n='sku,location,on_hand\n001,North,7\n001,South,12\n002,North,2\n003,East,4\n004,East,4\n005,Mid,7\n007,North,6\n007,East,4\n008,East,9\n';
  const ev=(id,sku,loc,eff,rec,kind,delta,transfer='')=>[id,sku,loc,'2026-01-15T'+eff+':00Z','2026-01-15T'+rec+':00Z',kind,delta,transfer].join(',');
  const movement='event_id,sku,location,effective_at,recorded_at,kind,delta,transfer_id\n'+[
    ev('S01','001','North','10:02','10:02','shipment',-2),ev('S02','001','North','10:08','10:08','shipment',-1),
    ev('S03','002','North','10:06','10:06','shipment',-1),ev('T01','003','East','10:02','10:02','transfer',-2,'PAIR-MISSING'),
    ev('DUP','004','East','10:01','10:01','adjustment',1),ev('DUP','004','East','10:02','10:02','adjustment',-1),
    ev('TIE','005','Mid','10:05','10:05','shipment',-2),
    ev('T07A','007','North','10:03','10:03','transfer',-2,'PAIR-07'),ev('T07B','007','East','10:03','10:03','transfer',2,'PAIR-07'),
    ev('LATE','008','East','09:59','10:02','shipment',-1)
  ].join('\n')+'\n';
  for(const role of roles){loads[role]++;origins[role]='sample';$('text-'+role).value={baseline:b,count:c,current:n}[role];$('name-'+role).textContent='Synthetic movement lab '+role+'.csv';$('file-'+role).value=''}
  movementOrigin='sample';$('movement-before').value='2026-01-15T10:00:00Z';$('movement-current').value='2026-01-15T10:10:00Z';$('movement-text').value=movement;$('movement-filename').textContent='Synthetic movement log';
  run(false);replayMovement(false);
  const selected=movementReport?.rows.find(r=>r.parts[0]==='001'&&r.location==='North');if(selected)showMovementDetails(selected);
  jumpTo('movement-results');
 }
 $('movement-results').tabIndex=-1;
 $('movement-demo').addEventListener('click',loadMovementDemo);
 $('movement-run').addEventListener('click',()=>replayMovement(true));
 $('movement-export').addEventListener('click',()=>{if(movementReport)download('stocktake-movement-evidence-review.json',JSON.stringify(movementReport,null,2),'application/json;charset=utf-8')});
 $('movement-clear').addEventListener('click',()=>{clearMovementInputs();movementMessage('Movement input cleared.')});
 for(const id of ['movement-before','movement-current'])$(id).addEventListener('input',()=>{resetMovementResult();movementMessage('Snapshot time changed; replay again.')});
 $('movement-text').addEventListener('input',()=>{movementLoad++;const cleared=movementInputIsLocal();$('movement-filename').textContent='Pasted / edited locally';movementMessage(cleared?'Fictional snapshot roles cleared. Load corresponding snapshots.':'Movement input changed; replay again.')});
 $('movement-file').addEventListener('change',async e=>{
  const f=e.target.files?.[0];e.target.value='';if(!f)return;
  const stamp=++movementLoad,cleared=movementInputIsLocal();$('movement-text').value='';$('movement-filename').textContent='Loading local CSV…';
  if(f.size>G.LIMIT.bytes){$('movement-filename').textContent='Rejected file';movementMessage('Movement CSV exceeds 5 MiB.',true);return}
  try{const text=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer());if(stamp!==movementLoad)return;$('movement-text').value=text;$('movement-filename').textContent=f.name+' · '+Math.ceil(f.size/1024)+' KiB';movementMessage(cleared?'Loaded movement log. Fictional snapshots cleared; load corresponding real observations.':'Loaded local movement log; replay when ready.')}
  catch{if(stamp===movementLoad){$('movement-filename').textContent='Rejected file';movementMessage('Movement file must be valid UTF-8 CSV.',true)}}
 });
 for(const id of ['movement-filter','movement-search'])$(id).addEventListener(id==='movement-search'?'input':'change',()=>{movementPage=0;$('movement-details').hidden=true;renderMovementTable()});
 $('movement-prev').addEventListener('click',()=>{movementPage--;$('movement-details').hidden=true;renderMovementTable()});$('movement-next').addEventListener('click',()=>{movementPage++;$('movement-details').hidden=true;renderMovementTable()});
 $('template-timed').addEventListener('click',()=>{try{download('stocktake-timed-count-template.csv',G.templateCSV($('text-baseline').value,$('profile').value,{timed:true}),'text/csv;charset=utf-8');message('Timed count template generated. Fill counted and exact count_at; preserve token/hints.')}catch(e){message((e.line?'Line '+e.line+' · ':'')+e.message,true)}});
 for(const role of roles){
  $('file-'+role).addEventListener('change',async e=>{
   const f=e.target.files?.[0];e.target.value='';if(!f)return;
   const stamp=++loads[role];
   const cleared=discardOtherSample(role);
   // A rejected or in-flight replacement never leaves an old snapshot/report
   // looking current. Clear that source, and require a fresh comparison.
   $('text-'+role).value='';$('name-'+role).textContent='Loading local CSV…';resetResult();
   if(f.size>G.LIMIT.bytes){$('name-'+role).textContent='Rejected file';message('Rejected '+role+': maximum 5 MiB.',true);return}
   try{
    const text=new TextDecoder('utf-8',{fatal:true}).decode(await f.arrayBuffer());
    if(stamp!==loads[role])return;
    $('text-'+role).value=text;$('name-'+role).textContent=f.name+' · '+Math.ceil(f.size/1024)+' KiB';resetResult();message('Loaded '+role+'. '+(cleared?'Other fictional inputs cleared. Load corresponding snapshots.':'Inputs are local; run the comparison when ready.'));
   }catch{if(stamp===loads[role]){$('name-'+role).textContent='Rejected file';message('Rejected '+role+': file must be valid UTF-8 CSV.',true)}}
  });
  $('text-'+role).addEventListener('input',()=>{loads[role]++;const cleared=discardOtherSample(role);$('name-'+role).textContent='Pasted / edited locally';resetResult();message(cleared?'Other fictional inputs cleared. Load corresponding snapshots.':'Inputs changed. Run a new comparison.')});
 }
 $('profile').addEventListener('change',()=>{for(const s of roles)loads[s]++;formatHelp();resetResult();message('Format changed. Confirm or replace existing input columns before running.')});
 $('demo').addEventListener('click',()=>loadDemo(true));$('analyze').addEventListener('click',()=>run(true));
 $('clear').addEventListener('click',()=>{if(!roles.some(s=>$('text-'+s).value)||confirm('Clear all locally loaded input text and results?')){clearMovementInputs();for(const s of roles){loads[s]++;origins[s]='empty';$('text-'+s).value='';$('name-'+s).textContent='No file selected';$('file-'+s).value=''}resetResult();message('Local inputs cleared.')}})
 $('template').addEventListener('click',()=>{try{download('stocktake-count-template.csv',G.templateCSV($('text-baseline').value,$('profile').value),'text/csv;charset=utf-8');message('Count template generated. Fill counted only; preserve count_key.') }catch(e){message((e.line?'Line '+e.line+' · ':'')+e.message,true)}});
 $('export-json').addEventListener('click',()=>{if(report)download('stocktake-review.json',JSON.stringify(report,null,2),'application/json;charset=utf-8')});
 $('export-csv').addEventListener('click',()=>{if(report)download('stocktake-review-only.csv',G.reviewCSV(report),'text/csv;charset=utf-8')});
 for(const name of ['state-filter','location-filter','search'])$(name).addEventListener(name==='search'?'input':'change',()=>{pageIndex=0;$('details').hidden=true;renderTable()});
 $('prev').addEventListener('click',()=>{pageIndex--;$('details').hidden=true;renderTable()});$('next').addEventListener('click',()=>{pageIndex++;$('details').hidden=true;renderTable()});
 $('theme').addEventListener('click',()=>{dark=!dark;document.documentElement.dataset.theme=dark?'dark':'light';$('theme').textContent=dark?'Light mode':'Dark mode'});
 formatHelp();loadDemo(false);
})();
