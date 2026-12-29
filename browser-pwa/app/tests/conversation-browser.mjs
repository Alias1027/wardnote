import {listenForBrowser} from './browser-test-server.mjs';
import {createRequire} from 'node:module';
import {mkdirSync,mkdtempSync,writeFileSync,rmSync} from 'node:fs';
import {resolve,join,relative,sep} from 'node:path';
import assert from 'node:assert/strict';
import {createApp} from '../server.mjs';
import {localJson,reloadAndUnlock,failDeviceWrites} from './browser-support.mjs';
import {languageCodes} from '../public/languages.js';
import {translate} from '../public/locale-core.js';
const require=createRequire(import.meta.url),{chromium}=require(process.env.NOTE_PLAYWRIGHT_MODULE||'playwright');
const qa=resolve(import.meta.dirname,'../../work/qa');mkdirSync(qa,{recursive:true});
const temp=mkdtempSync(join(qa,'conversation-'));process.env.TEMP=temp;process.env.TMP=temp;
const app=createApp({dataDir:join(temp,'server')});await listenForBrowser(app.server);const base='http://127.0.0.1:'+app.server.address().port;
let browser,page;const checks=[],errors=[],remote=[];const mark=s=>{checks.push(s);console.log('PASS '+s);};
const source='Doctor: Good morning.\nPatient: My daughter moved out. I live alone.\nPatient: My brother had a heart attack last year.\nDoctor: If fever persists, we may consider further tests.\nSpeaker A: [inaudible] 15 or 50 mg?';
const all=async()=>(await localJson(page,'/records')).records;
const open=async()=>{if(!await page.locator('#float-voice').count())await page.locator('.tool-rail [data-panel=voice]').click();};
const generate=async()=>{await page.locator('[data-action=voice-candidates]').click();await page.locator('.voice-review-item').first().waitFor();};
const audioSnapshot=async(p,id)=>p.evaluate(async id=>{
 const {device}=await import('/offline-api.js'),blob=await device.audio(id);
 const digest=await crypto.subtle.digest('SHA-256',await blob.arrayBuffer());
 return {bytes:blob.size,sha256:Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join(''),record:(await device.state()).records.find(r=>r.id===id)};
},id);
try{
 browser=await chromium.launch({headless:true,executablePath:process.env.NOTE_BROWSER||undefined,args:['--disable-background-networking','--no-first-run']});
 const context=await browser.newContext({viewport:{width:1366,height:1000}});
 await context.route('**/*',route=>{const url=route.request().url();if(url.startsWith(base+'/')||url.startsWith('data:')||url.startsWith('blob:'))return route.continue();remote.push(url);return route.abort();});
 page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));await page.goto(base);
 await page.locator('#username').fill('test-user');await page.locator('#password').fill('synthetic-conversation-password');await page.locator('#repeat').fill('synthetic-conversation-password');await page.locator('#auth-form button[type=submit]').click();await page.locator('.shell').waitFor();
 await page.locator('[data-action=new-patient]').first().click();await page.locator('#m-displayName').fill('Synthetic conversation');await page.locator('#modal button[type=submit]').click();await open();
 const encounterId=(await all()).find(r=>r.type==='encounter').id;
 const audioId=await page.evaluate(async({encounterId,source})=>{
  const {localApi,device}=await import('/offline-api.js');
  const r=await(await localApi('/recordings','POST',{encounterId,consent:'Synthetic fixture only; generated silence, not patient speech',title:'Synthetic complete conversation',mime:'audio/wav'})).json();
  const bytes=new Uint8Array(44+8000*12*2),v=new DataView(bytes.buffer),str=(offset,s)=>[...s].forEach((c,i)=>bytes[offset+i]=c.charCodeAt(0));
  str(0,'RIFF');v.setUint32(4,bytes.length-8,true);str(8,'WAVE');str(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,8000,true);v.setUint32(28,16000,true);v.setUint16(32,2,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,bytes.length-44,true);
  await device.chunk(r.id,0,bytes);await localApi('/recordings/'+r.id+'/finalize','POST',{chunks:1,duration:12});
  await device.mutate(s=>{const a=s.records.find(x=>x.id===r.id);a.data.transcript=source;a.data.transcriptSegments=source.split('\n').map((text,i)=>({text,start:i*2,end:i*2+1,speaker:i===0||i===3?'A':'B'}));});return r.id;
 },{encounterId,source});
 const originalAudio=await audioSnapshot(page,audioId);
 await reloadAndUnlock(page,'synthetic-conversation-password');await page.locator('[data-patient-entry]').click();await open();
 assert.equal(await page.locator('#voice-input-mode').inputValue(),'dictation');await page.locator('#voice-input-mode').selectOption('conversation');
 await page.locator('#float-voice details').filter({has:page.locator('[data-action=voice-use-audio]')}).locator('summary').first().click();
 await page.locator('[data-action=voice-use-audio]').click();await page.waitForFunction(source=>document.querySelector('#voice-source')?.value===source,source);await generate();
 assert.equal(await page.locator('.voice-review-item').count(),5);assert.equal(await page.locator('.voice-candidate').count(),0);assert.equal((await all()).filter(r=>['note','memo','background'].includes(r.type)).length,0);mark('Conversation separates source turns for review without creating clinical records');
 await page.locator('.voice-review-item').first().locator('[data-action=voice-listen]').click();
 await page.waitForFunction(()=>document.querySelector('#evidence-audio')?.readyState>=1);
 assert.ok(await page.locator('#evidence-audio').evaluate(a=>Math.abs(a.duration-12)<.1));
 await page.locator('#modal [data-action=close-modal]').first().click();
 assert.deepEqual(await audioSnapshot(page,audioId),originalAudio);mark('Held greeting can replay the complete original recording; generated audio bytes and transcript are unchanged');
 for(const lang of languageCodes){
  await page.locator('[data-ui-language]').selectOption(lang);await page.waitForFunction(()=>!document.querySelector('[data-ui-language]')?.disabled);
  assert.equal(await page.locator('#voice-input-mode option:checked').textContent(),translate('医患对话',lang));assert.equal(await page.locator('.voice-held > summary').textContent(),translate('暂不纳入记录',lang)+' · 5');assert.equal(await page.locator('#voice-source').inputValue(),source);
  await page.setViewportSize({width:390,height:844});assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  assert.equal(await page.locator('html').getAttribute('dir'),['ar','ur'].includes(lang)?'rtl':'ltr');
  await page.screenshot({path:join(qa,'conversation-'+lang+'.png')});
  const held=page.locator('.voice-review-item').first();await held.locator('[data-action=voice-promote]').scrollIntoViewIfNeeded();
  assert.equal(await held.locator('strong').first().textContent(),translate('疑似寒暄 · 请回看',lang));
  assert.equal(await held.locator('[data-action=voice-promote]').textContent(),translate('移至待核对候选',lang));
  assert.equal(await held.locator('blockquote').textContent(),source.split('\n')[0]);
  assert.ok(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth));
  await page.screenshot({path:join(qa,'conversation-held-'+lang+'.png')});
  await page.locator('#float-voice .float-body').evaluate(el=>el.scrollTop=0);await page.setViewportSize({width:1366,height:1000});
 }
 mark('Eight localized modes and review controls preserve original text and fit mobile widths, including RTL');
 await page.locator('[data-ui-language]').selectOption('en');await page.waitForFunction(()=>!document.querySelector('[data-ui-language]')?.disabled);
 await page.locator('.voice-review-item').nth(1).locator('[data-action=voice-promote]').click();await page.locator('.voice-candidate').waitFor();
 assert.equal(await page.locator('.voice-candidate input').isChecked(),false);assert.equal(await page.locator('.voice-candidate select').inputValue(),'');
 await page.locator('.voice-candidate select').selectOption('initial.social');await page.locator('.voice-candidate input').check();
 await page.locator('.voice-candidate textarea').fill('Patient: My daughter moved out. I live alone. [reviewed]');assert.equal(await page.locator('.voice-candidate input').isChecked(),false);await page.locator('.voice-candidate input').check();
 await failDeviceWrites(page,true);await page.locator('[data-action=voice-apply]').click();assert.equal((await all()).filter(r=>r.type==='note').length,0);await failDeviceWrites(page,false);
 await page.locator('[data-action=voice-apply]').click();await page.locator('.voice-candidate').waitFor({state:'hidden'});
 let records=await all();assert.equal(records.find(r=>r.type==='note').data.fields.social,'Patient: My daughter moved out. I live alone. [reviewed]');assert.equal(records.find(r=>r.type==='voiceDraft').data.proposals.length,4);await open();assert.equal(await page.locator('.voice-review-item').count(),4);assert.equal(await page.locator('[data-action=voice-promote]').first().isEnabled(),false);mark('Promote, choose destination and check before apply; failed saves are retryable, held original remains afterward');
 await context.setOffline(true);await reloadAndUnlock(page,'synthetic-conversation-password');await page.locator('[data-patient-entry]').click();await open();assert.equal(await page.locator('#voice-source').inputValue(),source);assert.equal(await page.locator('#voice-input-mode').inputValue(),'conversation');assert.equal(await page.locator('.voice-review-item').count(),4);mark('Offline reload retains mode, full transcript, held excerpts and reviewed clinical text');
 assert.deepEqual(await audioSnapshot(page,audioId),originalAudio);
 const beforeBackup=await all();
 const parts=await page.evaluate(async()=>{
  const {device}=await import('/offline-api.js'),{b64}=await import('/offline-store.js'),parts=[];
  await device.backupSegmented(async(blob,name)=>parts.push({name,base64:b64(new Uint8Array(await blob.arrayBuffer()))}));return parts;
 });
 const restoredContext=await browser.newContext();
 try{
  await restoredContext.route('**/*',route=>{const url=route.request().url();if(url.startsWith(base+'/')||url.startsWith('data:')||url.startsWith('blob:'))return route.continue();remote.push(url);return route.abort();});
  const restored=await restoredContext.newPage();restored.on('pageerror',e=>errors.push(e.message));await restored.goto(base);
  await restored.locator('[data-action=offline-restore]').click();await restored.locator('#offline-username').fill('restored.conversation');
  await restored.locator('#offline-file').setInputFiles(parts.map(p=>({name:p.name,mimeType:'application/octet-stream',buffer:Buffer.from(p.base64,'base64')})));
  await restored.locator('#offline-password').fill('synthetic-conversation-password');await restored.locator('#offline-form button[type=submit]').click();await restored.locator('#restore-preview').waitFor();await restored.locator('#offline-form button[type=submit]').click();await restored.locator('.shell').waitFor();
  assert.deepEqual((await localJson(restored,'/records')).records,beforeBackup);
  assert.deepEqual(await audioSnapshot(restored,audioId),originalAudio);
  assert.equal(await restored.evaluate(async()=>(await import('/offline-api.js')).device.allowed()),false);
  mark('Encrypted backup restores full audio byte-for-byte, mode, held excerpts, source evidence and reviewed records into an isolated offline account');
 }finally{await restoredContext.close();}
 await page.locator('#voice-input-mode').selectOption('dictation');assert.equal(await page.locator('.candidate-list').count(),0);await page.locator('#voice-source').fill('Memo: Retain original');await page.locator('[data-action=voice-candidates]').click();await page.locator('.voice-candidate').waitFor();assert.equal(await page.locator('.voice-candidate select').inputValue(),'memo.text');
 await page.locator('#voice-input-mode').selectOption('conversation');assert.equal(await page.locator('.candidate-list').count(),0);assert.equal(await page.locator('#voice-source').inputValue(),'Memo: Retain original');mark('Changing mode invalidates old candidates; explicit dictation routing remains available offline');
 assert.deepEqual(await audioSnapshot(page,audioId),originalAudio);mark('Editing the working transcript and changing modes never overwrites or trims the original recording or its saved transcript');
 assert.deepEqual(remote,[]);assert.deepEqual(errors,[]);
}catch(error){errors.push(error.stack||error.message);console.error(error);process.exitCode=1;await page?.screenshot({path:join(qa,'conversation-failure.png'),fullPage:true}).catch(()=>{});}
finally{writeFileSync(join(qa,'conversation-results.json'),JSON.stringify({checks,errors,externalRequests:remote.length,scope:'Synthetic desktop Chromium and simulated mobile viewport; no real ASR, physical device or clinical validation'},null,2));await browser?.close();await app.close();const rel=relative(qa,temp);if(!rel||rel.startsWith('..'+sep)||rel==='..')throw Error('Unsafe cleanup');rmSync(temp,{recursive:true,force:true,maxRetries:5,retryDelay:300});}
