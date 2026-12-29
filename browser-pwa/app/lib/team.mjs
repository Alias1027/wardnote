// SPDX-License-Identifier: LicenseRef-WardNote-Personal-Noncommercial-1.0
// Opt-in, append-only, isolated team handoffs. No access to the two personal
// or institutional clinical vaults. Each deployment serves one named team.
import {createHmac, randomBytes, scrypt, scryptSync, timingSafeEqual} from 'node:crypto';
import {promisify} from 'node:util';
import {join} from 'node:path';
import {AppError, Vault} from './vault.mjs';
import {checkTransfer} from '../public/transfer.js';

const PAGE_SIZE=10, RECENT_REPLIES=8, MAX_VISIT_BYTES=96*1024;
// A membership is distinct from its login name. Re-enrolling a revoked
// username must not grant access to that person's old private handoffs.
const grant=member=>member.data.grant||member.id;
const canReply=member=>member?.data.active&&['writer','admin'].includes(member.data.role);
function visibleTo(post,member){
  if(!post.recipient)return true;
  if(!canReply(member))return false;
  const user=member.data.username;
  return (post.by===user&&post.senderGrant===grant(member))||
    (post.recipient===user&&post.recipientGrant===grant(member));
}
function visitAttachment(d){
  if(!Object.hasOwn(d,'visit')){
    if(d.visitConfirmed===true)fail();
    return {};
  }
  if(d.visitConfirmed!==true||d.visit?.kind!=='visit'||d.visit.encounter?.id!==d.encounterId)fail();
  if(Buffer.byteLength(JSON.stringify(d.visit))>MAX_VISIT_BYTES)fail(413,'team_visit_size');
  let visit;
  try{visit=checkTransfer(d.visit);}catch{fail();}
  const s=visit.records.find(r=>r.id===d.summaryId);
  if(s&&(s.type!=='summary'||s.version!==d.version||s.data.text.trim()!==d.text.trim()||
     s.data.review.time!==d.reviewedAt))fail();
  return {visit};
}
const derive=promisify(scrypt);
const fail=(status=400,code='team_invalid')=>{throw new AppError(status,code);};
const denied=()=>fail(403,'team_denied');
const unauthorized=()=>fail(401,'team_unauthorized');
const conflict=()=>fail(409,'team_conflict');
const time=()=>new Date().toISOString();
const token=()=>randomBytes(32).toString('hex');
const idle=15*60_000, lifetime=8*60*60_000;
const passwordOK=p=>typeof p==='string' && p.length>=12 && p.length<=200 && p.trim().length>=12;
const validId=id=>typeof id==='string' && /^[A-Za-z0-9_-]{1,96}$/.test(id);
function userName(s){
  if(typeof s!=='string')fail();
  const name=s.trim().normalize('NFKC').toLowerCase();
  if(!/^[\p{L}\p{N}][\p{L}\p{M}\p{N}._@-]{0,63}$/u.test(name))fail();
  return name;
}
function plain(s,max){
  if(typeof s!=='string'||!s.trim()||s.length>max||s.includes('\0'))fail();
  return s.trim();
}
async function credential(password, salt=randomBytes(16).toString('hex')){
  if(!passwordOK(password))fail();
  const hash=await derive(password,Buffer.from(salt,'hex'),32,{N:32768,r:8,p:1,maxmem:64*1024*1024});
  return {salt,hash:hash.toString('hex')};
}
function bootstrapCredential(password){
  const salt=randomBytes(16).toString('hex');
  return {salt,hash:scryptSync(password,Buffer.from(salt,'hex'),32,{N:32768,r:8,p:1,maxmem:64*1024*1024}).toString('hex')};
}
function listing(v,type,limit,parent=''){
  return v.db.prepare('SELECT * FROM records WHERE type=? AND encounter=? ORDER BY rowid DESC LIMIT ?')
    .all(type,parent,limit).map(r=>v.decode(r));
}
function memberView({data:{username,role,active}}){return {username,role,active};}
function write(v,fn){
  v.db.exec('BEGIN IMMEDIATE');
  try{const result=fn();v.db.exec('COMMIT');return result;}
  catch(e){v.db.exec('ROLLBACK');throw e;}
}
const index=(v,kind,value)=>kind+':'+createHmac('sha256',v.key).update(kind+':'+value).digest('hex');
const memberId=(v,username)=>index(v,'member',username);
function saveMember(v,username,role,creds,existing){
  const data={username,role,active:true,creds,grant:existing?.data.active?grant(existing):token()};
  if(existing)return v.update(existing.id,existing.version,data);
  const at=time();
  return v.put({id:memberId(v,username),encounterId:'',type:'member',version:1,createdAt:at,updatedAt:at,data});
}
function makeStore(root,name,secrets,external){
  const key=secrets.key;
  if(typeof key!=='string'||key.length<32||key.length>200)throw Error('Team storage key required');
  const db=new Vault(join(root,'team'));
  try{
    if(!db.initialized){
      const username=userName(secrets.admin);
      if(!external&&!passwordOK(secrets.password))throw Error('Team administrator credentials required');
      write(db,()=>{
        db.setup(key,name);
        // Startup only. Vault.setup and unlock use the same synchronous KDF.
        const creds=external?null:bootstrapCredential(secrets.password);
        db.create('policy','',{external});
        saveMember(db,username,'admin',creds);
        db.audit('team.initialized',{username,external});
      });
    }else db.unlock(key);
    if(db.get('workspace').data.clinician!==name||listing(db,'policy',1)[0]?.data.external!==external)
      throw Error('Existing team name or identity mode differs');
    return db;
  }catch(e){db.close();throw e;}
}

export function teamService(root,config,secrets,identity){
  if(config.team?.enabled!==true)return null;
  const name=plain(config.team.name,100);
  const external=typeof identity==='function';
  if(external!==(config.team.external===true))throw Error('Team identity adapter mismatch');
  const db=makeStore(root,name,secrets??{
    key:process.env.WARDNOTE_TEAM_KEY,
    admin:process.env.WARDNOTE_TEAM_ADMIN,
    password:process.env.WARDNOTE_TEAM_PASSWORD
  },external);
  const sessions=new Map(),attempts=new Map();
  let pending=0;
  function sweep(){
    const now=Date.now();
    for(const [t,s] of sessions)if(now-s.last>idle||now-s.at>lifetime)sessions.delete(t);
    for(const [k,a] of attempts)if(now-a.time>=10*60_000)attempts.delete(k);
  }
  function drop(username){
    for(const [t,s] of sessions)if(s.username===username)sessions.delete(t);
  }
  function fromHost(req){
    const raw=identity(req);
    if(typeof raw!=='string'||!raw.trim())unauthorized();
    return userName(raw);
  }
  function authenticate(req){
    sweep();
    const auth=req.headers.authorization||'';
    if(!/^Bearer [a-f0-9]{64}$/.test(auth))unauthorized();
    const key=auth.slice(7),s=sessions.get(key);
    if(!s)unauthorized();
    const member=db.get(memberId(db,s.username));
    if(!member?.data.active||member.version!==s.version||(external&&fromHost(req)!==s.username)){
      sessions.delete(key);unauthorized();
    }
    s.last=Date.now();
    return {member,key};
  }
  function rate(req,username){
    sweep();
    const now=Date.now(),addr=req.socket.remoteAddress;
    const key=addr+'|'+username;
    if(attempts.size>=4096&&!attempts.has(key))fail(429,'team_busy');
    const a=attempts.get(key)??{time:now,count:0};
    if(a.count>=8)fail(429,'team_busy');
    a.count++;attempts.set(key,a);
    return key;
  }
  async function bounded(work){
    if(pending>=3)fail(429,'team_busy');
    pending++;
    try{return await work();}finally{pending--;}
  }
  async function validPassword(member,password){
    const expected=member?.data.creds;
    if(!passwordOK(password))return false;
    const {hash}=await bounded(()=>credential(password,expected?.salt));
    return !!expected && timingSafeEqual(Buffer.from(hash,'hex'),Buffer.from(expected.hash,'hex'));
  }
  async function login(req,d){
    if(d.confirmed!==true)denied();
    const username=userName(d.username);
    const bucket=rate(req,username);
    const u=db.get(memberId(db,username));
    const ok=external ? d.external===true&&!d.password&&fromHost(req)===username
      : d.external!==true&&await validPassword(u,d.password);
    if(!ok||!u?.data.active||db.get(u.id)?.version!==u.version){
      db.audit('team.login.denied',{});unauthorized();
    }
    if(sessions.size>=512)fail(429,'team_busy');
    attempts.delete(bucket);
    const key=token(),now=Date.now();
    db.audit('team.login.authorized',{username});
    sessions.set(key,{username,version:u.version,last:now,at:now});
    return {token:key,username,role:u.data.role,team:name,external};
  }
  function list(member,d){
    const {username,role}=member.data;
    const offset=d.offset??0;
    if(!Number.isSafeInteger(offset)||offset<0||offset>1_000_000)fail();
    const pages=[];
    let skipped=0;
    // Authorize before offset, count, attachment or reply retrieval. Iteration
    // bounds memory even when most handoffs belong to other members.
    for(const row of db.db.prepare("SELECT * FROM records WHERE type='handoff' ORDER BY rowid DESC").iterate()){
      const post=db.decode(row);
      if(!visibleTo(post.data,member)||skipped++<offset)continue;
      pages.push(post);
      if(pages.length>PAGE_SIZE)break;
    }
    const posts=pages.slice(0,PAGE_SIZE).map(post=>{
      const replies=listing(db,'reply',RECENT_REPLIES+1,post.id);
      const superseded=listing(db,'handoff',1,post.encounterId)[0]?.id!==post.id;
      const {senderGrant,recipientGrant,...visible}=post.data;
      return {id:post.id,recipient:'',...visible,superseded,replies:replies.slice(0,RECENT_REPLIES).map(r=>({id:r.id,...r.data})),moreReplies:replies.length>RECENT_REPLIES};
    });
    const members=role==='reader'?[]:listing(db,'member',-1).map(memberView);
    const recipients=members.filter(m=>m.active&&m.username!==username&&m.role!=='reader').map(m=>m.username);
    db.audit('team.list',{username,offset});
    return {username,role,team:name,external,posts,more:pages.length>PAGE_SIZE,pageSize:PAGE_SIZE,
      recipients,members:role==='admin'?members:[]};
  }
  function publish(member,d){
    const by=member.data.username,senderGrant=grant(member);
    const {encounterId,summaryId,version,reviewedAt}=d;
    if(d.confirmed!==true||!validId(encounterId)||!validId(summaryId)||
       !Number.isSafeInteger(version)||version<1||typeof reviewedAt!=='string'||
       reviewedAt.length>50||!Number.isFinite(Date.parse(reviewedAt)))fail();
    const text=plain(d.text,60000),label=plain(d.label,256);
    const recipient=d.recipient===undefined||d.recipient===''?'':userName(d.recipient);
    const target=recipient?db.get(memberId(db,recipient)):null;
    if(recipient&&(recipient===by||!canReply(target)))denied();
    const recipientGrant=target?grant(target):'';
    const attachment=visitAttachment(d);
    // One writer per source. Repeating exactly the same request is harmless.
    const parent=index(db,'source',summaryId);
    const last=listing(db,'handoff',1,parent)[0];
    if(last){
      const old=last.data;
      if(old.by!==by||(old.senderGrant&&old.senderGrant!==senderGrant)||old.encounterId!==encounterId||version<old.version)conflict();
      if(version===old.version){
        if(text!==old.text||label!==old.label||reviewedAt!==old.reviewedAt||
          (old.recipient||'')!==recipient||(old.recipientGrant||'')!==recipientGrant||
          JSON.stringify(old.visit)!==JSON.stringify(attachment.visit))conflict();
        return {ok:true,id:last.id};
      }
    }
    const post=db.create('handoff',parent,{by,at:time(),encounterId,summaryId,version,reviewedAt,label,text,recipient,senderGrant,recipientGrant,...attachment});
    db.audit('team.publish',{by,id:post.id,version,recipient,visit:!!attachment.visit});
    return {ok:true,id:post.id};
  }
  function reply(member,d){
    const by=member.data.username;
    const {id,status}=d;
    if(!validId(id)||!['received','clarify','note'].includes(status))fail();
    const post=db.get(id);
    if(post?.type!=='handoff'||!visibleTo(post.data,member))fail(404,'team_missing');
    if(listing(db,'handoff',1,post.encounterId)[0]?.id!==id)conflict();
    if(by===post.data.by&&status==='received')denied();
    const note=(status==='received'&&!d.note)?'':plain(d.note,2000);
    const latest=listing(db,'reply',1,id)[0];
    if(latest?.data.by===by&&latest.data.status===status&&latest.data.note===note)return {ok:true,id:latest.id};
    const comment=db.create('reply',id,{by,at:time(),status,note});
    db.audit('team.reply',{by,id:comment.id,post:id,status});
    return {ok:true,id:comment.id};
  }

  async function action(req,method,d){
    if(!d||typeof d!=='object'||Array.isArray(d))fail();
    if(method==='login')return login(req,d);
    const {member,key}=authenticate(req);
    const {username,role}=member.data;
    if(method==='list')return list(member,d);
    if(method==='logout'){
      sessions.delete(key);db.audit('team.logout',{username});return {ok:true};
    }
    if(method==='password'){
      if(external)denied();
      const bucket=rate(req,username);
      if(!await validPassword(member,d.currentPassword))unauthorized();
      if(!passwordOK(d.password)||d.currentPassword===d.password)fail();
      const creds=await bounded(()=>credential(d.password));
      write(db,()=>{
        authenticate(req);
        saveMember(db,username,role,creds,member);
        db.audit('team.password.changed',{username});
      });
      attempts.delete(bucket);drop(username);return {ok:true};
    }
    if(method==='add'){
      if(role!=='admin')denied();
      const target=userName(d.username);
      if(!['reader','writer'].includes(d.role))fail();
      if(external&&d.password)fail();
      const creds=external?null:await bounded(()=>credential(d.password));
      write(db,()=>{
        authenticate(req);
        const old=db.get(memberId(db,target));
        if(old?.data.active)conflict();
        saveMember(db,target,d.role,creds,old);
        db.audit('team.add',{username,target,role:d.role});
      });
      drop(target);return {ok:true};
    }
    return write(db,()=>{
      authenticate(req);
      if(method==='revoke'||method==='leave'){
        if(method==='revoke'&&role!=='admin')denied();
        const target=method==='leave'?username:userName(d.username),u=db.get(memberId(db,target));
        if(!u?.data.active||u.data.role==='admin')denied();
        db.update(u.id,u.version,{...u.data,active:false,creds:null});
        db.audit('team.'+method,{username,target});
        drop(target);return {ok:true};
      }
      if(role==='reader')denied();
      if(method==='publish')return publish(member,d);
      if(method==='reply')return reply(member,d);
      fail(404,'team_missing');
    });
  }
  return {action,close(){sessions.clear();attempts.clear();db.close();}};
}

