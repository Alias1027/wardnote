// SPDX-License-Identifier: LicenseRef-WardNote-Personal-Noncommercial-1.0
// Offline exchange is deliberately separate from full-workspace backup and clinical records.
// Each package represents one encounter or a single checked handoff. No device identity,
// credentials, binary data, drafts, private memos or source transcripts are projected.
import { SCHEMAS, PROBLEM_FIELDS, sourcesChanged } from './domain.js';
import { validSampleTime } from './worksheet-ui.js';

export const TRANSFER_LIMIT = 2 * 1024 * 1024;
const FORMAT = 'wardnote-transfer/1', SBAR = 'wardnote-sbar/1';
const encoder = new TextEncoder(), MAGIC = encoder.encode('WNX1');
// WNX1 fixes the KDF and sizes: 4-byte marker, 16-byte salt, 12-byte nonce, 16-byte tag.
const HEADER = 32, TAG = 16, MAX_ROWS = 1999;
const SOURCE_TYPES = ['encounter','note','background','lab','task','medEvent'];
const DATA_FIELDS = {
 encounter: ['displayName','caseId','dob','admitted','discharged','bed','service','acuity','allergySummary','codeStatus','precautions','followDate'],
 task: ['kind','title','owner','due','next','outcome','completedAt'],
 medEvent: ['date','drug','action','reason','response','dose'],
 lab: ['name','value','unit','source','reference','sampledAt','date']
};
function fail(code='invalid'){ throw Object.assign(new Error(code),{code}); }
function requireValid(value,code){ if(!value)fail(code); }
const plain = x => x && typeof x==='object' && Object.getPrototypeOf(x)===Object.prototype;
const text = x => typeof x==='string' && x.length<=TRANSFER_LIMIT;
const nonempty = x => text(x) && !!x.trim();
const idOK = x => text(x) && /^[A-Za-z0-9_-]{1,96}$/.test(x) && !(x in Object.prototype);
const numberOK = x => Number.isSafeInteger(x) && x>=1;
const day = x => validSampleTime(x) && x.length===10;
const instant = x => validSampleTime(x) && /T.*(?:Z|[+-]\d\d:\d\d)$/.test(x);
const reviewed = x => plain(x) && instant(x.time) && nonempty(x.clinician);
const keys = schema => schema.map(([key])=>key);
function exact(o,fields) {
 requireValid(plain(o) && Object.keys(o).length===fields.length && fields.every(key=>Object.hasOwn(o,key)));
}
function strings(o,fields){
 requireValid(plain(o) && Object.entries(o).every(([key,v])=>fields.includes(key) && text(v)));
}
function pick(o,fields) {
 requireValid(plain(o));
 return Object.fromEntries(fields.filter(key=>o[key]!=null).map(key=>[key,o[key]]));
}
function checkedReview(d){ return pick(d.review,['clinician','time']); }
function project(type,d){
 switch(type){
  case 'encounter':
   requireValid(d.followDone===undefined || typeof d.followDone==='boolean');
   return {...pick(d,DATA_FIELDS.encounter),codeVerified:d.codeVerified===true,demo:d.demo===true,followDone:d.followDone===true};
  case 'note':
   requireValid(['daily','initial'].includes(d.kind) && Array.isArray(d.problems??[]));
   return {kind:d.kind,date:d.date,fields:pick(d.fields,keys(SCHEMAS[d.kind])),
    problems:(d.problems??[]).map(p=>pick(p,keys(PROBLEM_FIELDS))),review:checkedReview(d)};
  case 'background': return {fields:pick(d.fields,keys(SCHEMAS.background))};
  case 'task': return {kind:'task',...pick(d,DATA_FIELDS.task),done:d.done===true};
  case 'medEvent': return pick(d,DATA_FIELDS.medEvent);
  case 'lab': {
   const sampledAt=d.sampleTimeUnknown!==true && validSampleTime(d.sampledAt)?d.sampledAt:'';
   return {...pick(d,DATA_FIELDS.lab),value:typeof d.value==='number'?String(d.value):d.value,sampledAt,date:sampledAt.slice(0,10),
    sampleTimeUnknown:!sampledAt,verified:!!sampledAt && d.verified===true};
  }
  case 'summary': return {format:SBAR,text:d.text,review:checkedReview(d)};
  case 'transition': return {kind:d.kind,text:d.text,feedback:d.feedback??'',review:checkedReview(d)};
  default: fail();
 }
}
function validateData(type,d){
 requireValid(plain(d));
 if(['summary','note','transition'].includes(type)){
  requireValid(reviewed(d.review));exact(d.review,['clinician','time']);
 }
 if(type==='note'){
  exact(d,['kind','date','fields','problems','review']);
  requireValid(['daily','initial'].includes(d.kind) && day(d.date) && Array.isArray(d.problems) && d.problems.length<=MAX_ROWS);
  strings(d.fields,keys(SCHEMAS[d.kind]));
  for(const p of d.problems)strings(p,keys(PROBLEM_FIELDS));
 }else if(type==='background'){
  exact(d,['fields']);strings(d.fields,keys(SCHEMAS.background));
 }else if(type==='summary'||type==='transition'){
  exact(d,type==='summary'?['format','text','review']:['kind','text','feedback','review']);
  if(type==='transition')requireValid(text(d.feedback));
  requireValid(nonempty(d.text) && (type==='summary'?d.format===SBAR:['discharge','referral'].includes(d.kind)));
 }else{
  requireValid(Object.hasOwn(DATA_FIELDS,type));
  const bools={encounter:['codeVerified','demo','followDone'],lab:['verified','sampleTimeUnknown'],task:['done'],medEvent:[]}[type];
  for(const k of bools)requireValid(typeof d[k]==='boolean');
  for(const [k,v] of Object.entries(d))requireValid(bools.includes(k)||(DATA_FIELDS[type].includes(k)&&text(v)));
  if(type==='encounter')requireValid(nonempty(d.displayName) && day(d.admitted) && (!d.dob||day(d.dob)) &&
    (d.followDate?day(d.followDate):!d.followDone) &&
    (!d.discharged||day(d.discharged)) && (!d.acuity||['unassessed','stable','serious','critical','watch','urgent'].includes(d.acuity)));
  if(type==='medEvent')requireValid(day(d.date) && nonempty(d.drug) && ['start','adjust','stop','review'].includes(d.action));
  if(type==='lab')requireValid(nonempty(d.name) && nonempty(d.value) && nonempty(d.unit) && nonempty(d.source) && (d.sampleTimeUnknown?!d.verified&&d.sampledAt===''&&d.date==='':
    validSampleTime(d.sampledAt)&&d.date===d.sampledAt.slice(0,10)));
  if(type==='task')requireValid(nonempty(d.title) && ['result','task'].includes(d.kind) && (!d.due||validSampleTime(d.due)) && (!d.completedAt||validSampleTime(d.completedAt)));
 }
}
function sameSources(sources,versions){
 return Array.isArray(sources) && sources.length===versions.size && new Set(sources.map(s=>s?.id)).size===versions.size &&
  sources.every(s=>s && versions.has(s.id) && versions.get(s.id)===s.version);
}
function row(r){
 return {id:r.id,type:r.type,encounterId:r.type==='encounter'?'':r.encounterId,version:r.version,
  createdAt:r.createdAt,updatedAt:r.updatedAt,data:project(r.type,r.data)};
}
export function buildTransfer(records,encounterId,handoffId=''){
 requireValid(Array.isArray(records) && idOK(encounterId) && (handoffId===''||idOK(handoffId)));
 const same=records.filter(r=>r.id===encounterId || r.encounterId===encounterId);
 const e=same.find(r=>r.id===encounterId && r.type==='encounter');
 requireValid(e && !e.encounterId && !e.data.deletedAt && new Set(same.map(r=>r.id)).size===same.length);
 const versions=new Map(same.filter(r=>SOURCE_TYPES.includes(r.type)).map(r=>[r.id,r.version]));
 const selected=[],revisions=[];
 for(const r of same){
  if(r===e || (handoffId && r.id!==handoffId))continue;
  requireValid(r.type!=='encounter');
  const d=r.data;
  if(r.type==='summary' && d.format!==SBAR)continue;
  if(!SOURCE_TYPES.includes(r.type) && !['summary','transition'].includes(r.type))continue;
  // Version tombstones prevent older exports resurrecting removed or unreviewed entries.
  revisions.push({id:r.id,version:r.version});
  if(d.deletedAt)continue;
  if(['note','summary','transition'].includes(r.type) && !reviewed(d.review))continue;
  if(r.type==='summary' && sourcesChanged(r,records))continue;
  if(r.type==='transition' && !sameSources(d.sources,versions))continue;
  selected.push(row(r));
 }
 if(handoffId)requireValid(selected.length===1 && selected[0].type==='summary','stale');
 return checkTransfer({format:FORMAT,kind:handoffId?'handoff':'visit',createdAt:new Date().toISOString(),
  encounter:row(e),records:selected,revisions});
}
function validate(s){
 exact(s,['format','kind','createdAt','encounter','records','revisions']);
 requireValid(s.format===FORMAT && ['visit','handoff'].includes(s.kind) && instant(s.createdAt));
 requireValid(Array.isArray(s.records) && Array.isArray(s.revisions));
 requireValid(s.records.length<=MAX_ROWS && s.revisions.length<=MAX_ROWS,'size');
 const e=s.encounter;
 requireValid(e?.type==='encounter' && e.encounterId==='');
 const versions=new Map([[e.id,e.version]]);
 for(const rev of s.revisions){
  exact(rev,['id','version']);requireValid(idOK(rev.id) && numberOK(rev.version) && !versions.has(rev.id));
  versions.set(rev.id,rev.version);
 }
 const ids=new Set();
 for(const r of [e,...s.records]){
  exact(r,['id','type','encounterId','version','createdAt','updatedAt','data']);
  requireValid(idOK(r.id) && !ids.has(r.id) && text(r.type) && numberOK(r.version) && versions.get(r.id)===r.version &&
   instant(r.createdAt) && instant(r.updatedAt) && (r===e || (r.type!=='encounter' && r.encounterId===e.id)));
  ids.add(r.id);validateData(r.type,r.data);
 }
 if(s.kind==='handoff')requireValid(s.records.length===1 && s.records[0].type==='summary' && s.revisions.length===1);
 requireValid(encoder.encode(JSON.stringify(s)).length+HEADER+TAG<=TRANSFER_LIMIT,'size');
 return versions;
}
export function isTransfer(s){try{validate(s);return true;}catch{return false;}}
export function checkTransfer(s,priorSnapshots=[]){
 const versions=validate(s);
 requireValid(Array.isArray(priorSnapshots));
 for(const prev of priorSnapshots){
  if(prev.encounter.id!==s.encounter.id || prev.kind!==s.kind)continue;
  if(s.kind==='handoff' && prev.records[0].id!==s.records[0].id)continue;
  const previous=[prev.encounter,...prev.revisions];
  let newer=versions.size>previous.length;
  for(const r of previous){
   requireValid(versions.has(r.id) && versions.get(r.id)>=r.version,'stale');
   if(versions.get(r.id)>r.version)newer=true;
  }
  requireValid(newer,'duplicate');
 }
 return s;
}
export function validateTransferInbox(inbox=[]){
 requireValid(Array.isArray(inbox));
 for(const s of inbox)validate(s);
 return true;
}
export function caseLibraryPayload(s){
 checkTransfer(s);requireValid(s.kind==='visit');
 const records=s.records.filter(r=>['note','background','task','summary'].includes(r.type) || r.type==='lab' && r.data.verified);
 return {format:'wardnote/1',exportedAt:s.createdAt,includesAudio:false,records:[s.encounter,...records]};
}
async function derive(password,salt){
 requireValid(typeof password==='string' && password.length>=12 && password.length<=200 && password.trim().length>=12,'password');
 const material=await crypto.subtle.importKey('raw',encoder.encode(password),'PBKDF2',false,['deriveKey']);
 return crypto.subtle.deriveKey({name:'PBKDF2',hash:'SHA-256',salt,iterations:600000},material,
  {name:'AES-GCM',length:256},false,['encrypt','decrypt']);
}
export async function sealTransfer(snapshot,password){
 checkTransfer(snapshot);
 const bytes=encoder.encode(JSON.stringify(snapshot));
 const header=crypto.getRandomValues(new Uint8Array(HEADER));header.set(MAGIC);
 const key=await derive(password,header.subarray(4,20));
 const ciphertext=await crypto.subtle.encrypt({name:'AES-GCM',iv:header.subarray(20),additionalData:header},key,bytes);
 return new Blob([header,ciphertext],{type:'application/octet-stream'});
}
export async function openTransfer(file,password){
 requireValid(file && typeof file.arrayBuffer==='function' && Number.isSafeInteger(file.size) && file.size>HEADER+TAG);
 requireValid(file.size<=TRANSFER_LIMIT,'size');
 const bytes=new Uint8Array(await file.arrayBuffer());
 requireValid(bytes.length===file.size && MAGIC.every((b,i)=>bytes[i]===b));
 const key=await derive(password,bytes.subarray(4,20));
 let plaintext,snapshot;
 try{
  plaintext=await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.subarray(20,HEADER),additionalData:bytes.subarray(0,HEADER)},key,bytes.subarray(HEADER));
 }catch{fail('decrypt');}
 try{snapshot=JSON.parse(new TextDecoder('utf-8',{fatal:true}).decode(plaintext));}catch{fail();}
 return checkTransfer(snapshot);
}
