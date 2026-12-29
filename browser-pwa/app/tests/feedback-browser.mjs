import {listenForBrowser} from './browser-test-server.mjs';
// SPDX-License-Identifier: LicenseRef-WardNote-Personal-Noncommercial-1.0
import {createRequire} from 'node:module';
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {resolve,join,relative,sep} from 'node:path';
import assert from 'node:assert/strict';
import {createApp} from '../server.mjs';
import {blankNote,dateLocal} from '../public/domain.js';
import {translate} from '../public/locale-core.js';
import {seed,localJson,localRecord,reloadAndUnlock} from './browser-support.mjs';
const require=createRequire(import.meta.url),{chromium}=require(process.env.NOTE_PLAYWRIGHT_MODULE||'playwright');
const qa=resolve(import.meta.dirname,'../../work/qa');mkdirSync(qa,{recursive:true});const temp=mkdtempSync(join(qa,'feedback-'));process.env.TEMP=temp;process.env.TMP=temp;
const app=createApp({dataDir:join(temp,'server')});await listenForBrowser(app.server);const base='http://127.0.0.1:'+app.server.address().port;
const checks=[],errors=[],password='synthetic-feedback-password';let browser,page;
const mark=s=>{checks.push(s);console.log('PASS '+s);};
try{
 browser=await chromium.launch({headless:true,executablePath:process.env.NOTE_BROWSER||undefined,args:['--disable-background-networking','--no-first-run']});const context=await browser.newContext({viewport:{width:1366,height:1000}});page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));
 await page.goto(base);await page.locator('#username').fill('test-user');await page.locator('#password').fill(password);await page.locator('#repeat').fill(password);await page.locator('#auth-form button[type=submit]').click();await page.locator('.shell').waitFor();
 const e=await seed(page,'encounter','',{displayName:'Synthetic A',admitted:dateLocal()}),other=await seed(page,'encounter','',{displayName:'Synthetic B',admitted:dateLocal()});
 const previous=await seed(page,'note',e.id,{...blankNote(),fields:{course:'Same clinical text'},problems:[{title:'Possible infection',assessment:'Cause uncertain',plan:'Review the report',monitor:'Reassess after report'}]}),current=await seed(page,'note',e.id,{...blankNote(),fields:{course:'Same clinical text'},problems:[{title:'Possible infection',assessment:'Cause uncertain',plan:'Review the report',monitor:'Reassess after report'}]});
 const foreign=await seed(page,'note',other.id,{...blankNote(),problems:[{title:'FOREIGN_PROBLEM'}]});
 await page.evaluate(async({previous,current})=>{const {device}=await import('/offline-api.js');await device.mutate(s=>{for(const [id,offset]of[[previous,3600000],[current,1800000]]){const r=s.records.find(x=>x.id===id);r.createdAt=r.updatedAt=new Date(Date.now()-offset).toISOString();}});},{previous:previous.id,current:current.id});
 await localJson(page,'/records/'+previous.id+'/verify','POST',{version:previous.version});
 await reloadAndUnlock(page,password);
 assert.match(await page.locator('.census tr').filter({hasText:'Synthetic A'}).innerText(),/待复核/);
 await page.locator('[data-view=patients]').first().click();
 const patientCard=page.locator('.patient-card[data-id="'+e.id+'"]');
 assert.match(await patientCard.innerText(),/今日记录待复核/);
 await patientCard.click();
 assert.equal(await page.locator('#note-select').inputValue(),current.id);
 const dates=await page.locator('#note-select option').allTextContents();
 assert.equal(new Set(dates).size,2);assert.ok(dates.every(s=>s.includes('#')));
 await page.locator('.tool-rail [data-panel=voice]').click();
 // The voice panel opens after its encrypted draft has been created.
 await page.locator('#float-voice #voice-target').waitFor({state:'visible'});
 const choices=await page.locator('#voice-target option').evaluateAll(opts=>opts.slice(1).map(o=>[o.value,o.textContent]));
 assert.deepEqual(choices.map(row=>row[0]),[current.id,previous.id]);assert.equal(new Set(choices.map(row=>row[1])).size,2);
 await page.locator('#float-voice [data-action=panel-toggle]').click();
 mark('same-day review stays pending and both note pickers distinguish rounds after an earlier note is reviewed');
 await page.locator('[data-action=panel-toggle][data-panel=tasks]').first().click();await page.locator('#float-tasks [data-action=new-task]').click();await page.locator('#modal input[name=title]').fill('Review report');await page.locator('#modal textarea[name=outcome]').fill('Report checked; cause remains uncertain');await page.locator('.task-link-picker>summary').click();
 const opts=await page.locator('#modal select[name=problemLink] option').allTextContents();assert.ok(!opts.join(' ').includes('FOREIGN_PROBLEM'));const values=await page.locator('#modal select[name=problemLink] option').evaluateAll(els=>els.map(e=>e.value));assert.equal(values.length,3);assert.equal(new Set(opts.slice(1)).size,2);await page.locator('#modal select[name=problemLink]').selectOption('select-1');await page.locator('#modal button[type=submit]').click();await page.locator('#modal').waitFor({state:'hidden'});
 let task=(await localJson(page,'/records')).records.find(r=>r.type==='task');assert.equal(task.data.problemRef.noteId,previous.id);assert.equal(task.data.problemRef.problem.monitor,'Reassess after report');mark('manual task link preserves selected source and excludes another patient');
 await page.locator('#float-tasks [data-action=panel-toggle]').click();await page.locator('#round-changes>summary').click();await page.locator('.round-feedback>summary').click();const panel=await page.locator('.round-feedback').innerText();assert.ok(panel.includes('Review the report'));assert.ok(panel.includes('Report checked; cause remains uncertain'));assert.ok(panel.includes('待办完成不代表临床问题已解决'));mark('same-text rounds show previous plan, expected response and actual task feedback');
 const noteBefore=await localRecord(page,current.id);task=await localJson(page,'/records/'+task.id,'PUT',{version:task.version,data:{...task.data,done:true,completedAt:new Date().toISOString()}});assert.deepEqual((await localRecord(page,current.id)).data,noteBefore.data);const prior=await localRecord(page,previous.id);await localJson(page,'/records/'+previous.id,'PUT',{version:prior.version,data:{...prior.data,problems:[{title:'New judgment',plan:'Changed plan'}]}});
 await reloadAndUnlock(page,password);await page.locator('[data-patient-entry][data-id="'+e.id+'"]').first().click();await page.locator('#round-changes>summary').click();await page.locator('.round-feedback>summary').click();await page.locator('.round-feedback .task-problem-link>summary').click();assert.ok((await page.locator('.round-feedback').innerText()).includes('关联来源已变化'));assert.ok((await page.locator('.round-feedback').innerText()).includes('Review the report'));assert.equal((await localRecord(page,task.id)).data.problemRef.problem.title,'Possible infection');await page.locator('.round-feedback').screenshot({path:join(qa,'feedback-stale-zh.png')});mark('source changes require recheck and task completion never resolves the diagnosis');
 const forged={...task.data,problemRef:{...task.data.problemRef,noteId:foreign.id}};await assert.rejects(()=>localJson(page,'/records','POST',{type:'task',encounterId:e.id,data:forged}),/患者归属/);const syncError=await page.evaluate(async({task,forged})=>{const {RemoteWorkspace}=await import('/offline-sync.js'),remote=new RemoteWorkspace();try{await remote.importSnapshot({context:remote.context(),remoteId:'synthetic-remote',records:[{...task,id:crypto.randomUUID(),data:forged}]});return '';}catch(error){return error.message;}},{task,forged});assert.match(syncError,/患者归属/);mark('offline API and sync import reject a manipulated cross-patient source ID');
 const packet=await page.evaluate(async()=>await(await(await import('/offline-api.js')).device.backup()).text());assert.ok(!packet.includes('Possible infection'));const restoredContext=await browser.newContext(),restored=await restoredContext.newPage();await restored.goto(base);const state=await restored.evaluate(async({packet,password})=>{const {device}=await import('/offline-api.js'),{authenticateAccount}=await import('/accounts.js');await authenticateAccount(device,{username:'restored-feedback',password,file:[new File([packet],'backup.wnbackup')]});return device.state();},{packet,password});assert.deepEqual(state.records.find(r=>r.id===task.id).data.problemRef,task.data.problemRef);await restoredContext.close();mark('encrypted backup restores literal links and original snapshot metadata');
 const badPacket=await page.evaluate(async({taskId,foreignId})=>{const {device}=await import('/offline-api.js'),state=await device.state(),packet=JSON.parse(await(await device.backup()).text());state.records.find(r=>r.id===taskId).data.problemRef.noteId=foreignId;packet.state=await device.seal(new TextEncoder().encode(JSON.stringify(state)),`state:${device.meta.id}`);return JSON.stringify(packet);},{taskId:task.id,foreignId:foreign.id});const badContext=await browser.newContext(),badPage=await badContext.newPage();await badPage.goto(base);const badRestore=await badPage.evaluate(async({packet,password})=>{const {device}=await import('/offline-api.js'),{authenticateAccount}=await import('/accounts.js');try{await authenticateAccount(device,{username:'rejected-feedback',password,file:[new File([packet],'backup.wnbackup')]});return '';}catch(error){return error.message;}},{packet:badPacket,password});assert.match(badRestore,/备份或密码校验失败/);await badContext.close();mark('restore rejects encrypted but cross-patient linked snapshots before creating a vault');
 for(const code of ['zh','en','fr','ru','es','ar','hi','ur']){await page.locator('[data-ui-language]').selectOption(code);await page.waitForFunction(()=>!document.querySelector('[data-ui-language]')?.disabled);if(!await page.locator('#round-changes').evaluate(e=>e.open))await page.locator('#round-changes>summary').click();if(!await page.locator('.round-feedback').evaluate(e=>e.open))await page.locator('.round-feedback>summary').click();assert.equal(await page.locator('.round-feedback>summary').textContent(),translate('上次计划与结果反馈',code));await page.setViewportSize({width:390,height:1000});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);await page.setViewportSize({width:1366,height:1000});}
 const period=await localJson(page,'/summaries','POST',{encounterId:e.id,from:dateLocal(),to:dateLocal()});
 const incoming=await localJson(page,'/records','POST',{type:'lab',encounterId:e.id,data:{name:'Synthetic late result',value:'1',unit:'unit',sampledAt:dateLocal()+'T08:00',source:'fixture'}});
 await assert.rejects(()=>localJson(page,'/records/'+period.id+'/verify','POST',{version:period.version}),/来源已变更/);
 const savedPeriod=await localRecord(page,period.id);assert.equal(savedPeriod.data.text,period.data.text);assert.equal(savedPeriod.data.review,null);
 const replacement=await localJson(page,'/summaries','POST',{encounterId:e.id,from:dateLocal(),to:dateLocal()});
 assert.ok(replacement.data.sources.some(x=>x.id===incoming.id));
 mark('new in-period result blocks stale offline summary verification without rewriting its text');
 await reloadAndUnlock(page,password);
 await page.locator('[data-patient-entry][data-id="'+e.id+'"]').first().click();
 await page.locator('[data-action=tab][data-tab=review]').first().click();
 await page.setViewportSize({width:390,height:1000});
 const diff=page.locator('[data-source-changes="'+period.id+'"]');
 for(const code of ['zh','en','fr','ru','es','ar','hi','ur']){
  await page.locator('[data-ui-language]').selectOption(code);
  await page.waitForFunction(()=>!document.querySelector('[data-ui-language]')?.disabled);
  await diff.evaluate(el=>el.closest('.summary-card').open=true);
  assert.equal(await diff.locator('summary').textContent(),translate('查看来源变化',code));
  if(!await diff.evaluate(el=>el.open))await diff.locator('summary').click();
  await diff.locator('[data-action=continuity-source]').waitFor();
  assert.match(await diff.innerText(),/Synthetic late result/);
  assert.match(await diff.innerText(),/T08:00/);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
 }
 await diff.locator('[data-action=continuity-source][data-id="'+incoming.id+'"]').click();
 assert.match(await page.locator('#modal').innerText(),/Synthetic late result/);
 await page.locator('#modal [data-action=close-modal]').first().click();
 assert.equal((await localRecord(page,period.id)).data.text,period.data.text);
 mark('stale period exposes the added result with its original sample time in all eight languages');
 assert.deepEqual(errors,[]);mark('eight-language mobile layout preserves clinical wording without overflow');
}catch(error){errors.push(error.message);console.error(error);await page?.screenshot({path:join(qa,'feedback-failure.png'),fullPage:true}).catch(()=>{});process.exitCode=1;}
finally{writeFileSync(join(qa,'feedback-results.json'),JSON.stringify({time:new Date().toISOString(),checks,errors},null,2));await browser?.close();await app.close();const rel=relative(qa,temp);if(!rel||rel==='..'||rel.startsWith('..'+sep))throw Error('Unsafe cleanup');rmSync(temp,{recursive:true,force:true,maxRetries:5,retryDelay:300});}
