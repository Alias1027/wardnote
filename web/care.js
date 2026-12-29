// SPDX-License-Identifier: LicenseRef-WardNote-Personal-Noncommercial-1.0
import {careText} from './care-text.js';
import {subject,historyOf,resolveLink,due,labGroups,sources,matches,careStorage,validDay} from './follow.js';
import {SCHEMAS,PROBLEM_FIELDS} from './domain.js';
import {qrSvg,parseCode} from './patient-qr.js';
import {buildTransfer,checkTransfer,openTransfer,sealTransfer,caseLibraryPayload} from './transfer.js';
export function makeCare(h){
 const {S,device,language,tr,esc,btn,input,area,modal,select,download,create,json,put,render,record,time,dateLocal,toast,isLocal,sourcesChanged,bytes,team}=h;
 const t=k=>careText(k,language()), E=()=>record(S.selected);
 const connect=()=>navigator.userAgent.includes('WardNoteConnect/');
 const flag=(name,label,on=false)=>`<label class="check"><input type="checkbox" name="${name}" ${on?'checked':''}> ${esc(label)}</label>`;
 const act=(a,k,id='')=>btn('care-'+a,t(k),'small',`data-id="${esc(id)}"`);
 const row=(e)=>[e.data.displayName,e.data.caseId,e.data.dob,e.data.admitted].filter(Boolean).join(' · ');
 const view=text=>`<div dir="auto" class="care-text">${esc(text)}</div>`;
 const group=(k,body,open=false)=>`<details class="fold care-fold" ${open?'open':''}><summary>${esc(k)}</summary>${body}</details>`;
 const all=()=>S.records.filter(x=>x.type==='encounter'&&!x.data.deletedAt);
 const teamEnabled=()=>team&&isLocal()&&device.mode==='institution';
 const visit=id=>S.records.filter(r=>r.id===id||r.encounterId===id);
 const actionBar=html=>`<div class="actions">${html}</div>`;
 const check=()=>new Error(t('check'));
 const error=e=>new Error(t(['duplicate','stale','conflict'].includes(e.code)?'old':'error'));
 const lines=(fields,list)=>list.filter(([k])=>fields?.[k]).map(([k,l])=>tr(l)+' · '+fields[k]).join('\n');
 const med=d=>[d.date,d.drug,t(d.action),d.dose,d.reason,d.response].filter(Boolean).join(' · ');
 function details(r){
  const d=r.data;
  switch(r.type){
   case 'note':return [d.date,lines(d.fields,SCHEMAS[d.kind]||[]),...(d.problems||[]).map(p=>lines(p,PROBLEM_FIELDS))].filter(Boolean).join('\n');
   case 'background':return lines(d.fields,SCHEMAS.background);
   case 'lab':return [d.name,d.value,d.unit,d.sampleTimeUnknown?t('unknownTime'):d.sampledAt,d.source,d.reference,tr(d.verified?'医生已复核':'待医生复核')].filter(Boolean).join(' · ');
   case 'medEvent':return med(d);
   case 'transition':return [d.text,d.feedback].filter(Boolean).join('\n');
   case 'task':return [d.title,d.owner,d.due,d.next,d.outcome,tr(d.done?'已完成':'未完成待办')].filter(Boolean).join(' · ');
   default:return d.text||'';
  }
 }
 const title=r=>r.type==='transition'?t(r.data.kind):r.type==='medEvent'?t('med'):tr(({note:r.data.kind==='initial'?'初诊与背景':'每日查房',background:'初诊与背景',lab:'检查与化验',task:'待办',summary:'简版交接预览（SBAR）'})[r.type]);
 const recordsHTML=rows=>rows.map(r=>group(title(r)+' · '+[r.data.date||r.data.sampledAt||r.updatedAt,'v'+r.version].join(' · '),view(details(r))+(r.data.review?view(tr('医生已复核')+' · '+r.data.review.clinician+' · '+r.data.review.time):''))).join('');
 function linkFields(d,r){
  const linked=r&&historyOf(S.records,r).length>1;
  const seen=new Set(),options=[['','—']];
  if(linked)options.push(['detach',t('detach')]);
  else for(const e of all().sort((a,b)=>String(b.data.admitted).localeCompare(String(a.data.admitted)))){
   const k=subject(e);
   if(!k||seen.has(k)||e.id===r?.id)continue;
   seen.add(k);options.push([esc(e.id),esc(row(e))]);
  }
  return (options.length>1?group(t('link'),select('previous',t('link'),options,'')+flag('verifiedLink',t('same'))):'')+input('followDate',t('follow'),d.followDate,'date')+(d.followDate?flag('followDone',t('done'),d.followDone):'');
 }
 function patientData(d,f,r){
  const {previous,verifiedLink,followDone,...data}=f;
  let patientKey;
  try{patientKey=resolveLink(S.records,r,previous||'',!!verifiedLink);}catch{throw Error(t('same'));}
  return {...d,...data,patientKey,followDone:!!(data.followDate&&data.followDate===d.followDate&&followDone),codeVerified:!!data.codeVerified};
 }
 const choose=e=>btn('open-patient',esc(row(e)),'small',`data-id="${esc(e.id)}"`);
 function dash(){
  const rows=due(S.records,dateLocal());
  return (S.view==='patients'?actionBar(act('find','find')):'')+(rows.length?group(t('due')+' · '+rows.length,rows.map(e=>`<p>${esc(e.data.followDate)} ${choose(e)}</p>`).join('')):'');
 }
 function fold(e){
  const d=e.data,k=subject(e);
  return group(t('care')+(d.followDate&&!d.followDone?' · '+t('follow')+' '+d.followDate:''),actionBar((k?act('code','code'):'')+act('history','prior')+act('med','med')+act('follow','follow')+act('docs','referral')+act('docs','discharge','discharge')+act('pack','pack')+act('storage','storage')+(!connect()?act('library','library'):'')));
 }
 const dataHTML=()=>!isLocal()?'':actionBar(act('import','import')+act('inbox','inbox')+(teamEnabled()?act('team','team'):''));
 function receipts(s,stale){
  if(s.data.format!=='wardnote-sbar/1')return '';
  const logs=S.records.filter(r=>r.type==='receipt'&&r.encounterId===s.encounterId&&r.data.summaryId===s.id).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
  const item=logs.find(x=>x.data.summaryVersion===s.version);
  const live=s.data.review&&!stale;
  return group(t('receipt')+' · '+(stale?tr('来源已变化'):!live?tr('待医生复核'):t(item?.data.status||'waiting')),logs.map(({data:d})=>view(['v'+d.summaryVersion,d.at,d.by,t(d.status),d.note].join(' · '))).join('')+(live?actionBar(act('receipt','receipt',s.id)+act('pack','send',s.id)+(teamEnabled()?act('team','team',s.id):'')):''));
 }
 function seed(e,rows,kind){
  const notes=rows.filter(r=>r.type==='note'&&r.data.review&&!r.data.deletedAt).sort((a,b)=>b.data.date.localeCompare(a.data.date)||b.updatedAt.localeCompare(a.updatedAt));
  const daily=notes.find(r=>r.data.kind==='daily'),first=notes.find(r=>r.data.kind==='initial');
  return [kind==='referral'?t('destination')+' · ':null,lines(e.data,[['allergySummary','重要过敏 / 反应'],['followDate',t('follow')]]),
   first&&first.data.date+' · '+lines(first.data.fields,[['hpi','就诊诉求与现病史'],['pmh','既往病史']]),
   daily&&daily.data.date+' · '+lines(daily.data.fields,SCHEMAS.daily.filter(([k])=>['course','discharge','handoff','results'].includes(k))),
   ...(daily?.data.problems||[]).map(p=>lines(p,PROBLEM_FIELDS)),
   ...rows.filter(x=>x.type==='medEvent').sort((a,b)=>a.data.date.localeCompare(b.data.date)).map(x=>med(x.data)),
   ...rows.filter(x=>x.type==='task'&&!x.data.done&&!x.data.deletedAt).map(details)].filter(Boolean).join('\n');
 }
 const fileError=()=>new Error(t('error'));
 const snapshotHTML=s=>view(row(s.encounter)+' · '+s.createdAt)+view(lines(s.encounter.data,[['allergySummary','重要过敏 / 反应'],['codeStatus','复苏医嘱状态 / Code status'],['precautions','隔离 / 防护及原因'],['followDate',t('follow')]]))+view(tr(s.encounter.data.codeVerified?'已核对当前正式医嘱':'待核对')+(s.encounter.data.followDone?' · '+t('done'):''))+recordsHTML(s.records);
 async function run(a,id,b){
  const e=E(),ctx=isLocal()?device.context():null,session=S.workspace;
  function guard(form){
   if(ctx)device.assertContext(ctx);
   if(session!==S.workspace||e!==E()||form&&(!form.isConnected||!form.closest('dialog')?.open))throw check();
  }
  const validSBAR=(s,rows)=>s?.type==='summary'&&s.encounterId===e?.id&&s.data.format==='wardnote-sbar/1'&&!!s.data.review&&!sourcesChanged(s,rows);
  if(a==='team'){
   if(!teamEnabled()||id&&!validSBAR(record(id),S.records))throw check();
   return team({...h,summary:id?record(id):null});
  }
  if(a==='find'){
   const scan=typeof BarcodeDetector==='function';
   return modal(t('find'),input('code',t('code'),'', 'text')+(scan?'<input type="file" name="image" accept="image/*" aria-label="QR">':'')+view(t('check')),t('find'),async(f,form)=>{
    let k=parseCode(f.code);
    if(!k&&scan&&f.image?.size>0&&f.image.size<8*1024*1024){
     const bitmap=await createImageBitmap(f.image);
     try{const codes=await new BarcodeDetector({formats:['qr_code']}).detect(bitmap);if(codes.length===1)k=parseCode(codes[0].rawValue);}finally{bitmap.close();}
    }
    guard(form);
    const rows=all().filter(x=>k&&subject(x)===k);
    if(!rows.length)throw check();
    modal(t('check'),actionBar(rows.map(choose).join('')),null);
   });
  }
  if(a==='import'||a==='inbox'){
   if(!ctx)throw check();
   if(a==='inbox'){
    const list=(await device.state(ctx)).transfers||[];guard();
    return modal(t('inbox'),[...list].reverse().map(s=>group(row(s.encounter)+' · '+s.createdAt,snapshotHTML(checkTransfer(s)))).join('')||'—',null);
   }
   return modal(t('import'),'<input name="file" type="file" accept=".wnx" required aria-label="WNX">'+input('pw',t('pw'),'','password',true),t('check'),async(f,form)=>{
    let snap;
    try{snap=checkTransfer(await openTransfer(f.file,f.pw),(await device.state(ctx)).transfers);}catch(x){throw error(x);}
    guard(form);
    modal(t('inbox'),snapshotHTML(snap)+flag('ok',t('same')),t('import'),async(g,preview)=>{
     guard(preview);if(!g.ok)throw check();
     try{await device.mutate(s=>{guard(preview);(s.transfers??=[]).push(checkTransfer(snap,s.transfers));},ctx);}catch(x){if(x.code)throw error(x);throw x;}
     toast(t('received'));
    });
   });
  }
  if(!e||e.type!=='encounter')throw check();
  const current=visit(e.id),selected=record(id);
  const update=async(r,data)=>{put(await json('/records/'+r.id,'PUT',{version:r.version,data}));render();};
  if(a==='follow')return modal(t('follow'),view(row(e))+input('date',t('follow'),e.data.followDate,'date')+flag('done',t('done'),e.data.followDone),tr('保存更新'),async f=>{
   guard();await update(e,{...e.data,followDate:f.date,followDone:!!(f.date&&f.date===e.data.followDate&&f.done)});
  });
  if(a==='code')return modal(t('code'),view(row(e))+`<div class="care-qr">${qrSvg(subject(e))}</div>`+view('WN1:'+subject(e).replaceAll('-','').toUpperCase())+view(t('check')),null);
  if(a==='history'||a==='med'){
   const visits=historyOf(S.records,e),ids=new Set(visits.map(x=>x.id)),rows=S.records.filter(x=>ids.has(x.encounterId)&&!x.data.deletedAt);
   const history=visits.filter(x=>x!==e).map(x=>group(row(x),view(t('prior'))+view(lines(x.data,[['allergySummary','重要过敏 / 反应']]))+recordsHTML(rows.filter(y=>y.encounterId===x.id&&(['background','lab','task','medEvent'].includes(y.type)||y.type==='note'&&y.data.review)))+choose(x))).join('');
   const meds=rows.filter(x=>x.type==='medEvent').sort((a,b)=>b.data.date.localeCompare(a.data.date)).map(r=>view(record(r.encounterId).data.caseId+' · '+med(r.data))+(r.encounterId===e.id?act('add-med','med',r.id):'')).join('');
   const labs=labGroups(rows).map(g=>group(g[0].data.name+' · '+g[0].data.unit,g.map(r=>view([record(r.encounterId).data.caseId,r.data.sampledAt,r.data.value].join(' · '))).join(''))).join('');
   return modal(t(a==='history'?'prior':'med'),view(row(e))+(a==='history'?(history||'—')+group(t('trend'),labs||'—')+group(t('med'),meds||'—'):act('add-med','med')+meds),null);
  }
  if(a==='add-med'){
   if(id&&(selected?.type!=='medEvent'||selected.encounterId!==e.id))throw check();
   const d=selected?.data||{};
   return modal(t('med'),input('date',t('when'),d.date||dateLocal(),'date',true)+input('drug',t('drug'),d.drug,'text',true)+select('action',t('med'),['review','start','adjust','stop'].map(k=>[k,t(k)]),d.action)+input('dose',t('dose'),d.dose)+area('reason',t('reason'),d.reason)+area('response',t('response'),d.response)+view(t('draft')),tr('保存更新'),async f=>{
    guard();if(!validDay(f.date)||!f.drug.trim())throw check();
    if(id)return update(selected,f);
    await create('medEvent',e.id,f);render();
   });
  }
  if(a==='storage'){
   const used=careStorage(current);
   return modal(t('storage'),view(row(e))+view(bytes(used.text)+' / '+bytes(used.audio))+current.filter(x=>x.type==='recording'&&!x.data.deletedAt).map(x=>view(x.data.title+' · '+bytes(x.data.audioMissing?0:x.data.bytes||0))+btn('audio-meta',tr('标记与复核'),'small',`data-id="${esc(x.id)}"`)).join(''),null);
  }
  if(a==='receipt'){
   if(!validSBAR(selected,S.records))throw check();
   return modal(t('receipt'),view(row(e))+view(selected.data.text)+input('by',t('by'),'','text',true)+select('status',t('receipt'),['received','clarify'].map(k=>[k,t(k)]),'received')+area('note',t('feedback')),tr('保存更新'),async f=>{
    guard();if(!f.by.trim()||f.status==='clarify'&&!f.note.trim())throw check();
    const rows=(await json('/records')).records;guard();
    const s=rows.find(x=>x.id===id);
    if(!validSBAR(s,rows)||s.version!==selected.version)throw Error(tr('来源已变化'));
    await create('receipt',e.id,{...f,summaryId:id,summaryVersion:s.version,at:new Date().toISOString()});render();
   });
  }
  if(a==='docs'){
   const kind=id==='discharge'?'discharge':'referral';
   const list=current.filter(r=>r.type==='transition'&&r.data.kind===kind).sort((a,b)=>b.updatedAt.localeCompare(a.updatedAt));
   return modal(t(kind),view(row(e))+act('edit-doc',kind,kind)+list.map((r,i)=>{
    const fresh=matches(current,e.id,r.data.sources);
    return group(time(r.updatedAt)+' · '+tr(!fresh?'来源已变化':r.data.review?'医生已复核':'待医生复核'),view(r.data.text)+view(r.data.feedback||'')+(r.data.review?view(r.data.review.clinician+' · '+r.data.review.time):'')+actionBar(act('edit-doc',kind,r.id)+(fresh&&r.data.review&&!h.android&&!connect()?btn('care-print',tr('A4 打印'),'small',`data-id="${esc(r.id)}"`):'')),i===0);
   }).join(''),null);
  }
  if(a==='edit-doc'||a==='print'){
   const freshDoc=['discharge','referral'].includes(id);
   if(!freshDoc&&(selected?.type!=='transition'||selected.encounterId!==e.id))throw check();
   const d=selected?.data||{},kind=d.kind||id,refs=sources(current,e.id);
   const stale=!freshDoc&&!matches(current,e.id,d.sources);
   if(a==='print'){
    if(stale||!d.review||connect())throw check();
    const rows=(await json('/records')).records;guard();
    if(!matches(rows,e.id,d.sources)||rows.find(x=>x.id===id)?.version!==selected.version)throw check();
    document.querySelector('#modal').close();
    const page=document.querySelector('#print-area');
    page.innerHTML='<h1>'+t(kind)+'</h1>'+[row(e),t('draft'),d.text,d.feedback,d.review.clinician,d.review.time].filter(Boolean).map(view).join('');
    window.print();return;
   }
   const draft=seed(e,current,kind);
   return modal(t(kind),view(row(e))+view(t('draft'))+(stale?view(tr('来源已变化'))+group(tr('查看来源'),view(draft),true):'')+area('text',t(kind),d.text??draft)+area('feedback',t('feedback'),d.feedback)+flag('review',t('check')),tr('保存更新'),async f=>{
    guard();if(!f.text.trim())throw check();
    const rows=(await json('/records')).records;guard();if(!matches(rows,e.id,refs))throw Error(tr('来源已变化'));
    const data={kind,text:f.text,feedback:f.feedback,sources:refs,review:f.review?{time:new Date().toISOString(),clinician:S.workspace.clinician}:null};
    if(selected)return update(selected,data);await create('transition',e.id,data);render();
   });
  }
  if(a==='pack'||a==='library'){
   if(id&&!validSBAR(selected,S.records))throw check();
   const lib=a==='library';
   if(lib&&connect())throw check();
   let snapshot;try{snapshot=buildTransfer(S.records,e.id,id||'');}catch(x){throw error(x);}
   const preview=lib?caseLibraryPayload(snapshot):snapshot;
   if(lib&&preview.records.length<2)throw Error(t('empty'));
   return modal(lib?t('library'):t(id?'send':'pack'),view(t('scope'))+(lib?view(JSON.stringify(preview,null,2)):snapshotHTML(snapshot)+input('pw',t('pw'),'','password',true)+input('again',tr('再次输入密码'),'','password',true))+flag('ok',t(lib?'plain':'check')),tr('确认'),async(f,form)=>{
    guard(form);if(!f.ok)throw check();
    const now=buildTransfer((await json('/records')).records,e.id,id||'');guard(form);
    if(JSON.stringify({...now,createdAt:snapshot.createdAt})!==JSON.stringify(snapshot))throw Error(tr('来源已变化'));
    if(lib)return download(JSON.stringify(preview,null,2),'wardnote-case-'+dateLocal()+'.json');
    if(f.pw!==f.again||ctx&&await device.sameUnlockPassword?.(f.pw))throw fileError();
    guard(form);let blob;try{blob=await sealTransfer(snapshot,f.pw);}catch(x){throw error(x);}
    guard(form);form.elements.pw.value='';form.elements.again.value='';await download(blob,'wardnote-'+crypto.randomUUID()+'.wnx');
   });
  }
  throw check();
 }
 return {run,linkFields,patientData,dash,fold,dataHTML,receipts};
}
