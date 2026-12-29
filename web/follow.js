// SPDX-License-Identifier: LicenseRef-WardNote-Personal-Noncommercial-1.0
// A local subject link is deliberately distinct from an encounter ID.
export const validKey=x=>typeof x==='string'&&/^[a-f0-9]{8}-[a-f0-9]{4}-[1-8][a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/.test(x);
export const subject=r=>validKey(r?.data.patientKey)?r.data.patientKey:validKey(r?.id)?r.id:'';
export function historyOf(records,e){
 const k=subject(e);
 return records.filter(r=>r.type==='encounter'&&!r.data.deletedAt&&(r===e||k&&subject(r)===k))
 .sort((a,b)=>String(b.data.admitted||'').localeCompare(String(a.data.admitted||''))||b.createdAt.localeCompare(a.createdAt));
}
export function resolveLink(records,r,target,confirmed){
 const key=subject(r);
 if(target==='')return key||crypto.randomUUID();
 if(!confirmed)throw Error('confirm');
 if(target==='detach')return crypto.randomUUID();
 const e=records.find(x=>x.id===target&&x.type==='encounter'&&!x.data.deletedAt);
 if(!e||!subject(e)||e.id===r?.id||key&&records.some(x=>x.type==='encounter'&&x.id!==r.id&&subject(x)===key))throw Error('confirm');
 return subject(e);
}
export const validDay=s=>typeof s==='string'&&/^\d{4}-\d\d-\d\d$/.test(s)&&Number.isFinite(Date.parse(s))&&new Date(s).toISOString().slice(0,10)===s;
export function due(records,today){
 return records.filter(x=>x.type==='encounter'&&!x.data.deletedAt&&validDay(x.data.followDate)&&x.data.followDate<=today&&!x.data.followDone)
 .sort((a,b)=>a.data.followDate.localeCompare(b.data.followDate));
}
export function labGroups(rows){
 const groups=new Map();
 for(const r of rows){
  const d=r.data;
  if(r.type!=='lab'||!d.verified||d.deletedAt||!d.name?.trim()||!d.unit?.trim()||!d.sampledAt||d.sampleTimeUnknown||!Number.isFinite(Date.parse(d.sampledAt)))continue;
  // Preserve case of SI units. No silent conversion or collection-time inference.
  const key=JSON.stringify([d.name.trim(),d.unit.trim()]);
  if(!groups.has(key))groups.set(key,[]);
  groups.get(key).push(r);
 }
 return [...groups.values()].map(group=>group.sort((a,b)=>Date.parse(a.data.sampledAt)-Date.parse(b.data.sampledAt)));
}
export const sources=(records,id)=>records.filter(r=>r.id===id||r.encounterId===id&&['note','lab','task','background','medEvent'].includes(r.type)).map(({id,version})=>({id,version})).sort((a,b)=>a.id.localeCompare(b.id));
export function matches(rows,id,refs){
 const src=sources(rows,id);
 return src.length>0&&Array.isArray(refs)&&refs.length===src.length&&src.every((v,i)=>v.id===refs[i]?.id&&v.version===refs[i]?.version);
}
export function careValid(type,d,id,rows){
 const nonempty=x=>typeof x==='string'&&!!x.trim()&&x.length<=70000;
 if(type==='encounter')return (d.patientKey===undefined||validKey(d.patientKey))&&(!d.followDate||validDay(d.followDate))&&(d.followDone===undefined||typeof d.followDone==='boolean');
 if(type==='transition')return ['discharge','referral'].includes(d.kind)&&nonempty(d.text)&&Array.isArray(d.sources)&&d.sources.every(s=>nonempty(s?.id)&&Number.isSafeInteger(s.version))&&(!rows||matches(rows,id,d.sources))&&(!d.review||nonempty(d.review.clinician)&&Number.isFinite(Date.parse(d.review.time)));
 if(type==='medEvent')return validDay(d.date)&&nonempty(d.drug)&&['start','adjust','stop','review'].includes(d.action)&&['reason','response','dose'].every(k=>!d[k]||typeof d[k]==='string');
 if(type==='receipt')return nonempty(d.by)&&nonempty(d.summaryId)&&Number.isSafeInteger(d.summaryVersion)&&['received','clarify'].includes(d.status)&&(d.status==='received'||nonempty(d.note))&&Number.isFinite(Date.parse(d.at))&&(!rows||rows.some(r=>r.type==='summary'&&r.encounterId===id&&r.id===d.summaryId&&r.version===d.summaryVersion&&r.data.review&&r.data.format==='wardnote-sbar/1'));
 return true;
}
export function careStorage(rows){
 return {text:new TextEncoder().encode(JSON.stringify(rows)).length,audio:rows.filter(x=>x.type==='recording'&&!x.data.deletedAt&&!x.data.audioMissing).reduce((sum,x)=>sum+(x.data.bytes||0),0)};
}
