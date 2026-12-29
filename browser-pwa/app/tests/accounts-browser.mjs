import {listenForBrowser} from './browser-test-server.mjs';
// SPDX-License-Identifier: LicenseRef-WardNote-Personal-Noncommercial-1.0
import {createRequire} from 'node:module';
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {resolve,join,relative,sep} from 'node:path';
import assert from 'node:assert/strict';
import {createApp} from '../server.mjs';
import {localJson,seed} from './browser-support.mjs';
const require=createRequire(import.meta.url),{chromium}=require(process.env.NOTE_PLAYWRIGHT_MODULE||'playwright');
const qa=resolve(import.meta.dirname,'../../work/qa');mkdirSync(qa,{recursive:true});const temp=mkdtempSync(join(qa,'accounts-'));process.env.TEMP=temp;process.env.TMP=temp;
const app=createApp({dataDir:join(temp,'server')});await listenForBrowser(app.server);const base='http://127.0.0.1:'+app.server.address().port;
const checks=[],errors=[],requests=[],passA='synthetic-account-a',passB='synthetic-account-b';let browser,page;
const mark=s=>{checks.push(s);console.log('PASS '+s);};
const submit=p=>p.locator('#auth-form button[type=submit]').click();
async function login(p,name,password){await p.waitForFunction(()=>document.querySelector('#auth-form')?.dataset.initialized==='true');await p.locator('#username').fill(name);await p.locator('#password').fill(password);await submit(p);await p.locator('.shell').waitFor();}
async function switchMode(p,mode){const previous=await p.locator("#auth-form").elementHandle();await p.locator(`[data-action=offline-mode][data-id=${mode}]`).click();await p.waitForFunction(form=>!form.isConnected,previous);await p.locator(`[data-action=offline-mode][data-id=${mode}][aria-pressed=true]`).waitFor();}
async function create(p,name,password){await p.waitForFunction(()=>document.querySelector('#auth-form')?.dataset.initialized==='false');await p.locator('#username').fill(name);await p.locator('#password').fill(password);await p.locator('#repeat').fill(password);await submit(p);await p.locator('.shell').waitFor();}
async function logout(p){await p.locator('[data-action=lock]').click();await p.locator('#auth-form').waitFor();}
try{
 browser=await chromium.launch({headless:true,executablePath:process.env.NOTE_BROWSER||undefined,args:['--disable-background-networking','--no-first-run']});const context=await browser.newContext({viewport:{width:1366,height:1000}});page=await context.newPage();page.on('pageerror',e=>errors.push(e.message));page.on('request',r=>{if(r.url().includes('/api/'))requests.push(r.url());});await page.goto(base);
 assert.equal(await page.locator('#clinician').count(),0);assert.equal(await page.locator('input[name=username]').count(),1);await page.screenshot({path:join(qa,'accounts-create-zh.png'),fullPage:false});await create(page,'Doctor.A',passA);assert.equal((await localJson(page,'/session')).workspace.clinician,'doctor.a');assert.equal((await localJson(page,'/session')).workspace.username,'doctor.a');
 const patient=await seed(page,'encounter','',{displayName:'ONLY_ACCOUNT_A',admitted:'2026-10-17'});await seed(page,'memo',patient.id,{title:'A_MEMO',text:'ACCOUNT_A_PRIVATE_TEXT'});
 const backup=await page.evaluate(async()=>await(await(await import('/offline-api.js')).device.backup()).text());assert.ok(!backup.includes('ACCOUNT_A_PRIVATE_TEXT'));assert.ok(!backup.includes(passA));mark('账号注册与大小写规范化，记录和密码不以明文保存');
 const second=await context.newPage();await second.goto(base);await second.locator('#username').fill('doctor.a');await second.locator('#password').fill(passB);await submit(second);await second.getByText('账号或密码不正确。',{exact:true}).waitFor();assert.equal(await page.locator('.shell').count(),1);
 await second.locator('[data-action=account-create]').click();await second.locator('#username').fill('doctor.b');await second.locator('#password').fill(passB);await second.locator('#repeat').fill(passB);await submit(second);await second.getByText('请先注销当前账号后再切换模式。',{exact:true}).waitFor();assert.equal(await second.locator('.shell').count(),0);assert.equal(await page.locator('.shell').count(),1);await second.close();mark('错误密码不注销其他页面；不同用户跨标签页登录须先注销');
 await logout(page);await page.locator('[data-action=account-create]').click();await create(page,'doctor.b',passB);assert.equal((await localJson(page,'/records')).records.length,0);assert.equal(await page.evaluate(async()=>await(await import('/offline-api.js')).device.allowed()),false);await seed(page,'encounter','',{displayName:'ONLY_ACCOUNT_B',admitted:'2026-10-17'});mark('不同账号独立保存患者资料，切换后默认脱机');
 await logout(page);await page.locator('#username').fill('doctor.a');await page.locator('#password').fill(passB);await submit(page);await page.getByText('账号或密码不正确。',{exact:true}).waitFor();await login(page,'doctor.a',passA);const records=(await localJson(page,'/records')).records;assert.ok(records.some(r=>r.data.text==='ACCOUNT_A_PRIVATE_TEXT'));assert.ok(!records.some(r=>r.data.displayName==='ONLY_ACCOUNT_B'));mark('账号与密码必须匹配，重新登录恢复各自记录');
 await logout(page);await page.locator('[data-action=account-create]').click();await page.locator('#username').fill('DOCTOR.A');await page.locator('#password').fill(passB);await page.locator('#repeat').fill(passB);await submit(page);await page.getByText('账号已存在，请登录。',{exact:true}).waitFor();await page.locator('[data-action=account-login]').click();await login(page,'doctor.a',passA);assert.equal((await localJson(page,'/records')).records.length,records.length);mark('重复账号不能覆盖既有加密工作区');
 await logout(page);await switchMode(page,'institution');await create(page,'doctor.a',passB);assert.equal((await localJson(page,'/records')).records.length,0);await logout(page);await switchMode(page,'personal');await login(page,'doctor.a',passA);mark('个人与机构模式下的同名账号仍保持数据隔离');
 await page.evaluate(()=>navigator.serviceWorker.ready);await page.waitForFunction(()=>!!navigator.serviceWorker.controller);await context.setOffline(true);await page.reload();
 // Reopening a bound account should not rewrite any encrypted clinical state.
 await page.evaluate(async()=>{
  const {device}=await import('/offline-api.js');
  const read=device.read,write=device.write;
  const stats=window.reopen={reads:0,writes:0};
  device.read=function(store,...args){if(store==='state')stats.reads++;return read.call(this,store,...args);};
  device.write=function(items,...args){if(items.some(([store])=>store==='state'))stats.writes++;return write.call(this,items,...args);};
  window.endProbe=()=>{device.read=read;device.write=write;return stats;};
 });
 await login(page,'doctor.a',passA);
 const stats=await page.evaluate(()=>window.endProbe());
 assert.deepEqual(stats,{reads:2,writes:0},'one unlock and one fresh dashboard read, no rebinding write');
 mark('Bound account reload reads fresh records without rewriting encrypted state');
 assert.ok((await localJson(page,'/records')).records.some(r=>r.id===patient.id));assert.equal(requests.length,0);await context.setOffline(false);await logout(page);mark('完整断网后可用账号密码重新登录，期间无API流量');
 const conflict=await page.evaluate(async({password,backup})=>{
  const {device}=await import('/offline-api.js'),{preflightRestore}=await import('/offline-ui.js');
  try{await preflightRestore(device,{username:'DOCTOR.A',password,file:[new File([backup],'legacy.json')]});}catch(e){return {error:e.message,key:!!device.key};}
 },{password:passA,backup});
 assert.deepEqual(conflict,{error:'目标账号已存在，请改用新账号。',key:false});mark('Legacy restore preflight rejects a normalized account conflict without unlocking it');
 await page.locator('[data-action=offline-restore]').click();await page.locator('#offline-username').fill('restored.a');await page.locator('#offline-file').setInputFiles({name:'synthetic-backup.json',mimeType:'application/json',buffer:Buffer.from(backup)});await page.locator('#offline-password').fill(passA);await page.locator('#offline-form button[type=submit]').click();await page.locator('#restore-preview').waitFor();await page.locator('#offline-form button[type=submit]').click();await page.locator('.shell').waitFor();assert.equal((await localJson(page,'/session')).workspace.username,'restored.a');assert.ok((await localJson(page,'/records')).records.some(r=>r.id===patient.id));await logout(page);await login(page,'doctor.b',passB);assert.ok((await localJson(page,'/records')).records.some(r=>r.data.displayName==='ONLY_ACCOUNT_B'));await logout(page);mark('备份可恢复到独立新账号，不覆盖其他用户');
 const legacyContext=await browser.newContext(),legacy=await legacyContext.newPage();await legacy.goto(base);const before=await legacy.evaluate(async()=>{const {device,localApi}=await import('/offline-api.js');await device.setup('legacy-original-password','Legacy clinician');await localApi('/records','POST',{type:'encounter',data:{displayName:'LEGACY_PRESERVED',admitted:'2026-10-17'}});const s=await device.state(),meta=await device.read('meta','vault');device.lock();return {records:s.records,id:meta.id,wrapped:meta.wrapped};});await legacy.reload();await login(legacy,'legacy.user','legacy-original-password');const after=await legacy.evaluate(async()=>{const {device}=await import('/offline-api.js');return {state:await device.state(),meta:await device.read('meta','vault')};});assert.deepEqual(after.state.records,before.records);assert.equal(after.meta.id,before.id);assert.deepEqual(after.meta.wrapped,before.wrapped);assert.equal(after.state.workspace.username,'legacy.user');assert.equal(after.state.workspace.clinician,'Legacy clinician');await logout(legacy);await legacy.locator('#username').fill('wrong.alias');await legacy.locator('#password').fill('legacy-original-password');await submit(legacy);await legacy.getByText('账号或密码不正确。',{exact:true}).waitFor();await login(legacy,'legacy.user','legacy-original-password');await legacyContext.close();mark('旧工作区原密码绑定账号，原记录与密钥封装不变，绑定后拒绝其他账号名');
 await page.screenshot({path:join(qa,'accounts-login-zh.png'),fullPage:false});assert.deepEqual(errors,[]);mark('账号新增流程无页面异常，现有服务端资料未受影响');
}catch(error){console.error(error);errors.push(error.message);await page?.screenshot({path:join(qa,'accounts-failure.png'),fullPage:true}).catch(()=>{});process.exitCode=1;}
finally{writeFileSync(join(qa,'accounts-results.json'),JSON.stringify({time:new Date().toISOString(),checks,errors,externalVendorCalls:0},null,2));await browser?.close();await app.close();const rel=relative(qa,temp);if(!rel||rel==='..'||rel.startsWith('..'+sep))throw Error('Unsafe cleanup');rmSync(temp,{recursive:true,force:true,maxRetries:5,retryDelay:300});}

