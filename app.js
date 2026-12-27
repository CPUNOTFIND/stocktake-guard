'use strict';
(()=>{
 const G=window.StocktakeGuard,$=id=>document.getElementById(id),roles=G.SOURCES;
 const el=(tag, cls, text)=>{const n=document.createElement(tag);if(cls)n.className=cls;if(text!==undefined)n.textContent=text;return n};
 let report=null, pageIndex=0, dark=false, loads={baseline:0,count:0,current:0}, origins={baseline:'empty',count:'empty',current:'empty'};
 const pageSize=30;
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
 function resetResult(){
  report=null;pageIndex=0;$('result-body').hidden=true;$('empty').hidden=false;
  $('run-label').textContent='Awaiting analysis';$('run-label').className='pill neutral';
 }
 function formatHelp(){
  const isShop=$('profile').value==='shopify';
  $('format-help').textContent=isShop?'Shopify All states only: Handle, Option 1/2/3 Value, Location, On hand (current). Keep all three option columns (unused options blank). Count sheet uses the same identity + counted. Available-only CSVs and edited On hand (new) snapshots are not treated as safe.':'Generic: ledger columns sku, location, on_hand; count columns sku, location, counted. Exact text keys preserve leading zeros. The generated count_key template is also accepted.';
  $('text-baseline').placeholder=isShop?'Handle,Option 1 Value,Option 2 Value,Option 3 Value,Location,On hand (current)':'sku,location,on_hand\n001,Main,10';
  $('text-current').placeholder=$('text-baseline').placeholder;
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
 function run(){
  resetResult();
  try{if(roles.some(s=>origins[s]==='sample')&&!roles.every(s=>origins[s]==='sample'))throw new G.InputError('Do not mix fictional sample and local snapshots. Load three corresponding files.');report=G.compile(data(),$('profile').value);render();message('Compared '+report.rows.length+' exact item/location keys. Review any exceptions before stock changes.')}
  catch(e){message((e.line?'Line '+e.line+' · ':'')+e.message,true)}
 }
 function loadDemo(){
  if(roles.some(s=>$('text-'+s).value.trim())&&!confirm('Replace the current in-memory inputs with the synthetic example?'))return;
  for(const role of roles){loads[role]++;origins[role]='sample';$('text-'+role).value=examples[$('profile').value][role];$('name-'+role).textContent='Synthetic '+role+'.csv';$('file-'+role).value=''}
  run();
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
 $('demo').addEventListener('click',loadDemo);$('analyze').addEventListener('click',run);
 $('clear').addEventListener('click',()=>{if(!roles.some(s=>$('text-'+s).value)||confirm('Clear all locally loaded input text and results?')){for(const s of roles){loads[s]++;origins[s]='empty';$('text-'+s).value='';$('name-'+s).textContent='No file selected';$('file-'+s).value=''}resetResult();message('Local inputs cleared.')}})
 $('template').addEventListener('click',()=>{try{download('stocktake-count-template.csv',G.templateCSV($('text-baseline').value,$('profile').value),'text/csv;charset=utf-8');message('Count template generated. Fill counted only; preserve count_key.') }catch(e){message((e.line?'Line '+e.line+' · ':'')+e.message,true)}});
 $('export-json').addEventListener('click',()=>{if(report)download('stocktake-review.json',JSON.stringify(report,null,2),'application/json;charset=utf-8')});
 $('export-csv').addEventListener('click',()=>{if(report)download('stocktake-review-only.csv',G.reviewCSV(report),'text/csv;charset=utf-8')});
 for(const name of ['state-filter','location-filter','search'])$(name).addEventListener(name==='search'?'input':'change',()=>{pageIndex=0;$('details').hidden=true;renderTable()});
 $('prev').addEventListener('click',()=>{pageIndex--;$('details').hidden=true;renderTable()});$('next').addEventListener('click',()=>{pageIndex++;$('details').hidden=true;renderTable()});
 $('theme').addEventListener('click',()=>{dark=!dark;document.documentElement.dataset.theme=dark?'dark':'light';$('theme').textContent=dark?'Light mode':'Dark mode'});
 formatHelp();loadDemo();
})();
