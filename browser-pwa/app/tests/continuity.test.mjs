// SPDX-License-Identifier: LicenseRef-WardNote-Personal-Noncommercial-1.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {roundChanges,composeHandoff,preserveHandoff} from '../public/continuity.js';
import {sourcesChanged} from '../public/domain.js';
import {languageCodes} from '../public/languages.js';
const at=n=>`2026-10-18T${n}:00:00.000Z`;
const r=(id,type,data={},encounterId='e',hour='08')=>({id,type,encounterId,version:1,createdAt:at(hour),updatedAt:at(hour),data});
const e=r('e','encounter',{displayName:'Fixture',admitted:'2026-10-01',allergySummary:'UNKNOWN / 未评估'},'');
const prev=r('prev','note',{kind:'daily',date:'2026-10-18',fields:{course:'No fever; uncertain cause.',vitals:'95% / 2 L/min'},problems:[]});
const current=r('current','note',{kind:'daily',date:'2026-10-18',fields:{course:'Cough improved; cause uncertain.'},problems:[{title:'Issue',assessment:'Possible, not confirmed',plan:'Review next result'}]},'e','10');
test('comparison uses the preceding same-day round, not another patient or later note',()=>{
 const later=r('later','note',{...current.data,fields:{course:'FUTURE'}},'e','12');
 const other=r('foreign','note',{...current.data,fields:{course:'FOREIGN'}},'other','09');
 const c=roundChanges([e,prev,current,later,other],'e','current',at('14'));
 assert.equal(c.previous.id,'prev');assert.equal(c.to,at('10'));assert.equal(c.fields[0].after,current.data.fields.course);assert.equal(c.problemsChanged,true);
});
test('missing current fields remain empty and absent baseline is explicit',()=>{
 const c=roundChanges([prev,current],'e','current',at('11'));
 assert.deepEqual(c.fields.find(f=>f.key==='vitals'),{key:'vitals',before:'95% / 2 L/min',after:''});
 assert.equal(roundChanges([current],'e','current').previous,undefined);
 assert.equal(roundChanges([current],'other','current').current,undefined);
});
test('event interval uses saved times and excludes deleted, future and foreign records',()=>{
 const memo=r('memo','memo',{title:'Late entry'},'e','09'),deleted=r('deleted','lab',{deletedAt:at('09')},'e','09');
 const c=roundChanges([prev,current,memo,deleted,r('future','task',{},'e','13'),r('foreign','memo',{},'other','09')],'e','current',at('11'));
 assert.deepEqual(c.events.map(x=>x.record.id),['memo']);assert.equal(c.events[0].added,true);assert.equal(c.from,prev.createdAt);
});
test('SBAR copies literal negatives, uncertainty and task responsibility with provenance',()=>{
 const task=r('task','task',{title:'Culture pending',owner:'Team A',due:'2026-10-19T10:00',next:'Review original report',done:false});
 const h=composeHandoff(e,[e,prev,current,task,r('foreign','note',{...current.data,fields:{course:'FOREIGN'}},'other')],'en',at('11'));
 assert.equal(h.review,null);assert.ok(h.text.includes('Possible, not confirmed'));assert.ok(h.text.includes('Team A'));assert.ok(h.text.includes('2026-10-19T10:00'));assert.ok(h.text.includes('UNKNOWN / 未评估'));assert.ok(!h.text.includes('FOREIGN'));assert.ok(!h.text.includes(prev.data.fields.course));assert.ok(h.sources.every(s=>s.updatedAt&&s.version));
});
test('empty latest round cannot silently borrow the older assessment',()=>{
 const blank=r('blank','note',{kind:'daily',date:'2026-10-18',fields:{},problems:[]},'e','12');
 const h=composeHandoff(e,[e,current,blank],'en',at('13'));assert.ok(!h.text.includes('Possible, not confirmed'));assert.ok(h.text.includes('Not recorded; verify and complete.'));
});
test('new, updated, deleted sources and task completion invalidate handoff; unrelated data do not',()=>{
 const task=r('t','task',{title:'Open',done:false}),records=[e,current,task],h=composeHandoff(e,records,'en',at('12'));
 const stale=rs=>sourcesChanged({data:h},rs);
 assert.equal(stale(records),false);assert.equal(stale([...records,r('other','memo',{text:'not used'})]),false);assert.equal(stale([...records,r('foreign','lab',{},'other')]),false);
 assert.equal(stale([...records,r('lab','lab',{})]),true);assert.equal(stale(records.map(r=>r.id==='t'?{...r,data:{...r.data,done:true}}:r)),true);assert.equal(stale(records.map(r=>r.id==='current'?{...r,version:2}:r)),true);assert.equal(stale(records.filter(r=>r.id!=='current')),true);
});
test('manual handoff edits clear review and cannot replace source metadata or saved language',()=>{
 const h={...composeHandoff(e,[e,current],'en',at('12')),review:{clinician:'Original'}};
 const edited=preserveHandoff(h,{text:'Edited',sources:[],sourceEntries:[],handoffSnapshot:{},format:'other',review:{clinician:'forged'},labelLanguage:'zh'});
 assert.equal(edited.text,'Edited');assert.equal(edited.review,null);assert.deepEqual(edited.sources,h.sources);assert.deepEqual(edited.sourceEntries,h.sourceEntries);assert.deepEqual(edited.handoffSnapshot,h.handoffSnapshot);assert.equal(edited.labelLanguage,'en');assert.equal(edited.format,'wardnote-sbar/1');
});
test('eight-language SBAR labels preserve clinical source wording without Chinese UI leakage',()=>{
 for(const language of languageCodes){const h=composeHandoff(e,[e,current],language,at('12'));assert.ok(h.text.includes('Possible, not confirmed'));if(language!=='zh')assert.doesNotMatch(h.text.replaceAll('UNKNOWN / 未评估',''),/[\u3400-\u9fff]/,language);}
});

test('patient order is numeric by bed, independent of locale, deterministic and nonmutating',async()=>{
 const {orderedPatients}=await import('../public/continuity.js');
 const a=r('a','encounter',{bed:'10'}),b=r('b','encounter',{bed:'2'}),c=r('c','encounter',{}),d=r('d','encounter',{bed:'2'});
 const records=[a,c,d,current,b],before=JSON.stringify(records);
 assert.deepEqual(orderedPatients(records).map(r=>r.id),['b','d','a','c']);assert.equal(JSON.stringify(records),before);
});

test('editing an earlier round never replaces the latest round in a brief or the default voice target',async()=>{
 const {composeBrief,briefStale}=await import('../public/patient-brief.js');
 const {routingSnapshot}=await import('../public/voice-routing.js');
 const amended={...prev,updatedAt:at('13'),version:2};
 for(const kind of ['daily','initial']){
  const older={...amended,data:{...amended.data,kind,fields:{course:'EARLIER',hpi:'EARLIER'}}};
  const newer={...current,data:{...current.data,kind,problems:[],fields:{course:'CURRENT',hpi:'CURRENT'}}};
  const stale=composeBrief([older],'e');
  for(const pair of [[older,newer],[newer,older]]){
   const brief=composeBrief(pair,'e');
   assert.equal(brief.fields[kind==='daily'?'status':'reason'],'CURRENT');
   assert.deepEqual(brief.sources.map(x=>x.id),[newer.id]);
   assert.equal(briefStale({encounterId:'e',data:stale},pair),true);
   assert.equal(routingSnapshot(pair,'e','',newer.data.date).targets[kind].id,newer.id);
   assert.equal(routingSnapshot(pair,'e',older.id,newer.data.date).targets[kind].id,older.id);
   assert.ok(composeHandoff(e,pair,'en',at('14')).text.includes('CURRENT'));
   assert.equal(composeBrief([older,{...newer,data:{...newer.data,fields:{},problems:[]}}],'e').entries.length,0);
  }
 }
});
test('a missing, deleted or foreign round cannot borrow a previous round or render feedback',async()=>{
 const {roundFeedback}=await import('../public/continuity.js');
 const {changesCard}=await import('../public/continuity-ui.js');
 for(const missing of [null,{...current,encounterId:'other'},{...current,data:{...current.data,deletedAt:at('11')}}]){
  const rows=[prev,missing].filter(Boolean);
  assert.equal(roundChanges(rows,'e',current.id).previous,undefined);
  assert.equal(roundFeedback(rows,'e',current.id).previous,null);
  assert.doesNotMatch(changesCard(rows,'e',current.id),/No fever|data-action="continuity-source"/);
 }
});

test('period source details isolate one encounter, show exact sample times and preserve edited text',async()=>{
 const {composeSummary,sourceDifferences}=await import('../public/domain.js');
 const {sourceChangesContent,periodSources}=await import('../public/continuity-ui.js');
 const result=r('a','lab',{name:'Synthetic <test>',value:'5',sampledAt:'2026-10-18T06:30:12+08:00'});
 const moved=r('b','lab',{...result.data,name:'moved'});
 const missing=r('c','memo',{title:'not shown'}),foreign=r('foreign','memo',{title:'foreign title'});
 const old=[e,current,result,moved,missing,foreign];
 const s=r('summary','summary',{...composeSummary(e,old,'2026-10-18','2026-10-18'),text:'manual edit'});
 const rows=[e,current,{...result,version:2},{...moved,version:2,data:{...moved.data,sampledAt:'2026-10-19'}},
   {...missing,data:{...missing.data,deletedAt:at('11')}},{...foreign,encounterId:'another'},
   r('unknown','lab',{name:'unstamped',sampleTimeUnknown:true}),r('added','lab',{name:'fresh',sampledAt:'2026-10-18T09:01'}),
   r('out','lab',{name:'outside',sampledAt:'2026-10-19'}),r('other','note',{kind:'daily',fields:{course:'hidden'}},'other')];
 const before=structuredClone([s,rows]);
 assert.deepEqual(sourceDifferences(s,old),[]);
 assert.deepEqual(sourceDifferences(s,rows).map(x=>x.kind).sort(),['added','added','removed','unavailable','unavailable','updated']);
 const html=sourceChangesContent(s,rows);
 assert.match(html,/2026-10-18T06:30:12\+08:00/);
 assert.match(html,/采样时间待核实/);assert.match(html,/Synthetic &lt;test&gt;/);
 assert.match(html,/data-id="added"/);assert.match(html,/data-id="b"/);
 for(const body of [html,periodSources(s,rows)])assert.doesNotMatch(body,/data-id="(?:foreign|c|other|out)"|not shown|foreign title|outside|hidden|<test>/);
 assert.deepEqual([s,rows],before);
 assert.equal(sourcesChanged(s,[...old.slice(0,-1),{...foreign,encounterId:'another'}]),true);
 assert.equal(sourcesChanged(s,old.map(x=>x===missing?{...missing,data:{deletedAt:at('11')}}:x)),true);
 const legacy=r('legacy','summary',{sources:s.data.sources,text:'legacy'});
 assert.deepEqual(sourceDifferences(legacy,[...old,r('extra','lab',{})]),[]);
});
test('SBAR and brief changes include new and superseded sources without modifying manual text',async()=>{
 const {composeBrief,editBrief}=await import('../public/patient-brief.js');
 const {sourceDifferences}=await import('../public/domain.js');
 const {sourceChangesContent}=await import('../public/continuity-ui.js');
 const {setLanguage}=await import('../public/i18n.js');
 const task=r('t','task',{title:'Review original',done:false});
 const original=[e,prev,task],finished={...task,version:2,data:{...task.data,done:true}};
 const old=composeBrief(original,'e'),b=r('brief','brief',editBrief(old,{...old.fields,reason:'manual text'}));
 const sb=r('sbar','summary',composeHandoff(e,original));
 const rows=[e,prev,current,finished,r('result','lab',{name:'New result',sampledAt:'2026-10-17'})];
 assert.deepEqual(sourceDifferences(b,rows).map(x=>x.kind).sort(),['added','removed','removed']);
 assert.deepEqual(sourceDifferences(sb,rows).map(x=>x.kind).sort(),['added','added','removed']);
 assert.equal(b.data.fields.reason,'manual text');
 assert.deepEqual(sourceDifferences(sb,original),[]);
 try{
  for(const code of languageCodes){
   setLanguage(code);
   const html=sourceChangesContent(sb,rows);
   assert.match(html,/New result/);assert.match(html,/data-id="t"/);
   if(code!=='zh')assert.doesNotMatch(html,/[\u3400-\u9fff]/,code);
  }
 }finally{setLanguage('zh');}
});

test('dashboard index matches clinical order, review state and task order without keeping previous renders',async()=>{
 const {dashboardIndex,dailyNotes}=await import('../public/continuity.js');
 const today=prev.data.date,second=r('other','encounter',{discharged:today},'');
 const first=r('z','task',{done:false}),last=r('a','task',{done:false});
 const two=r('n','note',{...prev.data,review:{by:'fixture'}},'other');
 const tie=r('zzz','note',{...current.data,review:{by:'fixture'}},'e','10');
 const rows=[current,first,r('done','task',{done:true}),second,prev,two,e,last,tie,
  r('removed','note',{...current.data,deletedAt:at('12')},'e','14'),
  r('initial','note',{kind:'initial',date:today},'e','15'),
  r('legacy','reflection',{},''),r('outside','task',{done:false},'absent')];
 const view=dashboardIndex(rows,today);
 assert.deepEqual(view.patients,[second,e]);
 assert.deepEqual(view.tasks.map(t=>t.id),['z','a','outside']);
 assert.deepEqual(view.legacy.map(t=>t.id),['legacy']);
 for(const id of ['e','other']){
  const group=view.byId.get(id);
  assert.equal(group.last,dailyNotes(rows,id)[0]);
  assert.equal(group.hasToday,true);
  assert.equal(group.reviewed,id==='other');
 }
 assert.deepEqual(view.byId.get('e').tasks,[first,last]);
 first.data.done=true;
 prev.data.review=current.data.review={by:'fixture'};
 const fresh=dashboardIndex(rows,today);
 assert.equal(fresh.byId.get('e').reviewed,true);
 assert.deepEqual(fresh.byId.get('e').tasks,[last]);
 const tomorrow=dashboardIndex(rows,'2026-10-19').byId.get('e');
 assert.equal(tomorrow.hasToday,false);assert.equal(tomorrow.reviewed,false);
 assert.equal(dashboardIndex([second],today).byId.has('e'),false);
});
