import {listenForBrowser} from './browser-test-server.mjs';
// SPDX-License-Identifier: LicenseRef-WardNote-Personal-Noncommercial-1.0
import {createRequire} from 'node:module';
import {mkdirSync,mkdtempSync,rmSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve,join,relative,sep} from 'node:path';
import assert from 'node:assert/strict';
import {createApp} from '../server.mjs';
import {seed,localJson,localRecord,reloadAndUnlock} from './browser-support.mjs';
import {blankNote,dateLocal} from '../public/domain.js';
import {languageCodes} from '../public/languages.js';
import {translate} from '../public/locale-core.js';
const require=createRequire(import.meta.url),{chromium}=require(process.env.NOTE_PLAYWRIGHT_MODULE||'playwright');
const qa=resolve(import.meta.dirname,'../../work/qa');mkdirSync(qa,{recursive:true});const temp=mkdtempSync(join(qa,'time-browser-'));process.env.TEMP=temp;process.env.TMP=temp;
const app=createApp({dataDir:join(temp,'server')});await listenForBrowser(app.server);const base='http://127.0.0.1:'+app.server.address().port;
let browser,page;const errors=[],checks=[],external=[],password='synthetic-time-password';const mark=s=>{checks.push(s);console.log('PASS '+s);};
try{
 browser=await chromium.launch({headless:true,executablePath:process.env.NOTE_BROWSER||undefined,args:['--disable-background-networking','--no-first-run']});
 const context=await browser.newContext({viewport:{width:1366,height:1000}});await context.route('**/*',r=>{const url=r.request().url();if(url.startsWith(base+'/')||/^(data:|blob:)/.test(url))return r.continue();external.push(url);return r.abort();});
 page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(base);
 await page.locator('#username').fill('test-user');await page.locator('#password').fill(password);await page.locator('#repeat').fill(password);await page.locator('#auth-form button[type=submit]').click();await page.locator('.shell').waitFor();
 const e=await seed(page,'encounter','',{displayName:'Synthetic time fixture',admitted:dateLocal(),caseId:'TEST-TIME'});await seed(page,'note',e.id,blankNote());
 const legacy=await seed(page,'lab',e.id,{name:'Legacy timestamp',value:'5.1',unit:'unit',source:'Synthetic report',sampledAt:'2026-10-03T09:25:00+08:00',date:'2026-10-03',verified:false});
 await reloadAndUnlock(page,password);await page.locator('[data-patient-entry][data-id="'+e.id+'"]').click();await page.locator('[data-action=tab][data-tab=results]').first().click();
 await page.locator('[data-action=new-lab]').click();assert.equal(await page.locator('#m-sampledAt').inputValue(),'');assert.equal(await page.locator('[name=sampleTimeUnknown]').isChecked(),false);
 await page.locator('#m-name').fill('Unknown sample');await page.locator('#m-value').fill('4.2');await page.locator('#m-unit').fill('unit');await page.locator('#m-source').fill('Synthetic report');
 await page.locator('#modal button[type=submit]').click();assert.equal(await page.locator('#modal').isVisible(),true);assert.equal((await localJson(page,'/records')).records.filter(r=>r.type==='lab').length,1);
 await page.locator('[name=verified]').check();await page.locator('[name=sampleTimeUnknown]').check();assert.equal(await page.locator('[name=verified]').isDisabled(),true);assert.equal(await page.locator('[name=verified]').isChecked(),false);assert.equal(await page.locator('#m-sampledAt').isDisabled(),true);
 await page.locator('#modal button[type=submit]').click();await page.locator('#modal').waitFor({state:'hidden'});
 const unknown=(await localJson(page,'/records')).records.find(r=>r.type==='lab'&&r.data.name==='Unknown sample');assert.equal(unknown.data.sampleTimeUnknown,true);assert.equal(unknown.data.sampledAt,'');assert.equal(unknown.data.date,'');assert.equal(unknown.data.verified,false);
 assert.match(await page.locator('tr').filter({hasText:'Unknown sample'}).textContent(),/采样时间待核实/);mark('New results have no invented time; explicit unknown saves offline and cannot be fully verified');
 const status=await page.evaluate(async encounterId=>{const {localApi}=await import('/offline-api.js');try{return (await localApi('/records','POST',{type:'lab',encounterId,data:{name:'Rejected',value:'1',unit:'unit',source:'report',sampledAt:'2026-02-30T08:00'}})).status;}catch(e){return e.status;}},e.id);assert.equal(status,400);
 await page.locator('[data-action=tab][data-tab=daily]').first().click();await page.locator('.undated-results').waitFor();assert.match(await page.locator('.undated-results').textContent(),/Unknown sample/);assert.doesNotMatch(await page.locator('.trends-table').textContent(),/Unknown sample/);mark('Offline API rejects impossible dates; undated results remain visible outside the dated trend');
 await page.locator('.patient-banner details').first().evaluate(d=>d.open=true);await page.locator('[data-action=export]').click();const pending=page.waitForEvent('download');await page.locator('[data-action=export-csv]').click();const download=await pending;const csv=readFileSync(await download.path(),'utf8');const line=csv.split(/\r?\n/).find(x=>x.includes('Unknown sample'));assert.ok(line.includes('采样时间待核实'));assert.ok(!line.includes(dateLocal()));await page.locator('#modal [data-action=close-modal]').first().click();mark('CSV preserves the unknown-time status instead of exporting the entry date');
 await page.locator('[data-action=tab][data-tab=results]').first().click();await page.locator('[data-action=edit-lab][data-id="'+legacy.id+'"]').click();await page.locator('#m-value').fill('5.2');await page.locator('#modal button[type=submit]').click();await page.locator('#modal').waitFor({state:'hidden'});assert.equal((await localRecord(page,legacy.id)).data.sampledAt,'2026-10-03T09:25:00+08:00');mark('Editing a result preserves an untouched original timestamp including seconds and timezone');
 for(const [sampledAt,value] of [['2026-10-03T02:00Z','LATER'],['2026-10-03 09:35','LOCAL'],['2026-10-03','DATE'],['2026-10-03','SAME-DAY']]){
  await seed(page,'lab',e.id,{...legacy.data,sampledAt,value});
 }
 await reloadAndUnlock(page,password);await page.locator('[data-patient-entry][data-id="'+e.id+'"]').click();
 const trendRows=page.locator('.trends-table tbody tr').filter({hasText:'Legacy timestamp'});
 assert.equal(await trendRows.count(),3);
 const day=trendRows.filter({hasText:'SAME-DAY'});
 assert.equal(await day.locator('td strong').count(),2);
 assert.equal(await day.locator('td:has(strong)').count(),1);
 mark('Samples with the same date and no time are shown together without a false order');
 assert.deepEqual(await trendRows.filter({hasText:'LATER'}).locator('td strong').allTextContents(),['5.2','LATER']);
 mark('Mixed sample precision stays separate and offset timestamps are compared by instant');
 await page.locator('[data-action=tab][data-tab=results]').first().click();
 for(const code of languageCodes){
  await page.locator('[data-ui-language]').selectOption(code);await page.waitForFunction(()=>!document.querySelector('[data-ui-language]')?.disabled);await page.setViewportSize({width:390,height:900});
  const pendingLabel=translate('采样时间待核实',code),unknownLabel=translate('采样 / 检查时间不详，稍后核实',code),notice=translate('请按原报告填写；不自动推定日期或时间。',code);if(code!=='zh')for(const text of [pendingLabel,unknownLabel,notice])assert.doesNotMatch(text,/[\u3400-\u9fff\ufffd]/);
  assert.ok((await page.locator('tr').filter({hasText:'Unknown sample'}).textContent()).includes(pendingLabel));assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);
  assert.equal(await page.locator('html').getAttribute('dir'),['ar','ur'].includes(code)?'rtl':'ltr');await page.locator('[data-action=edit-lab][data-id="'+unknown.id+'"]').click();assert.equal(await page.locator('#m-sampledAt').inputValue(),'');assert.equal(await page.locator('[name=sampleTimeUnknown]').isChecked(),true);assert.equal(await page.locator('[name=verified]').isDisabled(),true);assert.ok((await page.locator('#modal').innerText()).includes(unknownLabel));assert.ok((await page.locator('#modal').innerText()).includes(notice));assert.equal(await page.locator('#modal').evaluate(e=>e.scrollWidth<=e.clientWidth+1),true);if(['zh','en','ur'].includes(code))await page.locator('#modal').screenshot({path:join(qa,'time-unknown-form-'+code+'.png')});await page.locator('#modal [data-action=close-modal]').first().click();
  await page.locator('[data-action=tab][data-tab=daily]').first().click();for(const key of ['仅有日期','未注明时区','已注明时区']){
   const label=translate(key,code);if(code!=='zh')assert.doesNotMatch(label,/[\u3400-\u9fff]/);
   assert.ok((await page.locator('.trends-table').innerText()).includes(label));
  }
  await page.locator('.undated-results>summary').click();assert.ok((await page.locator('.undated-results>summary').textContent()).includes(pendingLabel));assert.ok((await page.locator('.undated-results').innerText()).includes(translate('时间不详的结果不参与日期趋势，核实后再补入。',code)));assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),true);if(['zh','en','ur'].includes(code))await page.locator('.undated-results').screenshot({path:join(qa,'time-unknown-'+code+'.png')});
  const saved=await localRecord(page,unknown.id);assert.equal(saved.data.sampledAt,'');assert.equal(saved.data.date,'');assert.equal(saved.data.sampleTimeUnknown,true);assert.equal(saved.data.verified,false);await page.setViewportSize({width:1366,height:1000});await page.locator('[data-action=tab][data-tab=results]').first().click();
 }
 await page.locator('[data-ui-language]').selectOption('zh');await page.waitForFunction(()=>!document.querySelector('[data-ui-language]')?.disabled);mark('Eight-language unknown-time labels, 390px layout and RTL remain consistent without creating a sample time');
 await page.locator('[data-action=edit-lab][data-id="'+unknown.id+'"]').click();assert.equal(await page.locator('#m-sampledAt').inputValue(),'');await page.locator('[name=sampleTimeUnknown]').uncheck();await page.locator('#m-sampledAt').fill('2026-10-03T09:30');await page.locator('[name=verified]').check();await page.locator('#modal button[type=submit]').click();await page.locator('#modal').waitFor({state:'hidden'});
 const corrected=await localRecord(page,unknown.id);assert.equal(corrected.data.sampleTimeUnknown,false);assert.equal(corrected.data.sampledAt,'2026-10-03T09:30');assert.equal(corrected.data.verified,true);const history=(await localJson(page,'/records/'+unknown.id+'/history')).revisions;assert.equal(history[0].data.sampledAt,'');assert.equal(history[0].data.sampleTimeUnknown,true);
 await page.locator('[data-action=tab][data-tab=daily]').first().click();assert.equal(await page.locator('.undated-results').count(),0);assert.match(await page.locator('.trends-table').textContent(),/Unknown sample/);mark('Adding the verified sample time moves a result into the dated trend and retains the undated revision');
 assert.deepEqual(errors,[]);assert.deepEqual(external,[]);
}catch(e){errors.push(e.stack||e.message);console.error(e);process.exitCode=1;await page?.screenshot({path:join(qa,'time-authenticity-failure.png'),fullPage:true}).catch(()=>{});}
finally{writeFileSync(join(qa,'time-authenticity-results.json'),JSON.stringify({checks,errors,externalRequests:external.length,scope:'Synthetic browser checks; no real device or clinical validation'},null,2));await browser?.close();await app.close();const rel=relative(qa,temp);if(!rel||rel==='..'||rel.startsWith('..'+sep))throw Error('Unsafe cleanup');rmSync(temp,{recursive:true,force:true,maxRetries:5,retryDelay:300});}
