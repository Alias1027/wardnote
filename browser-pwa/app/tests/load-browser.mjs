// SPDX-License-Identifier: LicenseRef-WardNote-Personal-Noncommercial-1.0
// Opt-in local benchmark. Creates its own temporary profiles and only synthetic data.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
import {mkdirSync,mkdtempSync,rmSync,writeFileSync} from 'node:fs';
import {resolve,join,relative,sep} from 'node:path';
import {createApp} from '../server.mjs';
import {VERSION,UI_REVISION} from '../public/domain.js';
import {listenForBrowser} from './browser-test-server.mjs';

const require=createRequire(import.meta.url);
const {chromium}=require(process.env.NOTE_PLAYWRIGHT_MODULE||'playwright');
const qa=resolve(import.meta.dirname,'../../work/qa');
mkdirSync(qa,{recursive:true});
const temp=mkdtempSync(join(qa,'load-'));
process.env.TMP=process.env.TEMP=temp;
const app=createApp({dataDir:join(temp,'server')});
const password='synthetic-load-fixture',username='load-test';
const summarize=rows=>{
 const sorted=rows.toSorted((a,b)=>a-b),stat=p=>+sorted[Math.ceil(sorted.length*p)-1].toFixed(1);
 return {n:rows.length,p50:stat(.5),p95:stat(.95),max:stat(1)};
};
const report={version:VERSION,ui:UI_REVISION,node:process.version,
 scope:'Synthetic, localhost, offline after first load. Playwright wall times in ms. CPU throttling only on the tested tab. No hardware or clinical claims.',
 timings:'New persistent browser process to offline sign-in form; login to dashboard; patient button to latest note; edit and leave to dashboard (flush); segmented preflight and restore in fresh target accounts. Nearest-rank percentiles.',
 scenarios:[]};
const errors=[];
async function openPage(context,rate){
 const page=context.pages()[0]||await context.newPage();
 page.setDefaultTimeout(45000);
 const session=await context.newCDPSession(page);
 await session.send('Emulation.setCPUThrottlingRate',{rate});
 page.on('pageerror',e=>errors.push(e.message));
 page.on('request',req=>{if(/^https?:/.test(req.url())&&new URL(req.url()).origin!==report.origin)errors.push('Unexpected external request');});
 return page;
}
async function signIn(page,create=false){
 await page.locator('#username').fill(username);
 await page.locator('#password').fill(password);
 if(create)await page.locator('#repeat').fill(password);
 const start=performance.now();
 await page.locator('#auth-form button[type=submit]').click();
 await page.locator('.shell').waitFor();
 return performance.now()-start;
}
async function simulate(n,days,rate){
 const launch=()=>chromium.launchPersistentContext(join(temp,'profile-'+n+'-'+days+'-'+rate),{
  headless:true,executablePath:process.env.NOTE_BROWSER||undefined,viewport:{width:390,height:844},
  args:['--disable-background-networking','--no-first-run']
 });
 let context=await launch();
 report.browser=context.browser()?.version()||'Chromium';
 try{
  let page=await openPage(context,rate);
  await page.goto(report.origin);
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await signIn(page,true);
  const ids=await page.evaluate(async({n,days})=>{
   const {device}=await import('/offline-api.js'),{dateLocal,blankNote}=await import('/domain.js');
   return device.mutate(s=>{
    const patients=[];
    function add(type,encounterId,data,time){
     const r={id:crypto.randomUUID(),version:1,type,encounterId,data,createdAt:time,updatedAt:time};
     s.records.push(r);
     return r.id;
    }
    for(let p=0;p<n;p++){
     const date=new Date();date.setDate(date.getDate()-days+1);date.setHours(8,0,0,0);
     const patient=add('encounter','',{displayName:'Demo '+p,caseId:'DEMO-'+p,bed:String(p+1),admitted:dateLocal(date),acuity:'stable'},date.toISOString());
     patients.push(patient);
     for(let d=1;d<=days;d++){
      const day=dateLocal(date),time=date.toISOString();
      add('note',patient,{...blankNote(),date:day,fields:{course:'Case '+p+' day '+d},review:d<days?{by:'fixture',at:time}:null},time);
      add('lab',patient,{name:'Synthetic sample',unit:'units',value:String(d),source:'Synthetic report',sampledAt:day+'T07:30',date:day,verified:true},time);
      date.setDate(date.getDate()+1);
     }
    }
    return patients;
   });
  },{n,days});
  await context.setOffline(true);
  const startup=[],login=[],switchPatient=[],save=[],preflight=[],restore=[];
  // Cold browser process, retained app cache and local database. No device reboot.
  for(let i=0;i<5;i++){
   await context.close();
   const start=performance.now();
   context=await launch();
   await context.setOffline(true);
   page=await openPage(context,rate);
   await page.goto(report.origin);
   await page.locator('#username').waitFor();
   startup.push(performance.now()-start);
   login.push(await signIn(page));
   assert.equal(await page.locator('[data-patient-entry]').count(),n);
  }
  const course=page.locator('[data-path="fields.course"]');
  for(let i=0;i<n;i++){
   const start=performance.now();
   await page.locator('[data-patient-entry][data-id="'+ids[i]+'"]').first().click();
   await course.waitFor();
   assert.equal(await course.inputValue(),'Case '+i+' day '+days);
   switchPatient.push(performance.now()-start);
   const t=performance.now();
   await course.fill('Saved synthetic '+i);
   await page.locator('[data-action=back]').first().click();
   await page.locator('.census').waitFor();
   save.push(performance.now()-t);
  }
  const backup=await page.evaluate(async({ids,days})=>{
   const {device}=await import('/offline-api.js'),{fingerprint}=await import('/offline-store.js');
   const s=await device.state();
   if(await device.allowed())throw Error('Unexpected connection authorization');
   for(const [i,id] of ids.entries()){
    const notes=s.records.filter(r=>r.encounterId===id&&r.type==='note');
    if(notes.length!==days||notes.filter(x=>x.data.fields.course==='Saved synthetic '+i&&x.version===2).length!==1)throw Error('Missing edit or wrong patient');
   }
   const files=[];
   await device.backupSegmented(async(blob,name)=>files.push(new File([blob],name)),{partBytes:1024*1024});
   // Keep synthetic encrypted parts in this isolated browser context.
   window.fixtureFiles=files;
   return {files:files.length,records:s.records.length,digest:await fingerprint(s)};
  },{ids,days});
  assert.equal(backup.records,n*(1+days*2));
  // Restore into a new account each cycle, using the same synthetic encrypted backup.
  for(let i=0;i<5;i++){
   const verified=await page.evaluate(async({i,password})=>{
    const {device}=await import('/offline-api.js'),{fingerprint}=await import('/offline-store.js');
    const {authenticateAccount}=await import('/accounts.js');
    const {preflightRestore}=await import('/offline-ui.js');
    device.lock();
    const options={username:'restore-load-'+i,password,file:window.fixtureFiles};
    const t=performance.now();
    const check=await preflightRestore(device,options);
    const ready=performance.now();
    await authenticateAccount(device,options);
    const end=performance.now();
    const s=await device.state();s.workspace.username='load-test';
    return {review:ready-t,restore:end-ready,digest:await fingerprint(s),count:check.counts.records,network:await device.allowed()};
   },{i,password});
   assert.equal(verified.count,backup.records);
   assert.equal(verified.digest,backup.digest);
   assert.equal(verified.network,false);
   preflight.push(verified.review);restore.push(verified.restore);
  }
  assert.deepEqual(errors,[]);
  const result={patients:n,days,rate,records:backup.records,backupFiles:backup.files,
    offlineOpen:summarize(startup),login:summarize(login),switchPatient:summarize(switchPatient),flushToDashboard:summarize(save),
    preflight:summarize(preflight),restore:summarize(restore),editsMatched:n,restoresMatched:restore.length};
  report.scenarios.push(result);
  console.log('PASS '+JSON.stringify(result));
 }finally{await context.close();}
}
try{
 await listenForBrowser(app.server);
 report.origin='http://127.0.0.1:'+app.server.address().port;
 for(const [n,days] of [[10,7],[20,30],[20,90]])for(const rate of [1,4])await simulate(n,days,rate);
 assert.deepEqual(errors,[]);delete report.origin;
 writeFileSync(join(qa,'synthetic-workload.json'),JSON.stringify(report,null,2)+'\n');
}finally{
 await app.close();
 const rel=relative(qa,temp);
 assert.ok(rel.startsWith('load-')&&!rel.includes(sep));
 rmSync(temp,{recursive:true,force:true});
}
