import {listenForBrowser} from './browser-test-server.mjs';
// SPDX-License-Identifier: LicenseRef-WardNote-Personal-Noncommercial-1.0
import {createRequire} from 'node:module';
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {resolve,join,relative,sep} from 'node:path';
import assert from 'node:assert/strict';
import {createApp} from '../server.mjs';
import {blankNote,dateLocal} from '../public/domain.js';
import {languageCodes} from '../public/languages.js';
import {translate} from '../public/locale-core.js';
import {seed,localJson,localRecord,reloadAndUnlock,failDeviceWrites} from './browser-support.mjs';
const require=createRequire(import.meta.url),{chromium}=require(process.env.NOTE_PLAYWRIGHT_MODULE||'playwright');
const qa=resolve(import.meta.dirname,'../../work/qa');mkdirSync(qa,{recursive:true});const temp=mkdtempSync(join(qa,'navigation-'));process.env.TEMP=temp;process.env.TMP=temp;
const app=createApp({dataDir:join(temp,'server')});await listenForBrowser(app.server);const base='http://127.0.0.1:'+app.server.address().port;
const checks=[],errors=[],external=[],password='synthetic-navigation-password';let browser,page;
const mark=s=>{checks.push(s);console.log('PASS '+s);};
try{
 browser=await chromium.launch({headless:true,executablePath:process.env.NOTE_BROWSER||undefined,args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--disable-background-networking','--no-first-run']});const context=await browser.newContext({viewport:{width:1366,height:1000},permissions:['microphone']});page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(!r.url().startsWith(base)&&/^https?:/.test(r.url()))external.push(r.url());});
 await page.goto(base);await page.locator('#username').fill('test-user');await page.locator('#password').fill(password);await page.locator('#repeat').fill(password);await page.locator('#auth-form button[type=submit]').click();await page.locator('.shell').waitFor();
 const a=await seed(page,'encounter','',{displayName:'Synthetic Alpha',bed:'02',caseId:'DEMO-A',admitted:dateLocal(),acuity:'serious'});
 const b=await seed(page,'encounter','',{displayName:'Synthetic Beta',bed:'10',caseId:'DEMO-B',admitted:dateLocal(),acuity:'stable'});
 const out=await seed(page,'encounter','',{displayName:'Synthetic Discharged',bed:'01',caseId:'DEMO-OUT',admitted:dateLocal(),discharged:dateLocal()});
 const n=await seed(page,'note',a.id,{...blankNote(),fields:{course:'Possible cause, not confirmed.'},problems:[]});
 const other=await seed(page,'note',b.id,{...blankNote(),fields:{course:'FOREIGN_SOURCE'},problems:[]});
 const task=await seed(page,'task',a.id,{title:'Review culture',kind:'result',owner:'Owner A',due:dateLocal()+'T18:00',next:'Check original result before action',done:false});
 await seed(page,'task',a.id,{title:'Completed task',done:true});await seed(page,'task',b.id,{title:'FOREIGN_TASK',done:false});
 await reloadAndUnlock(page,password);
 for(const width of [320,390,680,820,1024,1440]){
  await page.setViewportSize({width,height:850});
  assert.ok(await page.locator('.census-wrap').evaluate(el=>el.scrollWidth<=el.clientWidth+1),'All census fields fit at '+width);
  const menu=page.locator('.mobile-menu');
  assert.equal(await menu.isVisible(),width<=940);
  if(width<=940){
   await menu.click();assert.equal(await menu.getAttribute('aria-expanded'),'true');
   assert.ok(await page.locator('.sidebar.open .nav-item.active').isVisible());
   await page.keyboard.press('Escape');assert.equal(await menu.getAttribute('aria-expanded'),'false');
   assert.ok(await menu.evaluate(b=>document.activeElement===b));
  }
 }
 const search=page.locator('#patient-search');
 await search.fill('not-a-bed');assert.ok(await page.locator('#census-no-match').isVisible());
 await search.fill(' DEMO-A ');assert.equal(await page.locator('.census tbody tr:visible').count(),1);
 await search.clear();assert.equal(await page.locator('.census tbody tr:visible').count(),2);
 mark('Responsive census keeps all columns and filtering, with a keyboard-operable drawer');
 await page.setViewportSize({width:1366,height:1000});await page.locator('[data-patient-entry][data-id="'+a.id+'"]').click();
 assert.ok(await page.locator('.safety-strip').evaluate(n=>Boolean(n.compareDocumentPosition(document.querySelector('#patient-brief'))&Node.DOCUMENT_POSITION_FOLLOWING)));
 const nav=()=>page.locator('.patient-navigation');
 // Back waits for durable storage and must not rebuild the outgoing patient's brief.
 await page.evaluate(()=>{
  const observer=new MutationObserver(batch=>{
   for(const row of batch)for(const node of row.addedNodes)if(node.id==='patient-brief')window.briefPaints++;
  });
  window.briefPaints=0;observer.observe(document.querySelector('.patient-banner'),{childList:true,subtree:true});
 });
 await page.locator('textarea[data-record="'+n.id+'"][data-path="fields.course"]').fill('Confirmed before returning');
 await nav().locator('[data-action=back]').click();
 await page.locator('.census').waitFor();
 assert.equal((await localJson(page,'/records')).records.find(x=>x.id===n.id).data.fields.course,'Confirmed before returning');
 assert.equal(await page.evaluate(()=>window.briefPaints),0,'no obsolete patient card repaint on back');
 await page.locator('[data-patient-entry][data-id="'+a.id+'"]').click();
 assert.equal(await page.locator('textarea[data-record="'+n.id+'"][data-path="fields.course"]').inputValue(),'Confirmed before returning');
 mark('Returning to the census waits for durable edits without rebuilding the outgoing brief');
 await failDeviceWrites(page,true);
 const course=page.locator('textarea[data-record="'+n.id+'"][data-path="fields.course"]');
 await course.fill('Retry return');
 await nav().locator('[data-action=back]').click();
 await page.waitForFunction(()=>document.querySelector('.save-state')?.textContent.includes('保存未完成'));
 assert.equal(await course.inputValue(),'Retry return');
 assert.equal((await localRecord(page,n.id)).data.fields.course,'Confirmed before returning');
 await failDeviceWrites(page,false);
 await nav().locator('[data-action=back]').click();
 await page.locator('.census').waitFor();
 assert.equal((await localRecord(page,n.id)).data.fields.course,'Retry return');
 await page.locator('[data-patient-entry][data-id="'+a.id+'"]').click();
 mark('A failed return stays on the patient and a successful retry persists the edit');
 // A second keystroke can land while IndexedDB is committing the first edit.
 await page.evaluate(async()=>{
  const {device}=await import('/offline-api.js'),original=device.write;
  device.write=async function(...args){
   device.write=original;
   await new Promise(release=>{window.finishSave=release;});
   return original.apply(this,args);
  };
 });
 await course.fill('In flight');
 await nav().locator('[data-action=back]').click();
 await page.waitForFunction(()=>typeof window.finishSave==='function');
 await course.fill('Second edit during commit');
 await page.evaluate(()=>window.finishSave());
 await page.locator('.census').waitFor();
 assert.equal((await localRecord(page,n.id)).data.fields.course,'Second edit during commit');
 await page.locator('[data-patient-entry][data-id="'+a.id+'"]').click();
 mark('The last keystroke during a pending write is on disk before the dashboard reopens');
 assert.equal(await nav().getByText('上一位患者',{exact:true}).isDisabled(),true);assert.equal(await nav().getByText('下一位患者',{exact:true}).getAttribute('data-id'),b.id);
 await page.locator('[data-action=patient-list]').click();assert.deepEqual(await page.locator('.patient-switch-entry').evaluateAll(es=>es.map(e=>e.dataset.id)),[a.id,b.id]);await page.locator('#patient-switch-search').fill('demo-b');assert.equal(await page.locator('.patient-switch-entry:visible').count(),1);assert.equal(await page.locator('.patient-switch-entry:visible').getAttribute('data-id'),b.id);await page.locator('#patient-switch-search').fill('missing');assert.equal(await page.locator('#patient-switch-empty').isVisible(),true);await page.locator('#modal [data-action=close-modal]').first().click();mark('在院患者按床位排序，出院患者不混入；标识搜索和空结果明确');
 await page.locator('textarea[data-record="'+n.id+'"][data-path="fields.course"]').fill('Saved before patient switch');await nav().getByText('下一位患者',{exact:true}).click();await page.locator('.patient-banner h1').filter({hasText:'Synthetic Beta'}).waitFor();assert.equal((await localRecord(page,n.id)).data.fields.course,'Saved before patient switch');assert.equal(await page.locator('#note-select').inputValue(),other.id);assert.ok(!(await page.locator('.content').innerText()).includes('Review culture'));await nav().getByText('上一位患者',{exact:true}).click();mark('切换前保存草稿，患者上下文、记录及待办保持隔离');
 await failDeviceWrites(page,true);await page.locator('textarea[data-record="'+n.id+'"][data-path="fields.course"]').fill('Retry without loss');await nav().getByText('下一位患者',{exact:true}).click();await page.waitForFunction(()=>document.querySelector('.save-state')?.textContent.includes('保存未完成'));assert.equal(await page.locator('.patient-banner h1').textContent(),'Synthetic Alpha');assert.equal(await page.locator('textarea[data-record="'+n.id+'"][data-path="fields.course"]').inputValue(),'Retry without loss');await failDeviceWrites(page,false);await nav().getByText('下一位患者',{exact:true}).click();await page.locator('.patient-banner h1').filter({hasText:'Synthetic Beta'}).waitFor();await nav().getByText('上一位患者',{exact:true}).click();mark('写入失败阻止患者切换，恢复后保留原草稿');
 if(!await page.locator('#patient-memos').evaluate(el=>el.open))await page.locator('#patient-memos>summary').click();await page.locator('[data-action=memo-voice]').click();await page.locator('input[name=confirmed]').check();await page.locator('#modal button[type=submit]').click();await page.locator('#capture-bar:not([hidden])').waitFor();await nav().getByText('下一位患者',{exact:true}).click();assert.equal(await page.locator('.patient-banner h1').textContent(),'Synthetic Alpha');await page.waitForTimeout(1200);await page.locator('[data-action=stop-record]').click();await page.locator('#capture-bar').waitFor({state:'hidden'});assert.ok((await localJson(page,'/records')).records.some(r=>r.type==='recording'&&r.encounterId===a.id&&r.data.finalized));mark('录音期间阻止切换，虚构录音仍归属原患者');
 const submit=async()=>{await page.locator('#modal button[type=submit]').click();await page.locator('#modal').waitFor({state:'hidden'});};
 await page.locator('[data-action=tab][data-tab=review]').first().click();await nav().getByText('下一位患者',{exact:true}).click();assert.equal(await page.locator('.primary-tabs [aria-current=page]').getAttribute('data-tab'),'review');await nav().getByText('上一位患者',{exact:true}).click();
 await page.locator('[data-action=handoff-preview]').click();await submit();let h=(await localJson(page,'/records')).records.filter(r=>r.data.format==='wardnote-sbar/1').at(-1);
 await page.locator('[data-action=verify-summary][data-id="'+h.id+'"]').click();await submit();await page.locator('.handoff-tasks>summary').click();assert.ok((await page.locator('.handoff-tasks').innerText()).includes('Owner A'));assert.ok(!(await page.locator('.handoff-tasks').innerText()).includes('FOREIGN_TASK'));assert.ok(!(await page.locator('.handoff-tasks').innerText()).includes('Completed task'));mark('保留当前分区，交接共用原待办的负责人、期限及下一步');await page.locator('#toast').waitFor({state:'hidden'});await page.locator('.handoff-tasks').screenshot({path:join(qa,'handoff-tasks-zh.png')});
 await failDeviceWrites(page,true);await page.locator('.handoff-tasks [data-task="'+task.id+'"]').click();await page.waitForFunction(id=>!document.querySelector('.handoff-tasks [data-task="'+id+'"]').checked,task.id);assert.equal((await localRecord(page,task.id)).data.done,false);await failDeviceWrites(page,false);await page.locator('.handoff-tasks [data-task="'+task.id+'"]').click();await page.waitForFunction(()=>document.querySelector('.handoff-tasks>summary')?.textContent.includes('0'));assert.equal((await localRecord(page,task.id)).data.completedBy,'test-user');assert.equal(await page.locator('[data-action=handoff-copy][data-id="'+h.id+'"]').isDisabled(),true);assert.equal((await localJson(page,'/records')).records.filter(r=>r.type==='task').length,3);mark('完成失败还原勾选，成功仅更新原事项并使旧交接预览失效');
 await page.locator('[data-action=handoff-sources][data-id="'+h.id+'"]').click();await page.locator('#modal [data-action=continuity-source][data-id="'+task.id+'"]').click();assert.ok((await page.locator('#modal').innerText()).includes('已完成'));await page.locator('#modal [data-action=brief-open-source]').click();assert.equal(await page.locator('#float-tasks [data-task="'+task.id+'"]').isChecked(),true);await page.locator('#float-tasks [data-action=panel-toggle]').click();
 await page.locator('[data-action=handoff-sources][data-id="'+h.id+'"]').click();await page.locator('#modal [data-action=continuity-source][data-id="'+n.id+'"]').click();assert.ok((await page.locator('#modal').innerText()).includes('待核对'));await page.locator('#modal [data-action=brief-open-source]').click();assert.equal(await page.locator('#note-select').inputValue(),n.id);mark('来源区分保存时引用与当前状态，可直达原待办或原始查房');
 await page.locator('#toast').waitFor({state:'hidden'});for(const code of languageCodes){await page.locator('[data-ui-language]').selectOption(code);await page.waitForFunction(()=>!document.querySelector('[data-ui-language]')?.disabled);assert.equal(await page.locator('[data-action=patient-list]').textContent(),translate('切换患者',code));await page.locator('[data-action=patient-list]').click();assert.ok((await page.locator('#modal').innerText()).includes(translate('按床位顺序，仅显示在院患者。',code)));for(const width of [1366,390]){await page.setViewportSize({width,height:1000});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);}await page.locator('#modal [data-action=close-modal]').first().click();await page.locator('[data-action=tab][data-tab=review]').first().click();await page.locator('.handoff-tasks>summary').click();assert.ok((await page.locator('.handoff-tasks').innerText()).includes(translate('与查房待办共用记录；查看结果不代表已处理。',code)));if(code==='ur')await page.screenshot({path:join(qa,'navigation-ur-mobile.png'),fullPage:true});await page.setViewportSize({width:1366,height:1000});await page.locator('.primary-tabs [data-tab=daily]').click();}
 mark('八语言导航和交接文案一致，390px与RTL无横向溢出');
 await page.locator('[data-ui-language]').selectOption('zh');await page.waitForFunction(()=>!document.querySelector('[data-ui-language]')?.disabled);await page.locator('#toast').waitFor({state:'hidden'});await page.locator('[data-action=patient-list]').click();await page.screenshot({path:join(qa,'patient-switch-zh.png')});await page.locator('#modal [data-action=close-modal]').first().click();await page.locator('[data-action=tab][data-tab=review]').first().click();await page.locator('.handoff-tasks>summary').click();
 await page.evaluate(()=>navigator.serviceWorker.ready);await page.waitForFunction(()=>!!navigator.serviceWorker.controller);await context.setOffline(true);await reloadAndUnlock(page,password);await page.locator('[data-patient-entry][data-id="'+a.id+'"]').click();await page.locator('[data-action=patient-list]').click();await page.locator('.patient-switch-entry[data-id="'+b.id+'"]').click();assert.equal(await page.locator('.patient-banner h1').textContent(),'Synthetic Beta');assert.equal(await page.locator('#modal').isVisible(),false);await page.locator('[data-action=lock]').click();await page.locator('#auth-form').waitFor();assert.equal(await page.locator('.patient-navigation').count(),0);assert.deepEqual(errors,[]);assert.deepEqual(external,[]);mark('真正断网重载仍可切换，注销清除导航，零外部请求及页面异常');
}catch(error){errors.push(error.message);console.error(error);await page?.screenshot({path:join(qa,'navigation-failure.png'),fullPage:true}).catch(()=>{});process.exitCode=1;}
finally{writeFileSync(join(qa,'navigation-results.json'),JSON.stringify({time:new Date().toISOString(),checks,errors,externalRequests:external.length},null,2));await browser?.close();await app.close();const rel=relative(qa,temp);if(!rel||rel==='..'||rel.startsWith('..'+sep))throw Error('Unsafe cleanup');rmSync(temp,{recursive:true,force:true,maxRetries:5,retryDelay:300});}


