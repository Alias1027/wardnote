// SPDX-License-Identifier: LicenseRef-WardNote-Personal-Noncommercial-1.0
import {test} from 'node:test';
import assert from 'node:assert/strict';
import {randomBytes} from 'node:crypto';
import {mkdtempSync,rmSync,existsSync,readFileSync} from 'node:fs';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {createApp} from '../server.mjs';
import {listenForBrowser} from './browser-test-server.mjs';
import {buildTransfer} from '../public/transfer.js';

const pass=()=>randomBytes(24).toString('hex');
const login=(username,password)=>({username,password,confirmed:true});
const post={confirmed:true,encounterId:'synthetic-visit',summaryId:'synthetic-sbar-id',version:2,
  label:'synthetic label',text:'SBAR synthetic handoff',reviewedAt:'2026-10-10T01:02:03.000Z'};
function fixture(t){
  const dataDir=mkdtempSync(join(tmpdir(),'wardnote-test-team-'));
  const teamSecrets={key:pass(),admin:'synthetic-admin',password:pass()};
  const config={team:{enabled:true,name:'ward-x'}};
  let app,base;
  const stop=async()=>{if(app){await app.close();app=null;}};
  t.after(async()=>{await stop();rmSync(dataDir,{recursive:true,force:true});});
  const start=async(overrides={})=>{
    app=createApp({dataDir,teamSecrets,config,...overrides});
    await listenForBrowser(app.server);
    base='http://127.0.0.1:'+app.server.address().port;
  };
  async function call(command,body={},token='',status=200,headers={}){
    const r=await fetch(base+'/api/'+command,{method:'POST',headers:{origin:base,'content-type':'application/json',
      ...(token?{Authorization:'Bearer '+token}:{}),...headers},body:JSON.stringify(body)});
    const data=await r.json();
    assert.equal(r.status,status,command+' HTTP '+r.status+' expected '+status);
    assert.equal(r.headers.get('cache-control'),'no-store');
    return data;
  }
  return {dataDir,teamSecrets,start,stop,call,api:(cmd,...args)=>call('team/'+cmd,...args)};
}

test('team off by default, no new team data, fail closed on missing keys / identity adapter',async t=>{
  const {start,stop,dataDir,api}=fixture(t);
  await start({config:{}});
  await api('login',{},'',404);
  assert.equal(existsSync(join(dataDir,'team')),false);
  await stop();
  await assert.rejects(start({teamSecrets:{}}),/storage key/);
  await assert.rejects(start({config:{team:{enabled:true,name:'ward-x',external:true}}}),/adapter/);
});
test('team isolated, authenticated, origin restricted, immutable and append only, revocable after restart',async t=>{
  const {start,stop,api,call,dataDir,teamSecrets:s}=fixture(t);
  await start();
  const admin=login(s.admin,s.password);
  await api('login',admin,'',403,{origin:'https://untrusted.invalid'});
  await api('login',admin,'',415,{'content-type':'text/plain'});
  await api('login',{...admin,confirmed:false},'',403);
  await api('login',login(s.admin,pass()),'',401);
  await api('list',{},'',401);
  const a=(await api('login',admin)).token;
  await call('institution/team/list',{},a,404);
  await call('records',{},a,401);
  const writer=login('synthetic-writer',pass()),reader=login('synthetic-reader',pass());
  await api('add',{...writer,role:'admin'},a,400);
  await api('add',{...writer,role:'writer'},a);
  await api('add',{...reader,role:'reader'},a);
  const w=(await api('login',writer)).token,r=(await api('login',reader)).token;
  await api('publish',post,r,403);
  await api('add',{...reader,role:'writer'},w,403);
  await api('publish',{...post,confirmed:false},w,400);
  const {id}=await api('publish',{...post,by:'spoofed'},w);
  assert.equal((await api('publish',post,w)).id,id);
  await api('publish',{...post,text:'changed'},w,409);
  await api('publish',{...post,version:3},a,409);
  await api('reply',{id,status:'received'},r,403);
  await api('reply',{id,status:'received'},w,403);
  await api('reply',{id,status:'clarify',note:'synthetic question'},a);
  await api('reply',{id,status:'note',note:'synthetic answer'},w);
  await api('reply',{id,status:'received'},a);
  const {posts,members}=await api('list',{},r);
  assert.deepEqual(members,[]);
  assert.equal(posts[0].by,writer.username);
  assert.deepEqual(posts[0].replies.map(m=>m.status),['received','note','clarify']);
  assert.equal((await api('list',{},a)).members.length,3);
  await api('publish',{...post,version:3},w);
  await api('reply',{id,status:'received'},a,409);
  await api('publish',post,w,409);
  await api('revoke',{username:reader.username},a);
  await api('list',{},r,401);
  await api('login',reader,'',401);
  await api('leave',{},a,403);
  const changed=pass();
  await api('password',{currentPassword:writer.password,password:changed},w);
  await api('list',{},w,401);
  await api('login',writer,'',401);
  const w2=(await api('login',login(writer.username,changed))).token;
  await api('leave',{},w2);
  await api('list',{},w2,401);
  await stop();
  const raw=readFileSync(join(dataDir,'team','wardnote.db'));
  for(const value of [s.admin,s.password,s.key,post.text,post.summaryId,writer.username,changed,'synthetic answer',w])
    assert.equal(raw.includes(value),false);
  await assert.rejects(start({teamSecrets:{...s,key:pass()}}));
  await start({teamSecrets:{key:s.key}});
  await api('list',{},a,401);
  const a2=(await api('login',admin)).token;
  const current=await api('list',{},a2);
  assert.deepEqual(current.posts.map(h=>h.superseded),[false,true]);
  assert.equal(current.posts[1].replies.length,3);
  await api('logout',{},a2);
  await api('list',{},a2,401);
});
test('trusted identity adapter bound on every request, no password fallback',async t=>{
  const {start,api,teamSecrets:s}=fixture(t);
  let identity=s.admin;
  await start({teamIdentity:()=>identity,config:{team:{enabled:true,name:'ward-x',external:true}}});
  await api('login',login(s.admin,s.password),'',401);
  const external={external:true,confirmed:true,username:s.admin};
  await api('login',{...external,username:'wrong'},'',401);
  const {token}=await api('login',external);
  await api('add',{username:'example',role:'reader'},token);
  await api('password',{},token,403);
  identity='example';
  await api('list',{},token,401);
  const reader=await api('login',{...external,username:identity});
  assert.equal(reader.role,'reader');
  assert.equal(reader.external,true);
});
test('named recipients gate list, versions, replies and optional validated visit data; revoked names do not inherit',async t=>{
  const {start,api,teamSecrets:s}=fixture(t);
  await start();
  const a=(await api('login',login(s.admin,s.password))).token;
  async function enroll(name,role='writer'){
    const credentials=login(name,pass());
    await api('add',{...credentials,role},a);
    return (await api('login',credentials)).token;
  }
  const w=await enroll('staff1'),r=await enroll('staff2'),reader=await enroll('staff3','reader');
  assert.deepEqual((await api('list',{},w)).recipients.sort(),['staff2',s.admin].sort());
  assert.deepEqual((await api('list',{},reader)).recipients,[]);
  for(const recipient of ['staff1','staff3','unknown'])await api('publish',{...post,recipient},w,403);
  for(const recipient of ['   ',null,false,[]])await api('publish',{...post,recipient},w,400);
  const base={createdAt:post.reviewedAt,updatedAt:post.reviewedAt,version:1};
  const encounter={...base,type:'encounter',id:post.encounterId,data:{displayName:'Test name',admitted:'2026-10-10'}};
  const task={...base,type:'task',id:'task1',encounterId:post.encounterId,data:{title:'Check synthetic results'}};
  const visit=buildTransfer([encounter,task],post.encounterId);
  const draft={...post,recipient:'Staff2',visit,visitConfirmed:true};
  await api('publish',{...draft,visitConfirmed:false},w,400);
  await api('publish',{...draft,encounterId:'other'},w,400);
  await api('publish',{...draft,visit:{...visit,kind:'handoff'}},w,400);
  await api('publish',{...draft,visit:{...visit,memo:'unrelated'}},w,400);
  for(const type of ['memo','reflection','recording']){
    await api('publish',{...draft,visit:{...visit,records:[{...visit.records[0],type}]}},w,400);
  }
  const oversized=structuredClone(visit);
  oversized.records[0].data.title='例'.repeat(33000);
  await api('publish',{...draft,visit:oversized},w,413);
  const shared=await api('publish',{...post,summaryId:'shared'},w);
  const {id}=await api('publish',draft,w);
  await api('publish',{...draft,recipient:''},w,409);
  await api('publish',{...post,version:3},a,409);
  await api('reply',{id,status:'received'},a,404);
  await api('reply',{id,status:'received'},r);
  for(let j=0;j<9;j++)await api('reply',{id,status:'note',note:'Comment '+j},r);
  for(const key of [r,w]){
    const {posts}=await api('list',{},key);
    assert.deepEqual(posts[0].visit,visit);
    assert.equal(posts[0].recipient,'staff2');
    assert.equal(posts[0].replies.length,8);
    assert.equal(posts[0].moreReplies,true);
    assert.ok(!('senderGrant' in posts[0])&&!('recipientGrant' in posts[0]));
  }
  for(const key of [a,reader]){
    const {posts,more}=await api('list',{},key);
    assert.deepEqual(posts.map(h=>h.id),[shared.id]);
    assert.ok(!('visit' in posts[0]));
    assert.equal(more,false);
  }
  await api('revoke',{username:'staff2'},a);
  await api('list',{},r,401);
  await api('reply',{id,status:'received'},r,401);
  await api('publish',{...draft,version:3},w,403);
  const rejoined=await enroll('staff2');
  assert.deepEqual((await api('list',{},rejoined)).posts.map(h=>h.id),[shared.id]);
  await api('reply',{id,status:'received'},rejoined,404);
  for(let i=0;i<10;i++)await api('publish',{...post,summaryId:'shared-'+i},w);
  const page=await api('list',{},a);
  assert.equal(page.posts.length,10);
  assert.equal(page.more,true);
  const next=await api('list',{offset:page.pageSize},a);
  assert.deepEqual(next.posts.map(h=>h.id),[shared.id]);
  assert.equal(next.more,false);
});
