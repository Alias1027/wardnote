// SPDX-License-Identifier: LicenseRef-WardNote-Personal-Noncommercial-1.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {buildTransfer,checkTransfer,openTransfer,sealTransfer,TRANSFER_LIMIT,isTransfer,validateTransferInbox,caseLibraryPayload} from '../public/transfer.js';
import {composeHandoff} from '../public/continuity.js';

const today='2026-12-01', now=today+'T00:00:00.000Z', pass='synthetic-only-demo-pass';
const review={clinician:'test',time:now};
const row=(id,type,data,encounterId='e')=>({id,type,data,encounterId,version:1,createdAt:now,updatedAt:now});
function fixture(){
 const e=row('e','encounter',{displayName:'演示 بیمار',admitted:today,caseId:'T-01',privateField:'HIDDEN',demo:true},'');
 const records=[e,
  row('n','note',{kind:'daily',date:today,fields:{course:'new',privateField:'HIDDEN'},problems:[{title:'example',internal:'HIDDEN'}],review,sources:['HIDDEN']}),
  row('bg','background',{fields:{pmh:'example'}}),
  row('m','medEvent',{drug:'demo',date:today,action:'review'}),
  row('l','lab',{name:'test',source:'synthetic',unit:'units',value:2.2,sampledAt:today,verified:true}),
  row('t','task',{kind:'result',title:'test',done:false,problemRef:{excerpt:'HIDDEN'}}),
  row('draft','note',{kind:'daily',date:today,fields:{course:'HIDDEN'}}),
  row('deleted','task',{title:'HIDDEN',deletedAt:now})];
 const sources=records.map(({id,version})=>({id,version}));
 const sbar=composeHandoff(e,records,'zh',now);
 records.push(row('s','summary',{...sbar,review,text:'S B A R',sourceEntries:['HIDDEN']}),
  row('x','transition',{kind:'referral',review,text:'example',sources}),
  row('y','transition',{kind:'discharge',review,text:'HIDDEN',sources:sources.slice(0,-1)}),
  row('f','task',{title:'HIDDEN'},'other'),
  ...['voiceDraft','memo','recording','reflection','brief','summary'].map((type,i)=>row('private'+i,type,{text:'HIDDEN',review})));
 return records;
}
test('selects one visit and projects allowed text only, preserving source status',()=>{
 const records=fixture(),snapshot=buildTransfer(records,'e');
 assert.deepEqual(snapshot.records.map(r=>r.id),['n','bg','m','l','t','s','x']);
 assert.doesNotMatch(JSON.stringify(snapshot),/HIDDEN|private\d/);
 assert.ok(isTransfer(snapshot));assert.ok(validateTransferInbox([snapshot]));
 assert.equal(snapshot.encounter.data.demo,true);
 const json=caseLibraryPayload(snapshot);
 assert.equal(json.format,'wardnote/1');assert.equal(json.includesAudio,false);
 assert.deepEqual(json.records.map(r=>r.id),['e','n','bg','l','t','s']);
 const lab=records.find(r=>r.id==='l');lab.data.sampledAt='2026-02-30';
 const next=buildTransfer(records,'e'),result=next.records.find(r=>r.id==='l');
 assert.equal(result.data.sampleTimeUnknown,true);assert.equal(result.data.verified,false);assert.equal(result.data.date,'');
 assert.ok(!caseLibraryPayload(next).records.some(r=>r.type==='lab'));
});
test('only checked current SBAR allowed, and changing source invalidates checked documents',()=>{
 const records=fixture(),s=buildTransfer(records,'e','s');
 assert.equal(s.kind,'handoff');assert.deepEqual(s.records.map(r=>r.id),['s']);
 assert.throws(()=>caseLibraryPayload(s),{code:'invalid'});
 for(const id of ['x','n','m','other'])assert.throws(()=>buildTransfer(records,'e',id),{code:'stale'});
 const summary=records.find(r=>r.id==='s');summary.data.review=null;
 assert.throws(()=>buildTransfer(records,'e','s'),{code:'stale'});
 summary.data.review=review;records[1].version++;
 assert.throws(()=>buildTransfer(records,'e','s'),{code:'stale'});
 assert.ok(!buildTransfer(records,'e').records.some(r=>['summary','transition'].includes(r.type)));
});
test('rejects stale and duplicate packages independently of export date or sort order',()=>{
 const rows=fixture(),a=buildTransfer(rows,'e'),b=buildTransfer(rows.slice().reverse(),'e');
 assert.throws(()=>checkTransfer(b,[a]),{code:'duplicate'});
 rows[1].version++;rows[1].data.review=null;
 const c=buildTransfer(rows,'e');assert.equal(checkTransfer(c,[a]),c);
 assert.throws(()=>checkTransfer(a,[c]),{code:'stale'});
 const handoff=buildTransfer(fixture(),'e','s');assert.equal(checkTransfer(handoff,[a]),handoff);
 assert.throws(()=>checkTransfer(handoff,[handoff]),{code:'duplicate'});
});
test('rejects invalid ownership, dates, private fields, duplicates, record type and size',async()=>{
 const s=buildTransfer(fixture(),'e');
 for(const edit of [x=>x.records[0].encounterId='elsewhere',x=>x.records.push(x.records[0]),
  x=>x.encounter.data.admitted='2025-02-29',x=>x.records[0].data.review=null,
  x=>x.records[0].data.fields.voice='foo',x=>x.records[0].type='recording',
  x=>x.records[2].data.action='order',x=>x.records[2].version=-1,x=>x.format='wardnote/1']){
  const copy=structuredClone(s);edit(copy);assert.equal(isTransfer(copy),false);
  assert.throws(()=>validateTransferInbox([copy]),{code:'invalid'});
 }
 const big=structuredClone(s);big.records[0].data.fields.course='大'.repeat(TRANSFER_LIMIT/2);
 assert.throws(()=>checkTransfer(big),{code:'size'});
 await assert.rejects(openTransfer({size:TRANSFER_LIMIT+1,arrayBuffer(){assert.fail('read before size check');}},pass),{code:'size'});
 await assert.rejects(sealTransfer(s,'short'),{code:'password'});
});
test('encrypted offline bundle round trip, tampering, and wrong password',async()=>{
 const s=buildTransfer(fixture(),'e'),file=await sealTransfer(s,pass);
 assert.deepEqual(await openTransfer(file,pass),s);
 assert.doesNotMatch(await file.text(),/wardnote-transfer|演示/);
 await assert.rejects(openTransfer(file,pass+'x'),{code:'decrypt'});
 const bytes=new Uint8Array(await file.arrayBuffer());bytes[bytes.length-1]^=1;
 await assert.rejects(openTransfer(new Blob([bytes]),pass),{code:'decrypt'});
 bytes[0]=0;await assert.rejects(openTransfer(new Blob([bytes]),pass),{code:'invalid'});
});
test('follow-up status and reviewed referral feedback survive transfer without an internal patient link',()=>{
 const records=fixture();
 Object.assign(records[0].data,{followDate:today,followDone:true,patientKey:'internal-only'});
 records.find(x=>x.id==='x').data.feedback='Synthetic referral received';
 const s=buildTransfer(records,'e');
 assert.equal(s.encounter.data.followDate,today);assert.equal(s.encounter.data.followDone,true);
 assert.equal(s.records.find(r=>r.id==='x').data.feedback,'Synthetic referral received');
 assert.equal(s.encounter.data.patientKey,undefined);
 for(const change of [{followDate:'2025-02-29'},{followDate:''},{followDone:'yes'}]){
  const bad=structuredClone(s);Object.assign(bad.encounter.data,change);assert.equal(isTransfer(bad),false);
 }
 s.records.find(r=>r.id==='x').data.feedback={};assert.equal(isTransfer(s),false);
});
