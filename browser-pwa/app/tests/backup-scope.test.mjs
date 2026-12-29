// SPDX-License-Identifier: LicenseRef-WardNote-Personal-Noncommercial-1.0
import test from 'node:test';
import assert from 'node:assert/strict';
import {DeviceVault,digest,b64} from '../public/offline-store.js';
import {verifySegmented,verifyForRestore} from '../public/backup-segments.js';
import {buildTransfer} from '../public/transfer.js';
const password='synthetic-pass-only',enc=new TextEncoder();
const audio=enc.encode('example-test-audio');
async function fixture(t){
 const v=new DeviceVault();t.after(()=>v.bus?.close());
 const id=crypto.randomUUID(),salt=crypto.getRandomValues(new Uint8Array(16)),raw=crypto.getRandomValues(new Uint8Array(32));
 v.key=await crypto.subtle.importKey('raw',raw,'AES-GCM',false,['encrypt','decrypt']);
 v.meta={format:1,id,mode:'personal',salt:b64(salt),wrapped:await v.seal(raw,'key:'+id,await v.derive(password,salt)),network:true};
 const r={id:'sample',type:'recording',data:{transcript:'example synthetic transcript',memo:'test',
  finalized:true,bytes:audio.length,localParts:[{sequence:0,size:audio.length,hash:await digest(audio)}]}};
 const time='2026-12-01T01:02:03.000Z';
 const visit=buildTransfer([{id:'ext',type:'encounter',version:1,updatedAt:time,createdAt:time,data:{displayName:'Synthetic',admitted:'2026-12-01'}}],'ext');
 const state={workspace:{accountMode:'personal'},records:[r],revisions:{sample:[structuredClone(r)]},bases:{},events:[],transfers:[visit]};
 const packet=await v.seal(enc.encode(JSON.stringify(state)),'state:'+id),part=await v.seal(audio,'audio:'+id+':sample:0');
 v.connect=async()=>{};v.state=async()=>state;
 v.read=async store=>store==='state'?packet:store==='audio'?part:null;
 const capture=async scope=>{
  const files=[];
  const counts=await v.backupSegmented(async(blob,name)=>files.push(new File([blob],name)),{scope});
  return {files,counts};
 };
 return {v,state,capture};
}
test('text-only backup is encrypted and preserves metadata, transcripts, history and external snapshots, not local audio',async t=>{
 const {v,state,capture}=await fixture(t),before=structuredClone(state);
 v.read=async()=>assert.fail('text export touched source packet');
 const {files,counts}=await capture('text');
 assert.deepEqual(state,before);assert.equal(counts.scope,'text');assert.equal(counts.audioBytes,0);
 assert.equal(counts.missingAudio,1);assert.equal(counts.recordings,0);
 assert.equal(await v.rememberBackup('verified',counts),false);
 for(const file of files)assert.doesNotMatch(await file.text(),/example synthetic transcript|example-test-audio|Synthetic/);
 const result=await verifySegmented(v,files,password,{onAudio:()=>assert.fail('audio unexpected')});
 assert.equal(result.counts.scope,'text');assert.deepEqual(result.state.transfers,state.transfers);
 for(const r of [...result.state.records,...result.state.revisions.sample]){
  assert.equal(r.data.transcript,'example synthetic transcript');assert.equal(r.data.audioMissing,true);
  assert.deepEqual(r.data.localParts,[]);assert.equal(r.data.bytes,audio.length);
 }
 const preflight=await verifyForRestore(v,files,password,v.context());
 assert.equal(preflight.scope,'text');assert.equal(preflight.missingAudio,1);
 const manifest=JSON.parse(await files.at(-1).text());delete manifest.counts.textOnly;
 const altered=[...files.slice(0,-1),new File([JSON.stringify(manifest)],files.at(-1).name)];
 await assert.rejects(verifySegmented(v,altered,password));
 v.read=async store=>store==='meta'?v.meta:null;v.cleanEmpty=async()=>assert.fail('existing vault cleared');
 await assert.rejects(v.restoreSegmentedInternal(files,password,v.context()),/现有资料不会被覆盖/);
});
test('default full backup keeps /2 format, unmodified state and verified original audio',async t=>{
 const {v,state,capture}=await fixture(t);const {files,counts}=await capture();
 const manifest=JSON.parse(await files.at(-1).text());
 assert.equal(manifest.format,'wardnote-device-manifest/2');assert.equal('textOnly' in manifest.counts,false);
 assert.equal(counts.scope,'full');assert.equal(counts.audioBytes,audio.length);assert.equal(counts.missingAudio,0);
 let restored;
 const result=await verifySegmented(v,files,password,{onAudio:async(id,p)=>{restored=await v.open(p,'audio:'+v.meta.id+':'+id);}});
 assert.deepEqual(result.state,state);assert.deepEqual(restored,audio);assert.equal(result.meta.network,false);
});
test('nested transfer validation blocks malformed backups including legacy JSON',async t=>{
 const {v,state,capture}=await fixture(t);state.transfers[0].records.push({type:'memo'});
 await assert.rejects(capture('text'));await assert.rejects(capture());
 state.records=[];state.revisions={};
 const legacy={format:'wardnote-device-backup/1',meta:v.meta,state:await v.seal(enc.encode(JSON.stringify(state)),'state:'+v.meta.id),audio:{}};
 await assert.rejects(verifyForRestore(v,[new File([JSON.stringify(legacy)],'backup.json')],password,v.context()));
});
test('restore to a fresh offline account, then re-export without mislabelling missing audio as backed up',async t=>{
 const {v,capture}=await fixture(t),{files}=await capture('text');
 const target=new DeviceVault(),store=new Map();t.after(()=>target.bus?.close());
 target.username='restored-test';target.connect=async()=>{};target.cleanEmpty=async()=>{};
 target.read=async(name,key)=>store.get(name+':'+key);
 target.write=async rows=>{for(const [name,key,value]of rows)store.set(name+':'+key,value);};
 await target.restoreSegmentedInternal(files,password,target.context());
 assert.equal(await target.allowed(),false);assert.ok(![...store.keys()].some(k=>k.startsWith('audio:')));
 const restored=await target.state();
 assert.equal(restored.workspace.username,'restored-test');
 assert.equal(restored.records[0].data.transcript,'example synthetic transcript');
 assert.equal(restored.transfers[0].encounter.id,'ext');
 await assert.rejects(target.audio('sample'),/本机没有此录音/);
 const result=await target.backupSegmented(async()=>{});
 assert.equal(result.missingAudio,1);assert.equal(result.audioBytes,0);
 assert.equal(await target.rememberBackup('written',result),false);
 assert.equal(store.has('meta:backup-status'),false);
});
