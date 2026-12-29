import {listenForBrowser} from './browser-test-server.mjs';
import {createRequire} from 'node:module';import {mkdirSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';import {resolve,join,relative,sep} from 'node:path';import assert from 'node:assert/strict';
import {createApp} from '../server.mjs';import {localJson,seed,reloadAndUnlock,failDeviceWrites} from './browser-support.mjs';import {languageCodes} from '../public/languages.js';import {translate} from '../public/locale-core.js';
const require=createRequire(import.meta.url),{chromium}=require(process.env.NOTE_PLAYWRIGHT_MODULE||'playwright'),qa=resolve(import.meta.dirname,'../../work/qa');mkdirSync(qa,{recursive:true});const temp=mkdtempSync(join(qa,'routing-'));process.env.TEMP=temp;process.env.TMP=temp;
const app=createApp({dataDir:join(temp,'server')});await listenForBrowser(app.server);const base='http://127.0.0.1:'+app.server.address().port;
let browser,page;const checks=[],errors=[],requests=[],mark=s=>{checks.push(s);console.log('PASS '+s);};
const all=async()=> (await localJson(page,'/records')).records,submit=()=>page.locator('#modal button[type=submit]').click(),cancel=()=>page.locator('#modal [data-action=close-modal]').first().click();
const openVoice=async()=>{if(!await page.locator('#float-voice').count())await page.locator('.tool-rail [data-panel=voice]').click();};
const text=async s=>{await openVoice();await page.locator('#voice-source').fill(s);await page.locator('[data-action=voice-candidates]').click();await page.waitForFunction(async text=>{const records=(await(await(await import('/offline-api.js')).localApi('/records')).json()).records;const d=records.find(r=>r.type==='voiceDraft'&&r.data.text===text);return d?.data.candidateSource?.text===text&&document.querySelectorAll('.voice-candidate').length===d.data.proposals.length;},s);await page.locator('.voice-candidate').first().waitFor();};
const checkAll=async()=>{const inputs=page.locator('.voice-candidate input[type=checkbox]'),count=await inputs.count();for(let i=0;i<count;i++)await inputs.nth(i).check();await page.waitForFunction(n=>document.querySelectorAll('.voice-candidate input:checked').length===n,count);};
try{
 browser=await chromium.launch({headless:true,executablePath:process.env.NOTE_BROWSER||undefined,args:['--use-fake-device-for-media-stream','--use-fake-ui-for-media-stream','--disable-background-networking','--no-first-run']});const context=await browser.newContext({permissions:['microphone'],viewport:{width:1366,height:1000}});page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.url().includes('/api/'))requests.push(r.url());});
 await page.goto(base);await page.locator('#username').fill('test-user');await page.locator('#password').fill('routing-test-password');await page.locator('#repeat').fill('routing-test-password');await page.locator('#auth-form button[type=submit]').click();await page.locator('.shell').waitFor();await page.locator('[data-action=new-patient]').first().click();await page.locator('#m-displayName').fill('Synthetic routing patient');await submit();await page.locator('#patient-memos').waitFor();await page.locator('#patient-memos>summary').click();
 // The exact reported failure: checked checkbox, blank optional details, real UI path.
 await page.locator('[data-action=memo-voice]').click();await submit();await page.locator('#modal .form-error').getByText('请勾选确认当前患者和录音安排',{exact:true}).waitFor();assert.equal((await all()).filter(r=>r.type==='recording').length,0);await page.locator('input[name=confirmed]').check();await submit();await page.locator('#capture-bar:not([hidden])').waitFor();await page.waitForTimeout(2200);await page.locator('[data-action=stop-record]').click();await page.locator('#capture-bar').waitFor({state:'hidden'});const audio=(await all()).find(r=>r.type==='recording');assert.ok(audio.data.finalized&&audio.data.bytes>0);assert.equal(audio.data.consent,'已确认当前患者和本次录音安排');mark('勾选即可开始录音，说明选填；未确认不采集，原声正常保存');
 await page.evaluate(()=>{window.originalGetUserMedia=navigator.mediaDevices.getUserMedia.bind(navigator.mediaDevices);navigator.mediaDevices.getUserMedia=async()=>{throw new DOMException('Synthetic denial','NotAllowedError');};});await page.locator('[data-action=memo-voice]').click();await page.locator('input[name=confirmed]').check();await submit();await page.locator('#modal .form-error').getByText('麦克风未获授权，请在浏览器站点设置中允许后重试。',{exact:true}).waitFor();assert.equal((await all()).filter(r=>r.type==='recording').length,1);await cancel();await page.evaluate(()=>navigator.mediaDevices.getUserMedia=window.originalGetUserMedia);mark('麦克风拒绝有明确提示，不建立空录音');
 await openVoice();await page.locator('[data-action=record]').click();assert.equal(await page.locator('#m-consent').getAttribute('required'),null);await cancel();assert.equal(await page.locator('#voice-target').inputValue(),'');assert.equal(await page.locator('[data-action=voice-candidates]').isEnabled(),true);mark('浮窗与备忘录音使用同一确认流程，无病历也可归类');
 const mixed='备忘：明天核对。现病史：咳嗽两天，无胸痛。病程：仍需观察。住院背景/相关既往病史：糖尿病。计划：暂缓用药，剂量待核实。待办：联系主管。待回报：培养结果。交接：如发热则复核。决策复盘：需验证判断';await text(mixed);assert.equal(await page.locator('.voice-candidate').count(),9);assert.equal(await page.locator('.voice-candidate input:checked').count(),0);await page.locator('[data-action=voice-apply]').click();assert.equal((await all()).filter(r=>['note','memo','task','reflection','background'].includes(r.type)).length,0);mark('单段口述跨分区生成候选，不默认勾选或写入');
 await checkAll();await page.locator('.voice-candidate textarea').first().fill('明天再次核对');assert.equal(await page.locator('.voice-candidate input').first().isChecked(),false);await page.locator('.voice-candidate input').first().check();await page.waitForTimeout(1100);await failDeviceWrites(page,true);await page.locator('[data-action=voice-apply]').click();await page.waitForFunction(()=>document.querySelector('#toast')?.textContent.includes('本机保存未完成'));assert.equal((await all()).filter(r=>r.type==='memo').length,0);await failDeviceWrites(page,false);await page.locator('[data-action=voice-apply]').click();await page.locator('.voice-candidate').first().waitFor({state:'hidden'});let records=await all();assert.equal(records.filter(r=>r.type==='note').length,2);assert.equal(records.filter(r=>r.type==='memo').length,1);assert.equal(records.filter(r=>r.type==='task').length,2);assert.equal(records.filter(r=>r.type==='reflection').length,1);assert.ok(records.find(r=>r.type==='background').data.fields.pmh.includes('糖尿病'));assert.equal(records.find(r=>r.type==='memo').data.text,'明天再次核对');assert.ok(records.find(r=>r.data.kind==='daily').data.problems[0].plan.includes('暂缓'));assert.ok(records.filter(r=>r.type==='task').every(r=>!r.data.done));mark('修改后重核对，失败可重试；初诊/背景/查房/备忘/待办/复盘一次性保存');
 await text('不明确的口述');assert.equal(await page.locator('.voice-candidate select').inputValue(),'');await page.locator('.voice-candidate input').check();await page.locator('[data-action=voice-apply]').click();assert.equal((await all()).filter(r=>r.type==='memo').length,1);await page.locator('.voice-candidate select').selectOption('memo.text');assert.equal(await page.locator('.voice-candidate input').isChecked(),false);await page.locator('.voice-candidate input').check();await page.locator('[data-action=voice-apply]').click();await page.locator('.voice-candidate').first().waitFor({state:'hidden'});assert.equal((await all()).filter(r=>r.type==='memo').length,2);mark('未知内容须选择分区，变更分区后必须重新核对');
 await text('备忘：不得部分写入。检验项目：肌酐。检验结果：1.2');await checkAll();await page.locator('[data-action=voice-apply]').click();await page.waitForFunction(()=>document.querySelector('#toast')?.textContent.includes('检验需要'));assert.equal((await all()).filter(r=>r.type==='memo').length,2);assert.equal((await all()).filter(r=>r.type==='lab').length,0);mark('检验缺少单位时间来源时整批不写入，其他候选也不被部分提交');
 await text('检验项目：肌酐\n检验结果：1.2\n单位：mg/dL\n采样时间：2026-10-18T08:30\n报告来源：DEMO_REPORT');await checkAll();await page.locator('[data-action=voice-apply]').click();await page.locator('.voice-candidate').first().waitFor({state:'hidden'});const lab=(await all()).find(r=>r.type==='lab');assert.equal(lab.data.value,'1.2');assert.equal(lab.data.verified,false);mark('完整检查字段填入检查与化验，原报告核对状态保持待核对');
 await text('病程：后续变化。备忘：待核对');const patient=audio.encounterId,daily=(await all()).find(r=>r.type==='note'&&r.data.kind==='daily');await localJson(page,'/records/'+daily.id,'PUT',{version:daily.version,data:{...daily.data,fields:{...daily.data.fields,course:'UPDATED_ELSEWHERE'}}});await checkAll();await page.locator('[data-action=voice-apply]').click();await page.waitForFunction(()=>document.querySelector('#toast')?.textContent.includes('记录已变化'));assert.equal((await all()).filter(r=>r.type==='memo').length,2);mark('候选生成后目标变化会拒绝提交，避免覆盖其他编辑');
 await reloadAndUnlock(page,'routing-test-password');await page.locator('[data-patient-entry]').click();await text('备忘：保留原文。病程：后续信息');
 for(const code of languageCodes){await page.locator('[data-ui-language]').selectOption(code);await page.waitForFunction(()=>!document.querySelector('[data-ui-language]')?.disabled);assert.equal(await page.locator('#voice-target option[value=""]').textContent(),translate('自动分区',code));assert.equal(await page.locator('#voice-source').inputValue(),'备忘：保留原文。病程：后续信息');assert.equal(await page.locator('.voice-candidate input:checked').count(),0);await page.setViewportSize({width:390,height:844});assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);await page.setViewportSize({width:1366,height:1000});}
 mark('八语言分区入口及手机宽度一致，原文和未核对状态不变');
 await page.locator('[data-ui-language]').selectOption('zh');await page.waitForFunction(()=>!document.querySelector('[data-ui-language]')?.disabled);await page.waitForFunction(()=>!document.querySelector('#toast')?.classList.contains('visible'));await page.locator('#float-voice .float-body').evaluate(el=>el.scrollTop=250);await page.screenshot({path:join(qa,'voice-routing-desktop-zh.png')});await page.setViewportSize({width:390,height:844});await page.locator('[data-ui-language]').selectOption('ur');await page.waitForFunction(()=>!document.querySelector('[data-ui-language]')?.disabled);await page.screenshot({path:join(qa,'voice-routing-mobile-ur.png')});await page.setViewportSize({width:1366,height:1000});
 await context.setOffline(true);await reloadAndUnlock(page,'routing-test-password');await page.locator('[data-patient-entry]').click();assert.equal((await all()).filter(r=>r.type==='memo').length,2);assert.equal((await all()).find(r=>r.id===audio.id).data.bytes,audio.data.bytes);await openVoice();assert.equal(await page.locator('#voice-source').inputValue(),'备忘：保留原文。病程：后续信息');mark('脱机重新登录保留候选、各区记录和原声');
 await context.setOffline(false);await seed(page,'encounter','',{displayName:'Synthetic other',admitted:'2026-10-18'});await page.locator('[data-action=back]').click();await reloadAndUnlock(page,'routing-test-password');await page.locator('[data-patient-entry]').filter({hasText:'Synthetic other'}).click();await openVoice();assert.equal(await page.locator('#voice-source').inputValue(),'');assert.equal(await page.locator('.voice-candidate').count(),0);assert.equal(requests.length,0);assert.deepEqual(errors,[]);mark('患者候选隔离，无联网接口请求及页面异常');
 // Advance the local calendar while an edited candidate is checked. Do not
 // change timers or the system clock, or apply anything until reviewed again.
 await page.locator('[data-ui-language]').selectOption('zh');await page.waitForFunction(()=>!document.querySelector('[data-ui-language]')?.disabled);
 await text('病程：跨日草稿');
 await page.locator('.voice-candidate textarea').fill('校订后原文');await checkAll();
 const here=(await all()).find(r=>r.type==='encounter'&&r.data.displayName==='Synthetic other').id;
 await page.evaluate(()=>{
  const Real=Date;
  window.Date=class extends Real{constructor(...args){super(...args);if(!args.length)this.setDate(this.getDate()+1);}};
  window.dispatchEvent(new Event('focus'));
 });
 await page.locator('#voice-day [data-action=voice-day-keep]').waitFor();
 await page.setViewportSize({width:390,height:844});
 for(const code of [...languageCodes,'zh']){
  await page.locator('[data-ui-language]').selectOption(code);
  await page.waitForFunction(()=>!document.querySelector('[data-ui-language]')?.disabled);
  const prompt=page.locator('#voice-day');
  assert.equal(await prompt.locator('strong').innerText(),translate('请先确认跨日草稿的目标日期',code));
  assert.equal(await prompt.locator('[data-action=voice-day-today]').innerText(),translate('改选今天',code));
  assert.equal(await page.locator('.voice-candidate textarea').inputValue(),'校订后原文');
  assert.ok(await prompt.evaluate(el=>el.scrollWidth<=el.clientWidth+1&&document.documentElement.scrollWidth<=innerWidth));
 }
 await page.setViewportSize({width:1366,height:1000});
 mark('Cross-day prompt fits all eight languages on mobile and retains the edited clinical text');
 await page.locator('[data-action=voice-apply]').click();
 assert.equal((await all()).filter(r=>r.type==='note'&&r.encounterId===here).length,0);
 await page.locator('[data-action=voice-day-keep]').click();
 await page.locator('#voice-day [data-action=voice-day-keep]').waitFor({state:'hidden'});
 assert.equal(await page.locator('.voice-candidate input').isChecked(),false);
 assert.equal(await page.locator('.voice-candidate textarea').inputValue(),'校订后原文');
 await checkAll();await page.locator('[data-action=voice-apply]').click();await page.locator('.voice-candidate').first().waitFor({state:'hidden'});
 const previous=(await all()).find(r=>r.type==='note'&&r.encounterId===here);
 assert.ok(previous.data.fields.course.includes('校订后原文'));
 assert.notEqual(previous.data.date,await page.evaluate(async()=>(await import('/domain.js')).dateLocal()));
 mark('Cross-day apply is blocked, keeping the original date clears approval and preserves edited text');
 await reloadAndUnlock(page,'routing-test-password');
 await page.locator('[data-patient-entry]').filter({hasText:'Synthetic other'}).click();await openVoice();
 await page.locator('#voice-target').selectOption(previous.id);
 await text('病程：明日复核');await checkAll();
 await page.evaluate(()=>{
  const Real=Date;
  window.Date=class extends Real{constructor(...args){super(...args);if(!args.length)this.setDate(this.getDate()+1);}};
  window.dispatchEvent(new Event('focus'));
 });
 await page.locator('[data-action=voice-day-today]').click();
 await page.locator('[data-action=voice-day-today]').waitFor({state:'hidden'});
 assert.equal(await page.locator('.voice-candidate input').isChecked(),false);
 assert.equal((await all()).filter(r=>r.type==='note'&&r.encounterId===here).length,1);
 await checkAll();await page.locator('[data-action=voice-apply]').click();await page.locator('.voice-candidate').first().waitFor({state:'hidden'});
 const savedNotes=(await all()).filter(r=>r.type==='note'&&r.encounterId===here);
 assert.equal(savedNotes.length,2);
 assert.equal(savedNotes.find(r=>r.id===previous.id).version,previous.version);
 assert.equal(savedNotes.find(r=>r.id!==previous.id).data.date,await page.evaluate(async()=>(await import('/domain.js')).dateLocal()));
 assert.deepEqual(errors,[]);assert.equal(requests.length,0);
 mark('Choosing today waits for recheck before creating a new daily note and leaves the old round intact');
}catch(error){errors.push(error.message);console.error(error);await page?.screenshot({path:join(qa,'voice-routing-failure.png'),fullPage:true}).catch(()=>{});process.exitCode=1;}
finally{writeFileSync(join(qa,'voice-routing-results.json'),JSON.stringify({time:new Date().toISOString(),checks,errors,externalVendorCalls:0},null,2));await browser?.close();await app.close();const rel=relative(qa,temp);if(!rel||rel==='..'||rel.startsWith('..'+sep))throw Error('Unsafe cleanup');rmSync(temp,{recursive:true,force:true,maxRetries:5,retryDelay:300});}
