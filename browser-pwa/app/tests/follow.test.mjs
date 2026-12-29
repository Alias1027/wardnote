import {test} from 'node:test';
import assert from 'node:assert/strict';
import {resolveLink,subject,historyOf,labGroups,due,matches,sources,careValid} from '../public/follow.js';
import {catalog} from '../public/care-text.js';
import {buildTransfer} from '../public/transfer.js';
const make=(date)=>({id:crypto.randomUUID(),type:'encounter',version:1,createdAt:new Date().toISOString(),updatedAt:new Date().toISOString(),data:{displayName:'Sim',caseId:'X',admitted:date,acuity:'unassessed'}});
test('Explicit linking; distinct visits, same name; detach without reassigning previous events',()=>{
 const a=make('2026-02-10'),b=make('2026-02-12'),rows=[a,b];
 assert.deepEqual(historyOf(rows,b),[b]);
 assert.throws(()=>resolveLink(rows,b,a.id,false));
 b.data.patientKey=resolveLink(rows,b,a.id,true);
 assert.deepEqual(historyOf(rows,b),[b,a]);assert.equal(subject(b),a.id);
 assert.throws(()=>resolveLink(rows,b,'detach',false));
 b.data.patientKey=resolveLink(rows,b,'detach',true);assert.deepEqual(historyOf(rows,b),[b]);
 assert.equal(buildTransfer(rows,a.id).encounter.data.acuity,'unassessed');
});
test('Due follow-ups include discharged visits but skip completed, absent or invalid dates',()=>{
 const a=make('2026-02-10');a.data.discharged='2026-02-13';a.data.followDate='2026-02-29';
 assert.deepEqual(due([a],'2026-03-01'),[]);a.data.followDate='2026-02-28';
 assert.deepEqual(due([a],'2026-02-28'),[a]);a.data.followDone=true;assert.deepEqual(due([a],'2026-03-01'),[]);
});
test('Cross-visit trends do not collapse units or manufacture time',()=>{
 const lab=(unit,extra={})=>({type:'lab',data:{name:'X',unit,verified:true,sampledAt:'2026-01-01T10:00',...extra}});
 assert.deepEqual(labGroups([lab('mg'),lab('Mg'),lab('mg'),lab(''),lab('mg',{sampleTimeUnknown:true}),lab('mg',{verified:false})]).map(x=>x.length),[2,1]);
});
test('Changes revoke transfer readiness; cross-visit and invalid references fail',()=>{
 const a=make('2026-02-10'),other=make('2026-02-11'),rows=[a,other],refs=sources(rows,a.id);
 other.version++;assert.equal(matches(rows,a.id,refs),true);
 const changed={id:crypto.randomUUID(),version:1,type:'medEvent',encounterId:a.id,data:{drug:'X',action:'review',date:'2026-03-02'}};
 rows.push(changed);assert.equal(matches(rows,a.id,refs),false);
 assert.equal(careValid('medEvent',changed.data,a.id,rows),true);
 assert.equal(careValid('medEvent',{...changed.data,date:'2026-02-29'},a.id,rows),false);
 assert.equal(careValid('transition',{text:'X',kind:'referral',sources:refs},a.id,rows),false);
});
test('Every continuity label includes all eight locales',()=>{for(const [k,vals] of Object.entries(catalog)){assert.equal(vals.length,8,k);assert.ok(vals.every(v=>v.trim()),k);}});

