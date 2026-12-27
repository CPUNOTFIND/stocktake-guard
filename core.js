/* Stocktake Guard — exact local three-snapshot reconciliation. MIT. */
'use strict';
(function(root,factory){
 const api=factory();
 if(typeof module==='object'&&module.exports)module.exports=api;
 else root.StocktakeGuard=api;
})(typeof globalThis!=='undefined'?globalThis:this,function(){
 const LIMIT={bytes:5*1024*1024,chars:5*1024*1024,rows:50000,columns:80,cells:1000000,cell:4096,keyPart:160,qty:1000000000};
 const SOURCES=['baseline','count','current'];
 const STATES={
  conflict:{label:'Ledger changed',tone:'red',description:'Baseline and current ledger differ. Investigate movements before using the count.'},
  identity:{label:'Identity review',tone:'red',description:'Duplicate key, lookalike identity, changed SKU or stale count key. Do not merge.'},
  invalid:{label:'Invalid quantity',tone:'red',description:'A required quantity is malformed or outside supported bounds.'},
  unstocked:{label:'Not stocked',tone:'amber',description:'An inventory state is not a numeric on-hand balance.'},
  missing:{label:'Missing ledger',tone:'amber',description:'Baseline or current row is absent. Absence is not zero.'},
  uncounted:{label:'Not counted',tone:'amber',description:'No explicit physical quantity was supplied.'},
  variance:{label:'Count discrepancy',tone:'blue',description:'Ledger snapshots agree; count differs. Review timing and movements before any adjustment.'},
  matched:{label:'Three-way match',tone:'green',description:'All three observed quantities agree.'}
 };
 const ORDER=['identity','invalid','conflict','missing','unstocked','uncounted','variance','matched'];
 class InputError extends Error {constructor(message,line=null){super(message);this.name='InputError';this.line=line}}
 function parseCSV(text) {
  if(typeof text!=='string'||text.length>LIMIT.chars)throw new InputError('File exceeds the supported character limit.');
  if(typeof TextEncoder!=='undefined'&&new TextEncoder().encode(text).length>LIMIT.bytes)throw new InputError('File exceeds the 5 MiB UTF-8 limit.');
  if(text.charCodeAt(0)===0xfeff)text=text.slice(1);
  if(text.includes('\0'))throw new InputError('NUL characters are not accepted.');
  let line=1,start=1,field='',row=[],state='start',records=[],cells=0,touched=false;
  const append=c=>{field+=c;if(field.length>LIMIT.cell)throw new InputError('Cell exceeds the supported length.',line)};
  const push=()=>{row.push(field);field='';if(row.length>LIMIT.columns||++cells>LIMIT.cells)throw new InputError('File exceeds the column or total-cell limit.',line)};
  const finish=()=>{if(touched||row.length||field!==''){push();records.push({line:start,cells:row});if(records.length>LIMIT.rows+1)throw new InputError('File exceeds the 50,000 data-row limit.',line)}row=[];field='';state='start';touched=false;start=line+1};
  for(let i=0;i<text.length;i++){
   const c=text[i],nl=c==='\r'||c==='\n';
   if(state==='quoted'){
    if(c==='"'){if(text[i+1]==='"'){append('"');i++}else state='after'}
    else if(nl){if(c==='\r'&&text[i+1]==='\n'){append('\r\n');i++}else append(c);line++}
    else append(c);
   }else if(state==='after'){
    if(c===','){push();state='start';touched=true}
    else if(nl){finish();if(c==='\r'&&text[i+1]==='\n')i++;line++}
    else throw new InputError('Unexpected character after a closing quote.',line);
   }else if(c===','){push();state='start';touched=true}
   else if(nl){finish();if(c==='\r'&&text[i+1]==='\n')i++;line++}
   else if(c==='"'){if(state!=='start')throw new InputError('Quote inside an unquoted field.',line);state='quoted';touched=true}
   else {append(c);state='plain';touched=true}
  }
  if(state==='quoted')throw new InputError('Unclosed quoted field.',line);
  if(touched||row.length||field!=='')finish();
  if(!records.length)throw new InputError('CSV has no header.');
  const header=records.shift(), names=header.cells.map(x=>x.trim().toLowerCase());
  if(names.some(x=>!x))throw new InputError('Blank header name.',header.line);
  if(new Set(names).size!==names.length)throw new InputError('Duplicate header after trimming/case folding.',header.line);
  for(const r of records)if(r.cells.length!==names.length)throw new InputError('Record has a different field count from the header.',r.line);
  return {header:header.cells,names,rows:records};
 }
 const generic={keyNames:['sku','location'],groups:[['sku'],['location']],required:[true,true],ledger:['on_hand'],count:['counted'],stocked:false};
 const shopify={keyNames:['Handle','Option 1 Value','Option 2 Value','Option 3 Value','Location'],groups:[['handle'],['option 1 value','option1 value'],['option 2 value','option2 value'],['option 3 value','option3 value'],['location']],required:[true,true,false,false,true],ledger:['on hand (current)'],count:['counted'],stocked:true};
 const PROFILE={generic,shopify};
 const jsonKey=parts=>JSON.stringify(parts);
 const itemLabel=(profile,parts)=>profile==='shopify'?parts.slice(0,-1).filter(Boolean).join(' / '):parts[0];
 const fold=parts=>JSON.stringify(parts.map(s=>s.normalize('NFKC').trim().toLowerCase()));
 function index(names,aliases,required=true) {
  const found=aliases.map(x=>names.indexOf(x)).filter(i=>i>=0);
  if(found.length>1)throw new InputError('Ambiguous equivalent columns: '+aliases.join(' / ')+'.');
  if(!found.length){if(required)throw new InputError('Required column missing: '+aliases[0]+'.');return -1}
  return found[0];
 }
 function validateKey(parts,p){
  return Array.isArray(parts)&&parts.length===p.groups.length&&parts.every((v,i)=>typeof v==='string'&&v.length<=LIMIT.keyPart&&(!v.isWellFormed||v.isWellFormed())&&!/[\u0000-\u001f\u007f]/.test(v)&&(!p.required[i]||v.trim()!==''))&&
    !(p===shopify&&((parts[3]!==''&&parts[2]==='')||(!/^[a-z0-9][a-z0-9-]*$/i.test(parts[0]))));
 }
 function parseQty(raw,role,allowNotStocked){
  const t=raw.trim();
  if(t==='')return {kind:'blank',raw};
  if(allowNotStocked&&role!=='count'&&t.toLowerCase()==='not stocked')return {kind:'not-stocked',raw};
  if(!/^-?[0-9]+$/.test(t))return {kind:'invalid',raw};
  const n=Number(t);
  if(!Number.isSafeInteger(n)||Math.abs(n)>LIMIT.qty||(role==='count'&&n<0))return {kind:'invalid',raw};
  return {kind:'number',value:n===0?0:n,raw};
 }
 function tokenFor(profile,parts,base){
  return 'K1:'+encodeURIComponent(JSON.stringify([profile,parts,base.kind==='number'?base.value:'not-stocked']));
 }
 function readToken(raw,profile,p){
  if(!raw.startsWith('K1:')||raw.length>LIMIT.cell)throw new InputError('Invalid count-template key.');
  let data;try{data=JSON.parse(decodeURIComponent(raw.slice(3)))}catch{throw new InputError('Invalid count-template key.')}
  if(!Array.isArray(data)||data.length!==3||data[0]!==profile||!validateKey(data[1],p)||
    !(data[2]==='not-stocked'||Number.isSafeInteger(data[2])&&Math.abs(data[2])<=LIMIT.qty))throw new InputError('Count-template key does not match this profile.');
  return {parts:data[1],baseline:data[2]};
 }
 function load(text,profile,role) {
  const p=PROFILE[profile];if(!p||!SOURCES.includes(role))throw new InputError('Unsupported profile or input role.');
  const csv=parseCSV(text), q=index(csv.names,role==='count'?p.count:p.ledger), tokenIndex=role==='count'?index(csv.names,['count_key'],false):-1;
  let keyIndexes=[];
  if(tokenIndex>=0){
   if(p.groups.some(g=>g.some(n=>csv.names.includes(n))))throw new InputError('Count template must not mix count_key with raw identity columns.');
  }else keyIndexes=p.groups.map(g=>index(csv.names,g)); // explicit all Shopify option columns, blank optional values
  const hintIndexes=tokenIndex>=0?Object.fromEntries(['item_hint','location_hint','baseline_hint'].map(h=>[h,index(csv.names,[h],false)])):null;
  const skuIndex=p===shopify?index(csv.names,['sku'],false):-1,
    latestNew=p===shopify&&role!=='count'?index(csv.names,['on hand (new)'],false):-1;
  const countAtIndex=role==='count'?index(csv.names,['count_at'],false):-1;
  const byKey=new Map(),unkeyed=[],warnings=[];
  for(const row of csv.rows){
   let parts,token=null;
   try{
    if(tokenIndex>=0){token=readToken(row.cells[tokenIndex],profile,p);parts=token.parts}
    else parts=keyIndexes.map(i=>row.cells[i]);
    if(!validateKey(parts,p))throw new InputError('Missing or unsupported identity component.');
   }catch(e){unkeyed.push({line:row.line,reason:e instanceof InputError?e.message:'Invalid identity.'});continue}
   const key=jsonKey(parts), qty=parseQty(row.cells[q],role,p.stocked);
   const expectedHints=token?{item_hint:'text:'+itemLabel(profile,parts),location_hint:'text:'+parts.at(-1),baseline_hint:token.baseline==='not-stocked'?'Not stocked':String(token.baseline)}:null;
   const hintsMismatch=token?Object.keys(hintIndexes).filter(h=>hintIndexes[h]>=0&&row.cells[hintIndexes[h]]!==expectedHints[h]):[];
   const value={line:row.line,parts,qty,templateBaseline:token?.baseline??null,templateHintsMismatch:hintsMismatch,
    sku:skuIndex>=0?row.cells[skuIndex]:null,countAtRaw:countAtIndex>=0?row.cells[countAtIndex]:null,
    pending:latestNew>=0&&row.cells[latestNew].trim()!==''};
   if(!byKey.has(key))byKey.set(key,[]);
   byKey.get(key).push(value);
   if(value.pending)warnings.push({line:row.line,reason:'On hand (new) is populated. Use a fresh untouched All states export.'});
  }
  return {role,profile,byKey,unkeyed,warnings,rows:csv.rows.length,tokenMode:tokenIndex>=0};
 }
 function compile(inputs,profile='generic'){
  const tables={};
  for(const role of SOURCES){try{tables[role]=load(inputs[role],profile,role)}catch(e){throw new InputError(role+': '+e.message,e.line??null)}}
  const keys=new Set(SOURCES.flatMap(s=>[...tables[s].byKey.keys()]));
  const look=new Map();
  for(const key of keys){const f=fold(JSON.parse(key));if(!look.has(f))look.set(f,[]);look.get(f).push(key)}
  const issues={};for(const role of SOURCES)issues[role]={unkeyed:tables[role].unkeyed,warnings:tables[role].warnings,rows:tables[role].rows};
  const rows=[];
  for(const key of keys){
   const parts=JSON.parse(key), records=Object.fromEntries(SOURCES.map(s=>[s,tables[s].byKey.get(key)||[]]));
   const b=records.baseline.length===1?records.baseline[0]:null,
         c=records.count.length===1?records.count[0]:null,
         n=records.current.length===1?records.current[0]:null;
   const flags=[];
   for(const s of SOURCES){if(records[s].length>1)flags.push({code:'duplicate-'+s,message:'Multiple '+s+' rows (never summed).'});}
   if(look.get(fold(parts)).length>1)flags.push({code:'lookalike',message:'A distinct identity becomes the same after case/whitespace/Unicode normalization. Exact keys were not merged.'});
   if(parts.some(s=>s!==s.trim()))flags.push({code:'edge-space',message:'Identity has leading/trailing whitespace. Review exact source.'});
   if(profile==='shopify'&&b&&n&&b.sku!==null&&n.sku!==null&&b.sku!==n.sku)flags.push({code:'sku-changed',message:'Informational SKU changed on this exact variant/location key.'});
   if(c?.templateHintsMismatch?.length)flags.push({code:'template-hints',message:'Count template display/baseline hint does not agree with count_key ('+c.templateHintsMismatch.join(', ')+'). Check for column sorting or pasted cells.'});
   if(c&&c.templateBaseline!==null){
    const observed=b?.qty.kind==='number'?b.qty.value:b?.qty.kind==='not-stocked'?'not-stocked':null;
    if(observed===null||observed!==c.templateBaseline)flags.push({code:'template-stale',message:'Count template was generated against a different baseline quantity or missing baseline.'});
   }
   if(b?.pending||n?.pending)flags.push({code:'edited-ledger',message:'A Shopify proposed On hand (new) value is present; obtain a fresh ledger export.'});
   let state;
   const hasIdentity=flags.some(f=>['lookalike','edge-space','sku-changed','template-hints','template-stale','edited-ledger'].includes(f.code)||f.code.startsWith('duplicate-'));
   const invalid=[b,n].some(r=>r&&['invalid','blank'].includes(r.qty.kind))||c?.qty.kind==='invalid';
   const bothNumeric=b?.qty.kind==='number'&&n?.qty.kind==='number';
   const drift=bothNumeric?n.qty.value-b.qty.value:null;
   const variance=b?.qty.kind==='number'&&c?.qty.kind==='number'?c.qty.value-b.qty.value:null;
   if(hasIdentity)state='identity';
   else if(invalid){state='invalid';flags.push({code:'quantity',message:'Ledger must be numeric or supported Not stocked; count must be blank or a nonnegative integer.'})}
   else if(!b||!n){state='missing';flags.push({code:'incomplete',message:'Baseline/current row missing. Do not assume zero.'})}
   else if((bothNumeric&&drift!==0)||b.qty.kind!==n.qty.kind){state='conflict';flags.push({code:'ledger-changed',message:'Ledger changed between snapshots. Recount or trace movements; do not use a stale count.'})}
   else if(b.qty.kind==='not-stocked'||n.qty.kind==='not-stocked'){state='unstocked';flags.push({code:'not-stocked',message:'Not stocked is not a numeric zero.'})}
   else if(!c||c.qty.kind==='blank'){state='uncounted';flags.push({code:'not-counted',message:'Missing/blank count is not an explicit zero.'})}
   else if(variance!==0)state='variance';
   else state='matched';
   // Numeric comparisons are suppressed for uncertain identities; a variance
   // is descriptive at baseline, never an adjustment or an import command.
   const usable=!hasIdentity&&!invalid;
   rows.push({parts,location:parts.at(-1),item:itemLabel(profile,parts),
    state,flags,baseline:b?.qty??null,count:c?.qty??null,current:n?.qty??null,
    drift:usable?drift:null,variance:usable?variance:null,
    sourceRows:Object.fromEntries(SOURCES.map(s=>[s,records[s].map(r=>({line:r.line,quantity:r.qty.raw,sku:r.sku}))]))});
  }
  rows.sort((a,b)=>ORDER.indexOf(a.state)-ORDER.indexOf(b.state)||a.location.localeCompare(b.location,'en')||a.item.localeCompare(b.item,'en'));
  const counts=Object.fromEntries(Object.keys(STATES).map(s=>[s,0])),locations=new Map();
  for(const row of rows){counts[row.state]++;if(!locations.has(row.location))locations.set(row.location,Object.fromEntries(Object.keys(STATES).map(s=>[s,0])));locations.get(row.location)[row.state]++}
  const unkeyedTotal=SOURCES.reduce((a,s)=>a+issues[s].unkeyed.length,0);
  return {schemaVersion:1,profile,scope:'Read-only comparison, not an inventory adjustment or import file.',rows,counts,
    locationSummary:[...locations].map(([location,counts])=>({location,counts})).sort((a,b)=>a.location.localeCompare(b.location,'en')),
    issues,unkeyedTotal,complete:unkeyedTotal===0,sourceCounts:Object.fromEntries(SOURCES.map(s=>[s,tables[s].rows]))};
 }
 function csvCell(value,{text=false}={}){
  let s=String(value??'');
  // Review-only CSV labels are deliberately prefixed with literal text:.
  // This avoids relying on spreadsheet-specific quote/apostrophe treatment
  // and preserves a visible leading-zero identifier. JSON/count_key retain
  // exact canonical identity; the display labels are not importable keys.
  if(text&&s!=='')s='text:'+s;
  return '"'+s.replace(/"/g,'""')+'"';
 }
 const csvLine=(values,textIndices=new Set())=>values.map((v,i)=>csvCell(v,{text:textIndices.has(i)})).join(',');
 function reviewCSV(report){
  const headers=['review_status','item_display','location_display','baseline_on_hand','physical_count','current_on_hand','ledger_drift','count_minus_baseline','baseline_lines','count_lines','current_lines','review_notes','identity_coverage','unkeyed_source_rows','purpose'];
  const lines=[csvLine(headers)];
  const q=v=>v?.kind==='number'?v.value:v?.kind==='not-stocked'?'Not stocked':'';
  const meta=[report.complete?'All source rows keyable':'Incomplete identity coverage',report.unkeyedTotal,'REVIEW ONLY - NOT A STORE IMPORT'];
  for(const r of report.rows)lines.push(csvLine([STATES[r.state].label,r.item,r.location,q(r.baseline),q(r.count),q(r.current),r.drift,r.variance,
   ...SOURCES.map(k=>r.sourceRows[k].map(v=>v.line).join(';')),r.flags.map(x=>x.message).join(' | '),...meta],new Set([1,2])));
  // Preserve source-level evidence even when every source row is unkeyed.
  for(const role of SOURCES)for(const item of report.issues[role].unkeyed)
    lines.push(csvLine(['Unkeyed source row','','','','','','','',...SOURCES.map(s=>s===role?item.line:''),item.reason,...meta]));
  return lines.join('\r\n')+'\r\n';
 }
 function templateCSV(baseline,profile,{timed=false}={}){
  const table=load(baseline,profile,'baseline');
  if(table.unkeyed.length||table.warnings.length||[...table.byKey.values()].some(xs=>xs.length!==1||!['number','not-stocked'].includes(xs[0].qty.kind)||xs[0].parts.some(v=>v!==v.trim())))throw new InputError('Fix duplicate, invalid, edited or unidentified baseline rows before generating a count template.');
  const normalized=new Set();
  for(const xs of table.byKey.values()){const k=fold(xs[0].parts);if(normalized.has(k))throw new InputError('Review lookalike baseline identities before generating a count template.');normalized.add(k)}
  if(!table.byKey.size)throw new InputError('Baseline has no countable identities.');
  const lines=[csvLine(['count_key','item_hint','location_hint','baseline_hint',...(timed?['count_at']:[]),'counted'])];
  for(const xs of table.byKey.values()){
   const r=xs[0], parts=r.parts, label=itemLabel(profile,parts),token=tokenFor(profile,parts,r.qty);
   if(token.length>LIMIT.cell)throw new InputError('A count key is too long for the supported CSV format. Use raw identity columns or smaller supported identifiers.');
   lines.push(csvLine([token,label,parts.at(-1),r.qty.kind==='number'?r.qty.value:'Not stocked',...(timed?['']:[]),''],new Set([1,2])));
  }
  const output=lines.join('\r\n')+'\r\n';
  if(output.length>LIMIT.chars||new TextEncoder().encode(output).length>LIMIT.bytes)throw new InputError('Generated count template exceeds the input limit. Split the baseline into smaller location batches.');
  return output;
 }
 return {LIMIT,SOURCES,STATES,ORDER,PROFILE,InputError,parseCSV,load,compile,reviewCSV,templateCSV,csvCell,tokenFor,identityColumns:(names,profile)=>{const p=PROFILE[profile];if(!p)throw new InputError('Unsupported profile.');return p.groups.map(g=>index(names,g))},validateIdentity:(parts,profile)=>!!PROFILE[profile]&&validateKey(parts,PROFILE[profile])};
});
