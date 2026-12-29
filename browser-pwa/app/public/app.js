import {makeCare} from './care.js';
import {careText} from './care-text.js';
import {textBackupNotice} from './offline-ui.js';
import {STATIC_ONLY as staticCare} from './deployment-policy.js';
import {openTeam} from './ward-team.js';
import {projectIntroductionHTML} from './project-introduction.js';
import {easyStartHTML,bindEasyStart} from './easy-start.js';
import {checkCaptureStorage,watchCaptureStorage} from './capture-storage.js';
import {formatDate,formatDateTime,formatQuantity,applyPaperSize,regionPreferences} from './region-settings.js';
import {regionPanel,setupRegions} from './region-ui.js';
import {setupUpdates,updateEntryHTML} from './update-controller.js';
import {changesCard,sourceContent,handoffSources,taskProblemHTML,sourceChangesContent,changeDisclosure,periodSources} from './continuity-ui.js';
import {ordered,noteOrdinals,dailyNotes,dashboardIndex,orderedPatients,taskProblemChoices,captureProblemReference,problemReferenceState} from './continuity.js';
import {PROJECT_NOTICE,PROJECT_REFERENCES,START_GUIDE} from './project-info.js';
import {routeCandidates,routeTargets,GROUP_LABELS,routingSnapshot,voiceDayState,chooseVoiceDay} from './voice-routing.js';
import {accountStatus} from './accounts.js';
import {BRIEF_FIELDS,currentBrief,briefStale} from './patient-brief.js';
import {renderBriefCard,briefSourcesContent} from './patient-brief-ui.js';
import {device,localApi} from './offline-api.js';
import {isLocal,isOfflineBusy,setupOfflineUI,bootOffline,authExtras,networkPanel,modeLabel,offlineAction,clearAudio,accountPicker,ready,logoutOffline} from './offline-ui.js';
import {t as tr,ui,language,setLanguage,languageButton,locale,languageName,reportLanguages,reportDirection} from './i18n.js';
import {inputMode,REVIEW_LABELS} from './voice-conversation.js';
import {SCHEMAS,PROBLEM_FIELDS,PROBLEM_HINTS,blankNote,dateLocal,belongsToSource,sourcesChanged,pendingReviews,clinicalRecords,hospitalDay,VERSION,UI_REVISION,REFLECTION_FIELDS} from './domain.js';
import {placePanels,dockPanel,bindPanelDragging} from './panel-layout.js';
import {selectedTrends,PRE_ROUND,labSampleTime,labTimeOrder,sampleBasis,undatedLabs} from './worksheet-ui.js';
import {evidenceFor,audioEvidence} from './voice-evidence.js';
const $=(s,root=document)=>root.querySelector(s), $$=(s,root=document)=>[...root.querySelectorAll(s)];
const esc=v=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
// Isolate numeric/date display runs; record values are never changed.
const displayValue=v=>`<bdi dir="auto">${esc(v)}</bdi>`;
const icon=name=>`<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" aria-hidden="true">${({search:'<circle cx="10" cy="10" r="6.5"/><path d="m15 15 5 5"/>',menu:'<path d="M3 6h18M3 12h18M3 18h18"/>',home:'<path d="m3 10 9-7 9 7v10H3z"/><path d="M9 20v-7h6v7"/>',people:'<circle cx="9" cy="8" r="3"/><path d="M3 20v-3a6 6 0 0 1 12 0v3M16 5a3 3 0 0 1 0 6m3 9v-3a6 6 0 0 0-2-4"/>',check:'<path d="m5 12 4 4L19 6M20 13v7H3V3h10"/>',data:'<ellipse cx="12" cy="5" rx="8" ry="3"/><path d="M4 5v14c0 4 16 4 16 0V5M4 12c0 4 16 4 16 0"/>',settings:'<path d="M4 6h16M4 12h16M4 18h16"/><circle cx="9" cy="6" r="2" fill="currentColor"/><circle cx="16" cy="12" r="2" fill="currentColor"/><circle cx="7" cy="18" r="2" fill="currentColor"/>',mic:'<rect x="8" y="3" width="8" height="12" rx="4"/><path d="M5 10v2a7 7 0 0 0 14 0v-2M12 19v3m-4 0h8"/>',clock:'<circle cx="12" cy="12" r="9"/><path d="M12 7v6l4 2"/>',book:'<path d="M4 3h13l3 3v15H4zM8 9h8M8 13h8M8 17h5"/>'})[name]||'<path d="M4 12h16M12 4v16"/>'}</svg>`;
const S={records:[],csrf:'',workspace:{},view:'dashboard',selected:null,tab:'daily',noteId:null,teaching:false,integrations:{},capture:null,filter:''};
const briefFolds=new Map();
const pending=new Map(), backgroundLoads=new Map(); let timerToast,installEvent,easyBinding,viewGeneration=0,updateActions=0,pendingWrites=0,recordingStart=0;
const acuity={get unassessed(){return [careText('unknown',language()),'amber']},stable:['稳定','teal'],serious:['病重','amber'],critical:['病危','red'],watch:['旧状态待确认','amber'],urgent:['旧状态待确认','amber']};
const time=s=>esc(formatDateTime(s,locale()));
const dateTimeValue=s=>displayValue(formatDateTime(s,locale()));
const dateValue=s=>displayValue(formatDate(s,locale()));
const quantity=n=>formatQuantity(n,locale());
const bytes=n=>n>1048576?`${(n/1048576).toFixed(1)} MB`:`${Math.round((n||0)/1024)} KB`;
const duration=n=>`${Math.floor((n||0)/60)}:${String(Math.floor((n||0)%60)).padStart(2,'0')}`;
const record=id=>S.records.find(r=>r.id===id);
const related=(type,id=S.selected)=>S.records.filter(r=>r.encounterId===id&&(!type||r.type===type));
const badge=(s,c='',id='')=>`<span class="pill ${c}" ${id?`data-review-id="${id}"`:''}>${esc(tr(s))}</span>`;
const btn=(action,label,cls='',extra='')=>`<button type="button" class="btn ${cls}" data-action="${action}" ${extra}>${label}</button>`;
function toast(message,error=false){const el=$('#toast');el.textContent=tr(message);el.className=`visible ${error?'error':''}`;clearTimeout(timerToast);timerToast=setTimeout(()=>el.className='',5500);}
async function api(path,method='GET',data,raw=false){
 // Track actual writes separately from navigation/read actions for unload protection.
 const writing=method!=='GET'&&method!=='HEAD';if(writing)pendingWrites++;
 try{
 if(isLocal())return await localApi(path,method,data);
 const options={method,credentials:'same-origin',headers:{}};
 if(method!=='GET'){options.headers['X-CSRF-Token']=S.csrf;if(raw){options.body=data;options.headers['Content-Type']='application/octet-stream';}else{options.headers['Content-Type']='application/json';options.body=JSON.stringify(data||{});}}
 let res;try{res=await fetch(`/api${path}`,options);}catch{throw new Error(tr('无法连接工作区。未保存内容仍在此页面，请恢复连接后重试，暂勿关闭页面。'));}
 if(!res.ok){if(res.status===401&&S.csrf&&!document.querySelector('[data-action=unlock-session]')){document.querySelector('.topbar-right')?.insertAdjacentHTML('afterbegin',btn('unlock-session',tr('重新解锁'),'small'));}let d;try{d=await res.json();}catch{}throw new Error(d?.error||ui`操作失败 (${res.status})`);}return res;
 }finally{if(writing)pendingWrites--;}
}
async function json(path,method='GET',data){return (await api(path,method,data)).json();}
function put(r){const i=S.records.findIndex(x=>x.id===r.id);if(i<0)S.records.push(r);else S.records[i]=r;return r;}
async function create(type,encounterId,data){return put(await json('/records','POST',{type,encounterId,data}));}
function setPath(obj,path,value){const keys=path.split('.');let t=obj;keys.slice(0,-1).forEach(k=>t=t[k]??={});t[keys.at(-1)]=value;}
function schedule(id){let p=pending.get(id);if(!p){p={changed:false,promise:null,error:null};pending.set(id,p);}p.changed=true;p.error=null;clearTimeout(p.timer);p.timer=setTimeout(()=>save(id),850);saveStatus();}
function saveStatus(){const p=[...pending.values()];const message=p.some(x=>x.error)?tr('保存未完成 · 请重试'):p.some(x=>x.changed||x.promise)?tr('正在保存…'):tr(isLocal()?'已保存到本机':'已保存到工作区');$$('.save-state').forEach(el=>{el.textContent=tr(message);el.classList.toggle('error',p.some(x=>x.error));el.classList.toggle('saving',!p.some(x=>x.error)&&p.some(x=>x.changed||x.promise));});}
async function save(id,leaving=false){
 const p=pending.get(id);if(!p)return true;clearTimeout(p.timer);if(p.promise){await p.promise;return p.error?false:save(id,leaving);}if(!p.changed)return !p.error;
 const r=record(id);p.changed=false;const data=structuredClone(r.data),version=r.version;
 p.promise=(async()=>{try{const next=await json(`/records/${id}`,'PUT',{version,data});r.version=next.version;r.updatedAt=next.updatedAt;if(!p.changed)r.data=next.data;p.error=null;}catch(e){p.error=e.message;p.changed=true;toast(e.message,true);}finally{
  p.promise=null;
  if(!p.changed&&!p.error&&pending.get(id)===p)pending.delete(id);
  saveStatus();
  if(!leaving)refreshBrief();
 }})();
 await p.promise;if(p.error)return false;return p.changed?save(id,leaving):true;
}
async function flush(leaving=false){
 // Suppress only the outgoing view. A failed write must leave the user on a
 // current patient page, including changes that succeeded in the same batch.
 const saved=(await Promise.all([...pending.keys()].map(id=>save(id,leaving)))).every(Boolean);
 if(leaving&&(!saved||pending.size)){refreshBrief();return false;}
 return saved;
}
async function reload(){
 if(!isLocal()){
  S.records=(await json('/records')).records;
  S.integrations=await json('/integrations');
  return;
 }
 // A fresh, detached decrypt. No HTTP-shaped JSON round trip or cross-session cache.
 const context=device.context(),state=await device.state(context);
 const integrations=await json('/integrations');
 device.assertContext(context);
 S.records=state.records;S.workspace=state.workspace;S.integrations=integrations;
}
function fields(data,names){return names.map(([key,label,hint])=>`<div class="field ${['hpi','course','results','communication','continuation','handoff','vitals','support','updates'].includes(key)?'wide large':''}"><label for="f-${data.id}-${key}">${tr(label)}</label><div class="hint">${esc(tr(hint))}</div><textarea dir="auto" id="f-${data.id}-${key}" data-record="${data.id}" data-path="fields.${key}">${esc(data.data.fields?.[key]||'')}</textarea></div>`).join('');}
function authScreen(initialized,error=''){closeNoteTools(false);
 $('#app').innerHTML=ui`<div class="auth"><div class="auth-art"><div class="brand"><img src="/icons/icon.svg" alt=""><div><strong>循记临床</strong><small>WARDNOTE</small></div></div><div class="auth-slogan"><div class="eyebrow">临床连续照护</div><h1>让每一次查房<br>接得上昨天。</h1><p>从初诊病史到住院管理，<br>留住关键信息，也留出思考空间。</p></div><svg class="folio" aria-hidden="true" viewBox="0 0 376 194" fill="none" stroke-linecap="round" stroke-linejoin="round">
 <path stroke="#5B9B8D" stroke-opacity=".48" stroke-dasharray="2 7" d="M2 47H369M2 145H369M72 6V185M304 6V185"/>
 <circle cx="184" cy="99" r="88" stroke="#73AA94" stroke-opacity=".34"/>
 <path fill="#225A50" stroke="#64988C" d="M101 38 238 8l32 145-137 30z"/>
 <path fill="#367263" stroke="#99C9AF" d="M126 26 263 16l11 149-137 10z"/>
 <path fill="#FBFCF2" d="M151 20h100l25 25v123H151z"/>
 <path fill="#ABCFB9" d="M251 20v25h25z"/>
 <path stroke="#84A999" stroke-width="3" d="M168 64h42M168 74h59M168 134h88M168 145h62"/>
 <path stroke="#287764" stroke-width="4" d="M171 40h12m-6-6v12"/>
 <path stroke="#97D1B3" stroke-width="2.4" d="M8 108h39l8-10 9 17 12-38 12 49 9-18h54m125 0h36l8-15 9 26 8-11h31"/>
 <path stroke="#1F685A" stroke-width="2.8" d="M151 108h32l8-9 8 15 11-30 11 39 9-15h46"/>
 <g fill="#F0C585"><circle cx="8" cy="108" r="3.5"/><circle cx="368" cy="108" r="3.5"/></g>
 <g stroke="#F0C585" stroke-width="2"><path d="M49 50h12m-6-6v12M294 166h12m-6-6v12"/></g>
</svg><div class="line-art">记录 · 核对 · 持续照护</div></div><div class="auth-form"><div class="auth-head"><span class="eyebrow">工作区</span>${languageButton()}</div><h2>${initialized?tr('账号登录'):tr('建立你的工作区')}</h2><div class="auth-meta"><p class="muted">V007 模板 · 本地评估版 ${VERSION}</p><p class="workspace-type">${isLocal()?tr('本机加密工作区'):tr('服务器工作区')}</p></div>${isLocal()?accountPicker():''}<form id="auth-form" data-initialized="${initialized}">${isLocal()?`<div class="field"><label for="username">${tr('账号')}</label><input id="username" name="username" autocomplete="username" required minlength="3" maxlength="64" value="${esc(device.username||'')}"></div>`:''}${!initialized&&!isLocal()?tr('<div class="field"><label for="clinician">记录者姓名</label><input id="clinician" name="clinician" autocomplete="name" required maxlength="100"></div>'):''}<div class="field"><label for="password">工作区密码</label><input id="password" name="password" type="password" autocomplete="${initialized?'current-password':'new-password'}" required minlength="12" maxlength="200"></div>${!initialized?tr('<div class="field"><label for="repeat">再次输入密码</label><input id="repeat" name="repeat" type="password" autocomplete="new-password" required minlength="12"></div><div class="notice">记录和音频加密保存在本机。请妥善保管密码并定期备份，遗失密码后无法恢复。</div>'):''}<p class="form-error">${esc(tr(error))}</p><button class="btn primary wide" type="submit">${initialized?tr('解锁并继续'):tr('建立工作区')}</button></form><div class="auth-secondary">${authExtras(initialized)}</div><div class="auth-help">${easyStartHTML({language,installAvailable:()=>!!installEvent})}${updateEntryHTML(tr)}${startGuide('auth-start-guide')}</div></div></div>`;
 bindEasyEntry();
 $('#auth-form').addEventListener('submit',async e=>{e.preventDefault();const f=new FormData(e.target),data=Object.fromEntries(f);if(!initialized&&data.password!==data.repeat){$('.form-error').textContent=tr('两次密码不一致');return;}const b=$('button[type=submit]',e.target);b.disabled=true;document.querySelectorAll('[data-action=offline-mode]').forEach(x=>x.disabled=true);try{if(isLocal()&&!initialized)await ready();const r=await json(initialized?'/login':'/setup','POST',data);S.csrf=r.csrf;S.workspace=r.workspace;await reload();render();}catch(e){$('.form-error').textContent=tr(e.message);}finally{b.disabled=false;document.querySelectorAll('[data-action=offline-mode]').forEach(x=>x.disabled=false);}});
}
const drawerQuery=window.matchMedia('(max-width: 940px)');
function toggleNavigation(show){
 const nav=$('#ward-navigation'),trigger=$('.mobile-menu');
 if(!nav||!trigger)return;
 const open=show&&drawerQuery.matches;
 nav.classList.toggle('open',open);
 trigger.setAttribute('aria-expanded',String(open));
 if(open)(nav.querySelector('.nav-item.active')||nav.querySelector('.nav-item'))?.focus({preventScroll:true});
 else if(drawerQuery.matches)trigger.focus({preventScroll:true});
}
drawerQuery.addEventListener('change',()=>{if($('.sidebar.open'))toggleNavigation(false);});
document.addEventListener('keydown',e=>{
 const nav=$('.sidebar.open');
 if(!nav||$('dialog[open]'))return;
 if(e.key==='Escape'){e.preventDefault();toggleNavigation(false);}
 if(e.key==='Tab'){
  const buttons=[...nav.querySelectorAll('button:not(:disabled)')],first=buttons[0],last=buttons.at(-1);
  if((e.shiftKey&&document.activeElement===first)||(!e.shiftKey&&document.activeElement===last)){
   e.preventDefault();(e.shiftKey?last:first).focus();
  }
 }
});
function shell(content){
 const nav=[['dashboard','home',tr('今日工作台')],['patients','people',tr('患者管理')],['data','data',tr('数据管理')],['settings','settings',tr('设置与帮助')]];
 const current=S.selected?tr('患者管理'):S.view==='learning'?tr('未关联的学习记录'):nav.find(n=>n[0]===S.view)?.[2];
 $('#app').innerHTML=ui`<div class="shell"><aside class="sidebar" id="ward-navigation"><div class="brand"><img src="/icons/icon.svg" alt=""><div><strong>循记临床</strong><small>WARDNOTE</small></div>${btn('close-nav','×','menu-close',`aria-label="${tr('关闭')}"`)}</div><div class="nav-label">工作区</div>${nav.map(([id,ic,label])=>`<button class="nav-item ${(S.selected?'patients':S.view)===id?'active':''}" data-action="nav" data-view="${id}" aria-current="${(S.selected?'patients':S.view)===id?'page':'false'}">${icon(ic)}${label}</button>`).join('')}<div class="sidebar-bottom"><strong>${esc(S.workspace.clinician)}</strong>${S.workspace.username&&S.workspace.username!==S.workspace.clinician?`<span class="account-name" dir="auto">${esc(S.workspace.username)}</span>`:''}单工作区 · 本地保存<br>V007 模板 / App ${VERSION} ${UI_REVISION}</div></aside><div class="nav-shade" data-action="close-nav" aria-hidden="true"></div><main class="main"><header class="topbar"><div class="topbar-left">${btn('menu',icon('menu'),'quiet small mobile-menu',tr('aria-label="打开导航" aria-expanded="false" aria-controls="ward-navigation"'))}${S.selected?ui`<div class="patient-context"><strong>${esc(record(S.selected).data.displayName)} · ${esc(record(S.selected).data.bed||tr('未填床位'))}</strong><small><span class="context-label">住院标识 </span>${esc(record(S.selected).data.caseId||tr('未填'))}</small></div>`:ui`<span class="mobile-wordmark" dir="ltr">WardNote</span><span class="trail"><span>工作区 &nbsp; / &nbsp; </span><strong>${esc(current)}</strong></span>`}</div><div class="topbar-right">${languageButton()}<div class="topbar-status"><span role="status" class="statusline save-state">已保存到工作区</span><small class="device-mode">${modeLabel()}</small></div><span class="pill">评估版</span>${btn('lock',tr('注销'),'quiet small')}</div></header><div class="content ${S.teaching?'teaching':''}">${content}<div class="footer-note">WARDNOTE · 把信息串成病程，把判断留给临床</div></div></main></div><div id="print-area" class="print-only"></div>`;
 saveStatus();renderPanels();bindEasyEntry();
}
const patientNotes=()=>ordered(related('note').filter(n=>!n.data.deletedAt));
function noteLabeler(notes){
 const numbers=noteOrdinals(notes),preferences=regionPreferences(),lang=locale();
 return n=>formatDate(n.data.date,lang,preferences)+(numbers.has(n.id)?' #'+formatQuantity(numbers.get(n.id),lang,preferences):'');
}
function patientCard(e,row){const d=e.data,{hasToday,reviewed}=row,tasks=row.tasks.length;const [label,color]=acuity[d.acuity]||acuity.unassessed;return ui`<button class="patient-card" data-patient-entry data-action="open-patient" data-id="${e.id}" data-search="${esc(`${d.displayName} ${d.bed} ${d.caseId}`.toLowerCase())}"><div class="card-top"><span class="bed">${esc(d.bed||tr('未分配床位'))} · ${esc(d.service||tr('未填科室'))}</span>${badge(d.discharged?tr('已出院'):label,d.discharged?'':color)}</div><div class="patient-name">${esc(d.displayName)}</div><div class="card-line"><span>${esc(d.caseId||tr('未填住院标识'))}</span><span>·</span><span>入院 ${dateValue(d.admitted)}</span>${d.demo?badge(tr('虚构演示')):''}</div><div class="card-bottom"><span>${hasToday?(reviewed?tr('✓ 今日记录已复核'):tr('○ 今日记录待复核')):tr('○ 今日尚无记录')}</span><span>${tasks} 项待办 &nbsp; ↗</span></div></button>`;}
function patientTable(patients,byId){
 const sorted=orderedPatients(patients);
 return ui`<div class="table-wrap census-wrap" tabindex="0" aria-label="当前管理患者总表"><table class="census" role="table"><thead role="rowgroup"><tr role="row">${['床位 / 患者','住院日','病情 / 当前问题','今日查房','未完成待办'].map(s=>`<th role="columnheader" scope="col">${tr(s)}</th>`).join('')}</tr></thead><tbody role="rowgroup">${sorted.map(e=>{const d=e.data,{last,hasToday,reviewed,tasks}=byId.get(e.id);return `<tr role="row" data-search="${esc(`${d.displayName} ${d.bed} ${d.caseId}`.toLowerCase())}"><td role="cell" class="census-id"><small class="bed-tag" dir="auto">${esc(d.bed||tr('未填床位'))}</small>${btn('open-patient',esc(d.displayName),'quiet patient-entry',`data-id="${e.id}" data-patient-entry`)}<small class="case-ref">${displayValue(d.caseId)}${d.demo?tr(' · 虚构演示'):''}</small></td>
 <td role="cell" class="census-day"><span class="row-key" aria-hidden="true">${tr('住院日')}</span><strong>${hospitalDay(d.admitted)||'—'}</strong><small>${dateValue(d.admitted)}</small></td>
 <td role="cell" class="census-state">${badge((acuity[d.acuity]||acuity.unassessed)[0],(acuity[d.acuity]||acuity.unassessed)[1])}<div class="census-problem" dir="auto">${esc(last?.data.problems?.filter(p=>p.title).map(p=>p.title).join('；')||'—')}</div></td>
 <td role="cell" class="census-round"><span class="row-key" aria-hidden="true">${tr('今日查房')}</span>${badge(!hasToday?tr('尚无记录'):reviewed?tr('已复核'):tr('待复核'),!hasToday?'':reviewed?'teal':'amber')}</td>
 <td role="cell" class="census-tasks"><span class="row-key" aria-hidden="true">${tr('未完成待办')}</span>${btn('open-patient',quantity(tasks.length),'quiet small',`data-id="${e.id}" data-tab="daily"`)}<small class="census-task" dir="auto">${esc(tasks[0]?.data.title||'')}</small></td></tr>`;}).join('')}</tbody></table></div>`;
}
function tasksPanel(inSheet=false,openOnly=false){
 const tasks=related('task').filter(t=>(!openOnly||!t.data.done)&&(inSheet||P.taskKind==='all'||(t.data.kind||'task')===P.taskKind)).sort((a,b)=>Number(a.data.done)-Number(b.data.done)||(a.data.due||'9999').localeCompare(b.data.due||'9999'));
 if(!inSheet)return ui`<div class="actions">${btn('new-task',tr('＋ 添加待办'),'small')}</div><div class="task-filters">${[['all',tr('全部')],['task',tr('待办')],['result',tr('待回报')]].map(([kind,label])=>btn('task-filter',label,`small ${P.taskKind===kind?'primary':'quiet'}`,`data-kind="${kind}"`)).join('')}</div><small>待跟进 / 已完成；回报情况直接记在下一步中。</small>${tasks.map(t=>ui`<article class="task-item ${t.data.done?'done':''}"><label><input type="checkbox" data-task="${t.id}" ${t.data.done?'checked':''} aria-label="完成 ${esc(t.data.title)}"><strong>${esc(t.data.title)}</strong></label><div class="task-meta">${t.data.kind==='result'?tr('待回报'):tr('待办')} · ${t.data.done?tr('已完成'):tr('待跟进')} · ${esc(t.data.owner||tr('未指定'))}</div><small>${(t.data.due?dateTimeValue(t.data.due):displayValue(tr('未填期限')))}</small>${t.data.next?`<p class="review-note">${esc(t.data.next)}</p>`:''}${t.data.outcome?`<p class="review-note"><strong>${tr('结果 / 完成依据')}</strong> ${esc(t.data.outcome)}</p>`:''}${taskProblemHTML(t,S.records)}${t.data.done&&t.data.completedAt?`<small>${tr('完成时间')} · ${time(t.data.completedAt)}</small>`:''}${btn('edit-task',tr('编辑'),'quiet small',`data-id="${t.id}"`)}</article>`).join('')||tr('<p class="muted">暂无待办。</p>')}`;
 return ui`<section id="daily-tasks" class="${inSheet?'sheet-block':'panel'}"><div class="panel-title"><h2>待办与待回报</h2>${btn('new-task',tr('＋ 添加待办'),'small')}</div>${!inSheet?`<div class="task-filters">${[['all',tr('全部')],['task',tr('待办')],['result',tr('待回报')]].map(([kind,label])=>btn('task-filter',label,`small ${P.taskKind===kind?'primary':'quiet'}`,`data-kind="${kind}"`)).join('')}</div><small>${tr('待跟进 / 已完成；回报情况直接记在下一步中。')}</small>`:''}<div class="table-wrap"><table class="tasks-table"><thead><tr><th>完成</th><th>待回报结果或待办事项</th><th>负责人</th><th>完成时限及下一步</th><th></th></tr></thead><tbody>${tasks.map(t=>ui`<tr class="${t.data.done?'done':''}"><td><input type="checkbox" data-task="${t.id}" ${t.data.done?'checked':''} aria-label="完成 ${esc(t.data.title)}"></td><td>${esc(t.data.title)}${taskProblemHTML(t,S.records)}<br><small>${t.data.kind==='result'?tr('待回报'):tr('待办')} · ${t.data.done?tr('已完成'):tr('待跟进')}</small></td><td>${esc(t.data.owner||tr('未指定'))}</td><td>${(t.data.due?dateTimeValue(t.data.due):displayValue(tr('未填期限')))}<br>${esc(t.data.next)}</td><td>${btn('edit-task',tr('编辑'),'quiet small',`data-id="${t.id}"`)}</td></tr>`).join('')||tr('<tr><td colspan="5">暂无待办。</td></tr>')}</tbody></table></div></section>`;
}
function trendTable(throughDate){
 const rows=selectedTrends(S.records,S.selected,throughDate),undated=undatedLabs(S.records,S.selected);
 return ui`<div class="table-wrap"><table class="trends-table"><thead><tr><th>指标及单位</th><th>较早结果</th><th>前次结果</th><th>最近结果</th></tr></thead><tbody>${rows.map(row=>`<tr><th>${esc(row.name)}<br><small>${displayValue(row.unit)}</small>${row.timeLabel?'<br><small>'+tr(row.timeLabel)+'</small>':''}</th>${[...Array(3-row.slots.length).fill(null),...row.slots].map(slot=>'<td>'+(slot?slot.map(r=>`<strong>${displayValue(r.data.value)}</strong><br><small>${dateTimeValue(r.data.sampledAt)}</small><br>${badge(r.data.verified?tr('原报告已核对'):tr('待核对'),r.data.verified?'':'amber')}`).join('<hr>'):'—')+'</td>').join('')}</tr>`).join('')||tr('<tr><td colspan="4">暂无检查结果</td></tr>')}</tbody></table></div>${undated.length?`<details class="fold undated-results"><summary>${tr('采样时间待核实')} · ${quantity(undated.length)}</summary><p class="review-note">${tr('时间不详的结果不参与日期趋势，核实后再补入。')}</p>${undated.map(r=>`<p dir="auto"><strong>${esc(r.data.name)}</strong> ${displayValue(r.data.value)} ${displayValue(r.data.unit)} ${btn('edit-lab',tr('修订'),'small quiet',`data-id="${r.id}"`)}</p>`).join('')}</details>`:''}`;
}
document.querySelector('#modal')?.addEventListener('close',event=>{if(!event.target.open)event.target.querySelectorAll('input[type=password]').forEach(field=>{field.value='';});});
const care=makeCare({S,device,language,tr,esc,btn,input,area,modal,select,download,create,json,put,render,record,time,dateLocal,toast,isLocal,sourcesChanged,bytes,android:false,team:staticCare?null:openTeam});
function dashboard(){
 const {patients,tasks,legacy,byId}=dashboardIndex(S.records,dateLocal());
 const active=patients.filter(r=>!r.data.discharged),shown=S.view==='patients'?patients:active;
 const reviews=pendingReviews(S.records);
 const taskItems=tasks.map(t=>`<div class="task-row"><div class="task-body"><strong>${esc(t.data.title)}</strong><div class="task-meta">${esc(byId.get(t.encounterId)?.patient.data.displayName)} · ${esc(t.data.owner||tr('未指定负责人'))} · ${(t.data.due?dateTimeValue(t.data.due):displayValue(tr('未填期限')))}</div></div>${btn('open-patient',tr('查看'),'small quiet',`data-id="${t.encounterId}" data-tab="daily"`)}</div>`);
 const reviewItems=reviews.map(r=>`<div class="task-row"><div class="task-body"><strong>${esc(byId.get(r.encounterId)?.patient.data.displayName)}</strong><div class="task-meta">${dateValue(r.data.date||r.data.to||'')} · ${r.type==='note'?tr('查房 / 初诊待复核'):r.type==='summary'?tr('阶段摘要待核对'):tr('核对意见待处理')}</div></div>${btn(r.type==='note'?'open-note':'open-patient',tr('查看'),'small quiet',`data-id="${r.type==='note'?r.id:r.encounterId}" data-tab="review"`)}</div>`);
 const queue=(items,empty)=>items.slice(0,4).join('')+(items.length>4?ui`<details class="fold"><summary>其余 ${items.length-4} 项</summary>${items.slice(4).join('')}</details>`:'')||`<p class="muted">${empty}</p>`;
 return ui`<div class="page-head"><div><h1>${S.view==='patients'?tr('患者管理'):tr('今日工作台')}</h1><p class="subtitle">${S.view==='patients'?tr('选择患者，接着上次的记录继续。'):tr('记录今日变化，追踪尚未完成的事。')}</p></div>${btn('new-patient',tr('＋ 新建患者'),'primary')}</div>${care.dash()}<div class="overview-line">${[['people','在院患者',active.length],['clock','未完成待办',tasks.length],['check','待核对',reviews.length]].map(([ic,label,num])=>`<div class="metric">${icon(ic)}<span>${tr(label)}</span><strong>${quantity(num)}</strong></div>`).join('')}</div><div class="section-head"><h2>${S.view==='patients'?tr('全部患者'):tr('当前管理患者总表')} <small> / ${shown.length}</small></h2><div class="patient-query">${icon('search')}<input type="search" class="search" id="patient-search"  aria-label="搜索姓名床号或住院标识" placeholder="搜索姓名、床号或住院标识"></div></div><p id="census-no-match" role="status" hidden>${tr('未找到匹配患者。')}</p>${shown.length?(S.view==='patients'?`<div class="patients">${shown.map(e=>patientCard(e,byId.get(e.id))).join('')}</div>`:patientTable(shown,byId)):ui`<div class="empty"><h2>${patients.length?tr('当前没有在院患者'):tr('从一份记录开始')}</h2><p>建立患者后，进入每日查房记录。</p><div class="actions">${btn('new-patient',tr('新建患者'),'primary')}${patients.length?btn('nav',tr('查看全部患者'),'','data-view="patients"'):btn('demo',tr('载入虚构演示病例'))}</div></div>`}<div class="two-col queues"><section class="panel compact"><div class="panel-title"><h2>未完成待办</h2>${badge(quantity(tasks.length))}</div>${queue(taskItems,tr('没有未完成事项。'))}</section><section class="panel compact"><div class="panel-title"><h2>待核对</h2>${badge(quantity(reviews.length))}</div>${queue(reviewItems,tr('当前没有待核对内容。'))}</section></div>${legacy.length?ui`<details class="fold"><summary>未关联的学习记录 · ${legacy.length} 条</summary><p class="muted">既有复盘仍保留，可按实际情况关联患者。</p>${btn('nav',tr('查看学习记录'),'small','data-view="learning"')}</details>`:''}`;
}

function patientNavigation(e){
 const patients=orderedPatients(S.records).filter(r=>!r.data.discharged),index=patients.findIndex(r=>r.id===e.id);
 const jump=(offset,label)=>{const target=index<0?null:patients[index+offset];return btn('open-patient',tr(label),'small',target?`data-id="${target.id}" data-tab="${S.tab}"`:'disabled');};
 return `<nav class="patient-navigation" aria-label="${tr('患者工作区')}"><div>${btn('back',tr('← 返回工作台'),'quiet small')}</div><div class="actions">${jump(-1,'上一位患者')}${btn('patient-list',tr('切换患者'),'small')}${jump(1,'下一位患者')}</div></nav>`;
}
function patientList(){
 const patients=orderedPatients(S.records).filter(r=>!r.data.discharged);
 modal(tr('当前管理患者总表'),`<p class="review-note">${tr('按床位顺序，仅显示在院患者。')}</p><input id="patient-switch-search" type="search" class="search" aria-label="${tr('搜索姓名床号或住院标识')}" placeholder="${tr('搜索姓名、床号或住院标识')}"><div class="patient-switch-list">${patients.map(r=>`<button type="button" class="btn patient-switch-entry" data-action="open-patient" data-id="${r.id}" data-tab="${S.tab}" data-switch-search="${esc([r.data.bed,r.data.displayName,r.data.caseId].join(' ').toLowerCase())}" ${r.id===S.selected?'aria-current="true"':''}><span><bdi>${esc(r.data.bed||tr('未填床位'))}</bdi> · <bdi>${esc(r.data.displayName)}</bdi><br><small><bdi>${esc(r.data.caseId||tr('未填住院标识'))}</bdi></small></span>${badge((acuity[r.data.acuity]||acuity.unassessed)[0],(acuity[r.data.acuity]||acuity.unassessed)[1])}</button>`).join('')}</div><p id="patient-switch-empty" ${patients.length?'hidden':''}>${tr('未找到匹配患者。')}</p>`,null);
 $('#patient-switch-search').focus();
}
function patientHeader(e){
 const d=e.data,section=['review','learning'].includes(S.tab)?S.tab:'clinical';
 const tasks=related('task').filter(t=>!t.data.done).length,reviews=pendingReviews(S.records,e.id).length;
 return ui`${patientNavigation(e)}<div class="patient-banner"><div class="identity-row"><div><h1>${esc(d.displayName)}</h1>${badge((acuity[d.acuity]||acuity.unassessed)[0],(acuity[d.acuity]||acuity.unassessed)[1])}${d.demo?badge(tr('虚构演示')):''}${d.discharged?badge(tr('已出院')):''}</div><details class="fold patient-tools"><summary>患者资料与导出</summary><div class="actions">${btn('edit-patient',tr('患者信息'),'small')}${btn('export',tr('导出 / 发送'),'small')}${btn('print',tr('打印'),'small')}</div></details></div><div class="identity-meta"><span class="bed-meta">床位<strong>${displayValue(d.bed||'—')}</strong></span><span>住院标识<strong>${displayValue(d.caseId||'—')}</strong></span><span>入院<strong>${dateValue(d.admitted)}</strong></span><span>住院日<strong>${hospitalDay(d.admitted,d.discharged)||'—'}</strong></span><span>科室<strong>${esc(d.service||'—')}</strong></span><span>出生日期<strong>${dateValue(d.dob||'—')}</strong></span></div><div class="safety-strip"><span>复苏医嘱：<strong>${esc(d.codeStatus||tr('未核实'))}</strong> ${d.codeVerified?tr('· 已核对'):tr('· 待核对')}</span><span>过敏：<strong>${esc(d.allergySummary||tr('未评估'))}</strong></span>${d.precautions?ui`<span>防护：${esc(d.precautions)}</span>`:''}</div>${renderBriefCard(S.records,e.id,briefFolds.get(e.id))}${memoSection()}${care.fold(e)}</div><div class="patient-sections"><nav class="tabs primary-tabs" aria-label="患者工作区">${[['clinical',tr('诊疗记录'),'daily'],['review',tr('核对与交接'),'review'],['learning',tr('决策复盘'),'learning']].map(([key,label,tab])=>`<button class="tab ${section===key?'active':''}" data-action="tab" data-tab="${tab}" aria-current="${section===key?'page':'false'}">${label}</button>`).join('')}</nav>${section==='clinical'?ui`<nav class="record-tabs" aria-label="诊疗记录分区">${[['initial',tr('初诊与背景')],['daily',tr('每日查房')],['timeline',tr('病程记录')],['results',tr('检查与化验')]].map(([tab,label])=>btn('tab',label,`small ${S.tab===tab?'primary':'quiet'}`,`data-tab="${tab}" aria-current="${S.tab===tab?'page':'false'}"`)).join('')}</nav>`:''}<div class="patient-followup">${btn('daily-tasks',ui`未完成待办 ${tasks}`,'quiet small')}${btn('tab',ui`待核对 ${reviews}`,'quiet small','data-tab="review"')}</div></div>`;
}

function preRoundPanel(n){
 const d=n.data.preRound||{};
 return '<details class="fold pre-round"><summary>'+tr('查房前信息核对')+'</summary><p class="review-note">'+tr('先处理急迫风险；按需核对来源，查房后追踪执行与复评。')+'</p><div class="checks">'+PRE_ROUND.map(([key,label])=>'<label><input type="checkbox" data-precheck="'+key+'" data-note="'+n.id+'" '+(d[key]?.checkedAt?'checked':'')+'>'+tr(label)+(d[key]?.checkedAt?' <small>'+time(d[key].checkedAt)+'</small>':'')+'</label>').join('')+'</div><div class="field"><label for="pre-round-notes">'+tr('来源时间与待核实事项')+'</label><textarea id="pre-round-notes" dir="auto" data-record="'+n.id+'" data-path="preRound.notes">'+esc(d.notes||'')+'</textarea></div></details>';
}
function noteEditor(){
 const notes=patientNotes().filter(r=>r.data.kind===S.tab),noteLabel=noteLabeler(notes);
 const n=notes.find(r=>r.id===S.noteId)||notes[0];if(n)S.noteId=n.id;
 const initial=S.tab==='initial';
 const backgroundPanel=()=>ui`<details class="fold background-section" data-encounter="${S.selected}"><summary>住院患者背景与持续照护需求</summary>${background()}</details>`;
 if(!n)return `<div class="empty"><h2>${initial?tr('开始初诊病史采集'):tr('开始今天的查房记录')}</h2>${btn('new-note',tr('＋ 新建记录'),'primary')}</div>${initial?backgroundPanel():taskShortcut()}`;
 const daily=n.data.kind==='daily',previous=initial?notes[notes.indexOf(n)+1]:undefined;
 const chosen=keys=>fields(n,keys.map(key=>SCHEMAS[n.data.kind].find(([k])=>k===key)).filter(Boolean));
 const group=(title,keys,cls='')=>`<section class="sheet-block ${cls}">${title?`<h3>${title}</h3>`:''}<div class="field-grid">${chosen(keys)}</div></section>`;
 const problemField=(p,i,key)=>{const label=PROBLEM_FIELDS.find(([k])=>k===key)[1];return `<div class="field ${['title','assessment','plan'].includes(key)?'wide':''}"><label for="p-${i}-${key}">${tr(label)}</label>${PROBLEM_HINTS[key]?`<small class="hint">${esc(tr(PROBLEM_HINTS[key]))}</small>`:''}${key==='title'?`<input dir="auto" id="p-${i}-${key}" data-record="${n.id}" data-path="problems.${i}.${key}" value="${esc(p[key])}">`:`<textarea dir="auto" id="p-${i}-${key}" data-record="${n.id}" data-path="problems.${i}.${key}">${esc(p[key])}</textarea>`}</div>`;};
 const problems=ui`<section class="sheet-block problem-section"><div class="panel-title"><h2>${daily?tr('评估与计划'):tr('评估与诊疗计划')}</h2>${btn('add-problem',tr('＋ 添加问题'),'small',`data-id="${n.id}"`)}</div>${daily?chosen(['goal']):''}<p class="hint">优先问题／现状／可能病因；支持与反对证据／不确定性。检查／治疗／预期反应／监测与复评；应变预案及待办注明负责人、时限和联系。稳定问题可简写。</p>${(n.data.problems||[]).map((p,i)=>ui`<div class="problem"><div class="problem-title"><span class="eyebrow">问题 ${i+1}</span>${btn('remove-problem',tr('移除此问题'),'quiet small',`data-id="${n.id}" data-index="${i}"`)}</div><div class="field-grid">${['title','assessment','plan','monitor','contingency'].map(k=>problemField(p,i,k)).join('')}</div><details class="fold" ${S.teaching?'open':''}><summary>依据与不确定性</summary><div class="field-grid">${['evidence','alternative'].map(k=>problemField(p,i,k)).join('')}</div></details></div>`).join('')||tr('<p class="muted">记录当前问题、判断及下一步。</p>')}${!daily?chosen(['communication']):''}</section>`;
 const initialSheet=()=>ui`<section class="panel paper-sheet" data-template="initial-history-v007"><div class="panel-title"><h2>初诊病史采集与查体</h2>${badge(n.data.review?tr('医生已复核'):tr('编辑中'),n.data.review?'teal':'amber',n.id)}</div>${group('', ['hpi'])}${group('', ['pmh','procedures'])}${group('', ['medications'])}${group('', ['allergies'])}${group('', ['family','social'])}${group('', ['contacts','source'])}</section><section class="panel paper-sheet"><h2>病史、查体与诊疗计划</h2>${group('', ['vitals'])}${group('', ['ros','exam'])}${group('', ['reproductive','function'])}${group('', ['vaccines','prevention'])}${group('', ['results'],'key-results')}${problems}<details class="fold"><summary>补充记录</summary>${chosen(['continuation'])}</details></section>${backgroundPanel()}`;
 const dailySheet=()=>ui`<section class="panel paper-sheet" data-template="inpatient-management-v007"><div class="panel-title"><h2>住院每日查房记录</h2>${badge(n.data.review?tr('医生已复核'):tr('编辑中'),n.data.review?'teal':'amber',n.id)}</div>${preRoundPanel(n)}${group('', ['course'])}${group('', ['vitals'])}<section class="sheet-block"><div class="panel-title"><h3>重点数据趋势</h3>${btn('tab',tr('查看全部检查'),'quiet small','data-tab="results"')}</div>${trendTable(n.data.date)}<details class="fold"><summary>关键结果与趋势补充</summary>${chosen(['results'])}</details></section>${group('', ['medications','exam'])}${problems}${group('', ['safety','discharge'])}${taskShortcut()}${group('', ['handoff'])}<details class="fold"><summary>沟通与补充记录</summary>${chosen(['communication','continuation'])}</details></section>`;
 return ui`<div class="editor-toolbar"><div class="actions"><select dir="ltr" id="note-select" aria-label="选择记录">${notes.map(r=>`<option value="${r.id}" ${r.id===n.id?'selected':''}>${esc(noteLabel(r))} · ${r.data.review?tr('已复核'):tr('草稿')}</option>`).join('')}</select>${btn('new-note',tr('＋ 新建'),'small primary')}</div><div class="actions">${btn('note-tools',tr('更多'),'quiet small',`data-id="${n.id}" aria-haspopup="dialog" aria-controls="note-tools-drawer" aria-expanded="false"`)}</div></div>${previous?ui`<details class="fold previous-note"><summary>上一条${daily?tr('查房'):tr('初诊')} · ${displayValue(noteLabel(previous))} · ${previous.data.review?tr('已复核'):tr('草稿')}</summary><p class="muted">供对照，不自动复制为今日记录。</p><div class="note-excerpt">${esc(previous.data.fields?.course||previous.data.fields?.hpi||tr('未填写病程描述'))}</div>${(previous.data.problems||[]).map(p=>ui`<p><strong>${esc(p.title)}</strong>：${esc(p.assessment)}<br>计划：${esc(p.plan)}</p>`).join('')}${btn('open-note',tr('查看完整记录'),'small',`data-id="${previous.id}"`)}</details>`:''}${daily?changesCard(S.records,S.selected,n.id):''}<div class="round-sheet">${daily?dailySheet():initialSheet()}<section class="review-finish"><div>${n.data.review?`<small>${esc(n.data.review.clinician)} · ${time(n.data.review.time)}</small>`:tr('<small>核对本次记录及后续计划。</small>')}</div>${btn('verify-note',tr('我已核对此记录'),'small',`data-id="${n.id}"`)}</section></div>`;
}
function labsPage(){
 const labs=related('lab').filter(r=>!r.data.deletedAt);
 const bases=new Set(labs.map(r=>sampleBasis(r.data)).filter(Boolean));
 // Keep each time basis together when no shared chronology can be inferred.
 const order=['未注明时区','已注明时区','仅有日期',''];
 labs.sort((a,b)=>order.indexOf(sampleBasis(a.data))-order.indexOf(sampleBasis(b.data))||labTimeOrder(a,b));
 const timeCell=r=>{
  const basis=sampleBasis(r.data);
  if(!basis)return badge(tr('采样时间待核实'),'amber');
  return dateTimeValue(r.data.sampledAt)+(bases.size>1||basis==='仅有日期'?'<br><small>'+tr(basis)+'</small>':'');
 };
 return ui`<section class="panel"><div class="panel-title"><h2>关键检查结果</h2>${btn('new-lab',tr('＋ 添加检查'),'small')}</div><p class="muted">记录原始值、单位与采样时间；趋势展示不代替原报告及危急值流程。</p><div class="table-wrap"><table><thead><tr><th>采样时间</th><th>项目</th><th>结果 / 单位</th><th>来源及核对</th><th></th></tr></thead><tbody>${labs.map(r=>`<tr><td>${timeCell(r)}</td><td><strong>${esc(r.data.name)}</strong></td><td>${displayValue(r.data.value)} ${displayValue(r.data.unit)}</td><td>${esc(r.data.source)}<br>${badge(r.data.verified&&labSampleTime(r.data)?tr('原报告已核对'):tr('待核对'),r.data.verified&&labSampleTime(r.data)?'teal':'amber')}</td><td>${btn('edit-lab',tr('修订'),'quiet small',`data-id="${r.id}"`)}</td></tr>`).join('')||tr('<tr><td colspan="5">暂无检查结果</td></tr>')}</tbody></table></div></section>`;}

function timeline(){
 const notes=patientNotes(),noteLabel=noteLabeler(notes);
 const memos=related().filter(r=>r.type==='memo'||r.type==='recording'&&(r.data.important||r.data.memo)).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
 return ui`<section class="panel"><h2>历次记录</h2>${notes.map(n=>`<div class="task-row"><div class="task-body"><strong>${displayValue(noteLabel(n))} · ${n.data.kind==='daily'?tr('查房'):tr('初诊')}</strong><p class="note-excerpt">${esc(n.data.fields?.course||n.data.fields?.hpi||tr('查看完整记录'))}</p><small>${n.data.review?tr('已复核'):tr('草稿')}</small></div>${btn('open-note',tr('查看'),'small',`data-id="${n.id}"`)}</div>`).join('')||tr('<p class="muted">暂无记录。</p>')}</section>${memos.length?`<section class="panel"><h2>${tr('重要备忘索引')}</h2>${memos.map(r=>`<div class="task-row"><div><strong>${esc(r.data.title)}</strong><br><small>${time(r.createdAt)}</small><p class="note-excerpt">${esc(r.data.text||r.data.memo)}</p></div>${btn('memo-locate',tr('查看来源'),'small',`data-id="${r.id}"`)}</div>`).join('')}</section>`:''}`;
}

document.addEventListener('toggle',event=>{
 const panel=event.target,id=panel.dataset?.sourceChanges;
 if(!id||!panel.isConnected||!panel.open)return;
 const r=record(id);
 if(r&&r.encounterId===S.selected&&['brief','summary'].includes(r.type))
  panel.querySelector('div').innerHTML=sourceChangesContent(r,S.records);
},true);
function refreshSummaryStates(){for(const el of $$('[data-summary-state]')){const r=record(el.dataset.summaryState);if(!r)continue;const stale=sourcesChanged(r,S.records);el.textContent=tr(stale?'来源已变化':r.data.review?'医生已复核':'待医生复核');const card=el.closest('.summary-card');
 const changes=card.querySelector('[data-source-changes]');
 if(stale&&!changes)card.querySelector('summary').insertAdjacentHTML('afterend',changeDisclosure(r));
 if(!stale&&changes)changes.remove();
 const oldReceipt=card.querySelector('.care-fold');if(oldReceipt&&r.data.format==='wardnote-sbar/1'){const open=oldReceipt.open;oldReceipt.outerHTML=care.receipts(r,stale);card.querySelector('.care-fold').open=open;}
 card.querySelector('[data-action=handoff-copy]')?.toggleAttribute('disabled',stale||!r.data.review);card.querySelector('[data-action=verify-summary]')?.toggleAttribute('disabled',stale);card.querySelector('[data-action=patient-review]')?.toggleAttribute('disabled',stale||!r.data.review);if(!r.data.review)card.querySelector('[data-summary-review]').textContent='';}}
function refreshBrief(){refreshSummaryStates();const changes=$('#round-changes');if(changes&&S.selected&&S.noteId)changes.outerHTML=changesCard(S.records,S.selected,S.noteId,changes.open);const card=$('#patient-brief');if(card&&S.selected)card.outerHTML=renderBriefCard(S.records,S.selected,briefFolds.get(S.selected));}
document.addEventListener('toggle',event=>{const key=event.target.dataset?.briefFold;if(key&&S.selected&&event.target.isConnected){const state=briefFolds.get(S.selected)||{};state[key]=event.target.open;briefFolds.set(S.selected,state);if(key==='memos'&&!event.target.open)event.target.querySelectorAll('audio').forEach(audio=>audio.pause());}},true);
async function generateBrief(){
 const encounterId=S.selected,old=currentBrief(S.records,encounterId),generation=viewGeneration;
 modal(tr(old?'重新生成摘要':'生成摘要'),'<p>'+tr('本地提取已有记录，生成后请逐项核对。')+'</p>'+(old?'<p class="notice">'+tr('重新生成将替换当前摘要，旧版本保留在修改历史中。')+'</p>':''),tr('生成待核对摘要'),async()=>{
  const r=await json('/briefs','POST',{encounterId,id:old?.id||null,version:old?.version,labelLanguage:language()});
  if(generation!==viewGeneration||S.selected!==encounterId)return;put(r);refreshBrief();
 });
}
function editPatientBrief(id){
 const r=record(id),generation=viewGeneration;if(!r||r.type!=='brief'||r.encounterId!==S.selected)throw new Error(tr('来源属于其他患者'));
 modal(tr('编辑摘要'),'<p class="review-note">'+tr('人工修改不回写来源；新增内容请核实。')+'</p>'+BRIEF_FIELDS.map(([key,label])=>area(key,tr(label),r.data.fields[key])).join(''),tr('保存'),async f=>{
  const next=await json('/records/'+r.id,'PUT',{version:r.version,data:{...r.data,fields:f}});if(generation!==viewGeneration||r.encounterId!==S.selected)return;put(next);refreshBrief();
 });
}
async function openBriefSource(id){
 const r=record(id);if(!belongsToSource(r,S.selected))throw new Error(tr('关联来源不可用'));$('#modal').close();
 if(r.type==='note'){S.noteId=id;S.tab=r.data.kind;render();}
 else if(r.type==='background'){S.tab='initial';S.noteId=null;render();const fold=$('.background-section');if(fold){fold.open=true;fold.scrollIntoView({block:'center'});}}
 else if(r.type==='task'){await openPanel('tasks');P.taskKind='all';renderPanels();const target=document.querySelector('#float-tasks [data-task="'+id+'"]');target?.scrollIntoView({block:'center'});target?.focus({preventScroll:true});}
 else if(r.type==='lab'){S.tab='results';render();await labForm(id);}
 else if(['memo','recording'].includes(r.type))openMemos(id);
 else if(r.type==='encounter')await patientForm(id);
}

function summaryPanel(){
 const summaries=related('summary').sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
 return ui`<section class="panel"><div class="panel-title"><h2>阶段摘要与共同核对</h2>${btn('summary',tr('生成阶段汇总'),'small')}</div>${summaries.map((s,i)=>{const stale=sourcesChanged(s,S.records),reviews=related('review').filter(r=>r.data.summaryId===s.id&&r.data.summaryVersion===s.version);return ui`<details class="summary-card fold" ${i===0?'open':''}><summary>${s.data.format==='wardnote-sbar/1'?tr('简版交接预览（SBAR）')+' · ':''}${dateValue(s.data.from||tr('入院'))} — ${dateValue(s.data.to)} · <span data-summary-state="${s.id}">${stale?tr('来源已变化'):s.data.review?tr('医生已复核'):tr('待医生复核')}</span></summary>${stale?changeDisclosure(s):''}<small>${tr('生成语言')}：${esc(languageName(s.data.language==='original'?s.data.labelLanguage:s.data.language))} · ${tr('生成时间')} ${time(s.data.generatedAt)}<span data-summary-review="${s.id}">${s.data.review?' · '+tr('上次核对')+' '+time(s.data.review.time)+' · '+esc(s.data.review.clinician):''}</span></small><textarea dir="${reportDirection(s.data)}" class="summary-text" aria-label="${tr(s.data.format==='wardnote-sbar/1'?'简版交接预览（SBAR）':'阶段病程摘要')}" data-record="${s.id}" data-path="text">${esc(s.data.text)}</textarea>${care.receipts(s,stale)}<div class="actions">${btn('verify-summary',tr('医生核对'),'small',`data-id="${s.id}" ${stale?'disabled':''}`)}${btn('patient-review',tr('医患共同核对'),'small',`data-id="${s.id}" ${!s.data.review||stale?'disabled':''}`)}${btn(s.data.format==='wardnote-sbar/1'?'handoff-sources':'sources',tr('查看来源'),'quiet small',`data-id="${s.id}"`)}${s.data.format==='wardnote-sbar/1'?btn('handoff-copy',tr('复制已核对交接'),'small',`data-id="${s.id}" ${!s.data.review||stale?'disabled':''}`)+btn('history',tr('修改历史'),'quiet small',`data-id="${s.id}"`):''}</div>${reviews.map(r=>ui`<div class="readback"><strong>${esc(r.data.participant)} · ${{confirmed:tr('已核对讨论内容'),corrections:tr('有修正 / 分歧'),unable:tr('未能参与'),declined:tr('选择不参与')}[r.data.status]}</strong><br>核对范围：${esc(r.data.scope)}<br>${esc(r.data.feedback||tr('无补充反馈'))}<br><small>${time(r.createdAt)}</small></div>`).join('')}</details>`;}).join('')||tr('<p class="muted">需要阶段回顾或交接时，再汇总已有资料。</p>')}</section>`;
}
function audioCard(r){const d=r.data;if(isLocal()&&d.audioMissing&&!d.localParts?.length)return `<article class="recording" id="memo-${esc(r.id)}"><h3>${esc(d.title)}</h3><p>${esc(textBackupNotice())}</p><p dir="auto">${esc(d.transcript||'')}</p></article>`;return `<article class="recording" id="memo-${r.id}"><div class="panel-title"><h3>${esc(d.title)}</h3><div>${d.important||d.parentId?badge(tr('重要原声'),'teal'):''} ${d.hold?badge(tr('暂停清理'),'amber'):''} ${d.deletedAt?badge(tr('已清理')):!d.finalized?badge(tr('上传未完成'),'amber'):badge(duration(d.duration))}</div></div>${isLocal()&&!d.deletedAt&&!d.localParts?.length?`<p class="muted">${tr('本机没有此录音，请联网后手动下载。')}</p>`:''}<small>${time(r.createdAt)} · ${bytes(d.bytes)} ${d.parentId?ui`· 原声片段 ${duration(d.start)}–${duration(d.end)}（WAV）`:''}</small>${d.deletedAt?tr('<div class="notice">原录音已清理，无法回听；已保存的病程记录和摘要不受影响。</div>'):`<audio controls preload="none" ${isLocal()?'':`src="/api/recordings/${r.id}/audio"`} aria-label="${esc(d.title)}"></audio>${isLocal()?btn('offline-audio',tr('播放本机原声'),'small',`data-id="${r.id}"`):''}${isLocal()&&!d.finalized&&d.localParts?.length?btn('offline-recover',tr('恢复已保存片段'),'small',`data-id="${r.id}"`):''}${d.recovered?`<small>${tr('中断恢复片段；时长估算，待回听核对。')}</small>`:''}`}<p>${esc(d.memo)}</p><div class="actions">${!d.deletedAt?`${btn('audio-meta',tr('标记与复核'),'small',`data-id="${r.id}"`)}${btn('transcribe',tr('识别此录音'),'small',`data-id="${r.id}" ${!S.integrations.transcribe||!d.finalized?'disabled':''}`)}${btn('clip',tr('保留重要片段'),'small',`data-id="${r.id}" ${!d.finalized?'disabled':''}`)}${btn('audio-download',tr('下载原声'),'quiet small',`data-id="${r.id}"`)}`:''}${!d.deletedAt?btn('transcript-apply',tr('核对并填入记录'),'quiet small',`data-id="${r.id}"`):''}${d.finalized&&!d.deletedAt?btn('voice-memo-review',tr('转为文字备忘'),'small',`data-id="${r.id}"`):''}${d.transcript?btn('transcript',tr('查看转写'),'quiet small',`data-id="${r.id}"`):''}</div></article>`;}
function background(){
 const r=related('background')[0];
 return ui`<section class="panel background-content"><div class="panel-title">${btn('teaching',S.teaching?tr('收起提示'):tr('显示提示'),'small quiet')}</div>${r?'':tr('<p class="muted background-status" role="status">正在载入背景资料…</p>')}<fieldset class="background-fields field-grid" ${r?'':'disabled'}>${fields(r||{id:'background-empty',data:{fields:{}}},SCHEMAS.background)}</fieldset></section>`;
}
async function loadBackground(section){
 const encounterId=section.dataset.encounter,csrf=S.csrf;
 if(!section.open||related('background',encounterId).length)return;
 let loading=backgroundLoads.get(encounterId);
 if(!loading){
  loading=json('/background','POST',{encounterId}).then(r=>{if(S.csrf===csrf)put(r);return r;}).finally(()=>backgroundLoads.delete(encounterId));
  backgroundLoads.set(encounterId,loading);
 }
 try{
  await loading;
  if(section.isConnected&&S.csrf===csrf&&S.selected===encounterId)section.querySelector('.background-content').outerHTML=background();
 }catch(error){
  if(section.isConnected){const status=section.querySelector('.background-status');if(status){status.textContent=tr('背景资料暂未载入，请收起后重新展开。');status.classList.add('error');}toast(error.message,true);}
 }
}
document.addEventListener('toggle',e=>{if(e.target.matches?.('.background-section'))void loadBackground(e.target);},true);

function handoffTasks(){
 const count=related('task').filter(t=>!t.data.done).length;
 return '<details class="panel fold handoff-tasks"><summary>'+tr('待办与待回报 · 未完成 {count} 项').replace('{count}',String(count))+'</summary><p class="review-note">'+tr('与查房待办共用记录；查看结果不代表已处理。')+'</p>'+tasksPanel(true,true)+'</details>';
}
function reviewPage(){
 const pending=pendingReviews(S.records,S.selected),disputes=pending.filter(r=>r.type==='review'),notes=pending.filter(r=>r.type==='note');
 const latest=dailyNotes(S.records,S.selected)[0];
 return ui`<section class="panel"><div class="panel-title"><h2>${tr('简版交接预览（SBAR）')}</h2>${btn('handoff-preview',tr('生成交接预览'),'small')}</div><p class="review-note">${tr('仅汇集已记录内容；请补充遗漏并核对，不代表已完成正式交接。')}</p></section>${handoffTasks()}${latest?ui`<section class="panel"><div class="panel-title"><h2>当前交接预案</h2><small>查房记录 · ${dateValue(latest.data.date)}</small></div><div class="field-grid">${fields(latest,SCHEMAS.daily.filter(([key])=>key==='handoff'))}</div><small>与该日查房记录共用内容。</small></section>`:''}${disputes.length?ui`<section class="panel"><h2>待处理的核对意见</h2>${disputes.map(r=>`<div class="task-row"><div class="task-body"><strong>${esc(r.data.scope)}</strong><p class="review-note">${esc(r.data.feedback)}</p></div>${btn('resolve-review',tr('记录处理结果'),'small',`data-id="${r.id}"`)}</div>`).join('')}</section>`:''}<section class="panel"><h2>待医生复核 · ${notes.length}</h2>${notes.map(n=>`<div class="task-row"><div class="task-body">${dateValue(n.data.date)} · ${n.data.kind==='daily'?tr('查房'):tr('初诊')}</div>${btn('open-note',tr('核对记录'),'small',`data-id="${n.id}"`)}</div>`).join('')||tr('<p class="muted">当前没有待复核的查房或初诊记录。</p>')}</section>${summaryPanel()}`;
}
function dataPage(){const audio=S.records.filter(r=>r.type==='recording'&&!r.data.deletedAt),n=audio.reduce((sum,r)=>sum+(r.data.bytes||0),0);return ui`<div class="page-head"><div><div class="eyebrow">资料管理</div><h1>数据管理</h1><p class="subtitle">到期只进入评估；重要原声与保留事项持续保护。</p></div>${btn('backup',tr('下载加密备份'))}</div>${care.dataHTML()}<div class="stats"><div class="stat"><div><small>原声音频本体</small><div class="number">${bytes(n)}</div></div>${icon('data')}</div><div class="stat"><div><small>保留录音</small><div class="number">${audio.length}</div></div>${icon('mic')}</div><div class="stat"><div><small>候选保留期</small><div class="number">${S.workspace.retentionDays} <small>天</small></div></div>${icon('clock')}</div><div class="stat"><div><small>清理方式</small><div class="number" style="">手动</div></div>${icon('check')}</div></div><div class="notice">候选期限属于评估配置，不代表院方已批准的保存政策。正式病历不参与此清理；加密备份内的旧录音需按独立备份制度管理。</div><section class="panel"><div class="panel-title"><h2>清理资格检查</h2>${btn('retention-check',tr('检查候选资料'),'primary')}</div><div id="retention-list"><p class="muted">系统检查保存期限、原声复核、继续回听需要、重要标记及已审核摘要的来源版本。</p></div></section><section class="panel"><div class="panel-title"><h2>最近操作记录</h2>${btn('audit',tr('查看审计记录'),'small')}</div><div id="audit-list"><p class="muted">包含创建、修改、复核、回听、导出及清理事件。</p></div></section>`;}
function projectNoticePanel(){const references=`<details class="fold project-sources"><summary>${esc(tr(PROJECT_NOTICE.sources))}</summary><ul class="reference-list">${PROJECT_REFERENCES.map(r=>`<li data-reference="${r.id}"><span>${esc(tr(r.label))}</span>${r.code?`<bdi class="reference-code" dir="ltr">${esc(r.code)}</bdi>`:''}<span class="reference-address" dir="ltr">${esc(r.url)}</span></li>`).join('')}</ul><p class="review-note">${esc(tr(PROJECT_NOTICE.edition))}</p></details>`;return projectIntroductionHTML(language(),{references,license:tr(PROJECT_NOTICE.license),boundary:tr(PROJECT_NOTICE.boundary)});}
function startGuide(id='start-guide'){return `<details class="panel fold start-guide" id="${id}"><summary>${esc(tr(START_GUIDE.title))}</summary><p class="start-lead">${esc(tr(START_GUIDE.lead))}</p>${['windows','browser','pwa','deployment','validation'].map(key=>`<section data-start-topic="${key}"><h3>${esc(tr(START_GUIDE[key+'Title']))}</h3><p>${esc(tr(START_GUIDE[key]))}</p>${key==='browser'?`<p><bdi class="local-address" dir="ltr">${esc(location.origin)}/</bdi></p>`:''}</section>`).join('')}<p class="review-note">${esc(tr(START_GUIDE.firstUse))}</p></details>`;}
function settingsPage(){return updateEntryHTML(tr)+networkPanel()+regionPanel()+ui`<div class="page-head"><div><div class="eyebrow">工作区设置</div><h1>设置与使用说明</h1><p class="subtitle">独立使用优先，外部连接可选。</p></div></div>${easyStartHTML({language,installAvailable:()=>!!installEvent,open:true})}${startGuide()}<div class="two-col"><section class="panel"><h2>服务连接</h2><div class="metric-line"><span>录音保存 / 回听</span>${badge(tr('可用'),'teal')}</div><div class="metric-line"><span>语音识别服务</span>${badge(S.integrations.transcribe?tr('已配置'):tr('未配置'),S.integrations.transcribe?'teal':'amber')}</div><p class="review-note">${esc(S.integrations.transcribeHost||tr('需在服务器配置医院允许使用的识别服务。默认不启用浏览器云端识别。'))}</p><div class="metric-line"><span>文本模型服务</span>${badge(S.integrations.model?.enabled?tr('已配置'):tr('未启用'),S.integrations.model?.enabled?'teal':'amber')}</div><p class="review-note">${esc(S.integrations.model?.enabled?`${S.integrations.model.provider} · ${S.integrations.model.host} · ${S.integrations.model.model}`:tr('预留 OpenAI、DeepSeek、豆包、千问及院内兼容接口，默认关闭。'))}</p><div class="metric-line"><span>医院数据接收接口</span>${badge(S.integrations.export?tr('已配置'):tr('未配置'),S.integrations.export?'teal':'amber')}</div><p class="review-note">${esc(S.integrations.exportHost||tr('可导出 JSON / 检验 CSV / 邮件草稿。正式接口需配置接收地址与凭据。'))}</p><p class="muted">配置说明见交付目录 docs 中的部署与接口文档。</p></section><section class="panel"><h2>保留期限</h2><p class="review-note">每周核查，普通录音默认 14 天后评估；没有自动删除任务。</p><form id="policy-form"><div class="field"><label for="retention-days">到期评估天数</label><input id="retention-days" name="days" type="number" min="7" max="365" value="${S.workspace.retentionDays}"></div><button class="btn" type="submit">保存评估参数</button></form><div class="divider"></div><h3>电脑与手机</h3><p class="review-note">电脑可访问本机服务；手机首次准备需要可信 HTTPS。本机工作区准备完成后，可脱机读写已下载资料及新建记录。</p></section></div><section class="panel"><h2>首版使用边界</h2><ul class="help-list"><li>本工具聚焦便携查房记录与连续追踪，文字记录为主，语音按需使用；不承担医嘱开立、收费或完整电子病历管理。</li><li>本版本为单工作区评估版；多用户权限、医院身份认证和正式电子签章尚未接入。</li><li>本地归类保留原文；模型整理或翻译需主动提交，候选内容经核对后才填入记录。</li><li>录音前确认当前患者及告知授权；手机锁屏或切到后台可能中断录音。</li><li>本机脱机工作区保存文字及录音；服务器工作区仍需连接服务。关闭页面前须确认本机保存成功。</li><li>转写、外部发送均由使用者主动触发；单次住院导出不包含音频文件。</li><li>密码遗失无法解密数据。加密备份需保管好，并在独立目录验证恢复。</li></ul></section>${projectNoticePanel()}`;}
function learning(){
 const list=(S.selected?related('reflection'):S.records.filter(r=>r.type==='reflection'&&!r.encounterId)).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
 return ui`${!S.selected?btn('back',tr('← 返回工作台'),'quiet small'):''}<div class="page-head"><div><h2>${S.selected?tr('本次住院的决策复盘'):tr('未关联的学习记录')}</h2><p class="subtitle">按需回顾一个判断，记录依据、担忧与后续结果。</p></div><div class="actions">${btn('teaching',S.teaching?tr('收起带教提示'):tr('展开带教提示'),'small quiet')}${S.selected?btn('new-reflection',tr('＋ 添加复盘'),'small'):''}</div></div><p class="muted">复盘仅作学习，不纳入临床导出或交接摘要。需执行的事项请记入查房记录或待办。</p>${list.map(r=>`<details class="panel fold reflection-card" open><summary>${esc(r.data.title)} · ${dateValue(r.data.date)}</summary>${!S.selected?btn('link-reflection',tr('关联到患者'),'small',`data-id="${r.id}"`):''}${`<div class="field"><label for="reflection-${r.id}-reviewDate">${tr('复盘日期（可选）')}</label><input type="date" id="reflection-${r.id}-reviewDate" data-record="${r.id}" data-path="reviewDate" value="${esc(r.data.reviewDate||'')}"></div>`}${REFLECTION_FIELDS.map(([k,label,hint])=>`<div class="field"><label for="reflection-${r.id}-${k}">${tr(label)}</label><small class="hint">${esc(tr(hint))}</small><textarea dir="auto" id="reflection-${r.id}-${k}" data-record="${r.id}" data-path="${k}">${esc(r.data[k])}</textarea></div>`).join('')}</details>`).join('')||tr('<div class="empty">暂无复盘，需要时再记录。</div>')}`;
}
function render(){closeNoteTools(false);if(S.selected){const e=record(S.selected);if(!e){S.selected=null;return render();}shell(patientHeader(e)+(['daily','initial'].includes(S.tab)?noteEditor():S.tab==='timeline'?timeline():S.tab==='results'?labsPage():S.tab==='review'?reviewPage():S.tab==='learning'?learning():background()));}else shell(S.view==='data'?dataPage():S.view==='settings'?settingsPage():S.view==='learning'?learning():dashboard());}

// The drawer contains record actions only; voice remains in the patient tool rail.
function closeNoteTools(restoreFocus=true){
 const drawer=$('#note-tools-drawer');if(!drawer)return;
 const opener=drawer.opener;
 drawer.close();drawer.remove();
 if(opener?.isConnected){opener.setAttribute('aria-expanded','false');if(restoreFocus&&!opener.disabled)opener.focus({preventScroll:true});}
}
function openNoteTools(opener){
 const n=record(opener.dataset.id),patient=record(S.selected);
 if(!patient||n?.type!=='note'||n.encounterId!==S.selected||n.id!==S.noteId)return;
 closeNoteTools(false);
 const drawer=document.createElement('dialog');drawer.id='note-tools-drawer';drawer.className='note-tools-drawer';drawer.setAttribute('aria-labelledby','note-tools-title');drawer.opener=opener;
 drawer.innerHTML='<div class="note-tools-head"><div><h2 id="note-tools-title">'+tr('更多')+'</h2><p dir="auto">'+esc(patient.data.displayName)+' · '+dateValue(n.data.date)+' · '+tr(n.data.kind==='daily'?'查房':'初诊')+'</p></div>'+btn('close-note-tools','×','quiet small',tr('aria-label="关闭"'))+'</div><div class="note-tools-actions">'+btn('teaching',S.teaching?tr('收起带教提示'):tr('展开带教提示'),'quiet')+btn('retry-save',tr('重试保存'),'quiet')+btn('draft-export',tr('保存草稿副本'),'quiet')+btn('history',tr('修改历史'),'quiet','data-id="'+n.id+'"')+'</div>';
 drawer.addEventListener('cancel',event=>{event.preventDefault();closeNoteTools();});
 let backdropStart=false;
 const outside=event=>{const r=drawer.getBoundingClientRect();return event.target===drawer&&(event.clientX<r.left||event.clientX>r.right||event.clientY<r.top||event.clientY>r.bottom);};
 drawer.addEventListener('pointerdown',event=>{backdropStart=outside(event);});
 drawer.addEventListener('click',event=>{if(backdropStart&&outside(event))closeNoteTools();backdropStart=false;});
 document.body.append(drawer);opener.setAttribute('aria-expanded','true');drawer.showModal();
}

function modal(title,content,submit,onSubmit){closeNoteTools();const generation=viewGeneration;const d=$('#modal');d.innerHTML=`<form id="modal-form"><div class="modal-head"><h2>${esc(title)}</h2>${btn('close-modal','×','quiet small',tr('aria-label="关闭"'))}</div><div class="modal-body">${content}<p class="form-error"></p></div><div class="modal-foot">${btn('close-modal',tr('取消'))}${submit?`<button type="submit" class="btn primary">${esc(submit)}</button>`:''}</div></form>`;d.showModal();if(onSubmit)$('#modal-form').addEventListener('submit',async e=>{e.preventDefault();const b=$('button[type=submit]',d);b.disabled=true;updateActions++;try{await onSubmit(Object.fromEntries(new FormData(e.target)),e.target);if(generation===viewGeneration&&d.open&&$('#modal-form')===e.target)d.close();}catch(error){if(generation===viewGeneration&&$('#modal-form')===e.target&&$('.form-error',d))$('.form-error',d).textContent=tr(error.message);}finally{updateActions--;b.disabled=false;document.querySelectorAll('[data-action=offline-mode]').forEach(x=>x.disabled=false);}});}
function input(name,label,value='',type='text',required=false){return `<div class="field"><label for="m-${name}">${esc(label)}</label><input dir="auto" id="m-${name}" name="${name}" type="${type}" ${type==='number'?'step="any"':''} value="${esc(value)}" ${required?'required':''}></div>`;}
function area(name,label,value='',hint=''){return `<div class="field"><label for="m-${name}">${esc(label)}</label>${hint?`<small class="muted" id="m-${name}-hint">${esc(hint)}</small>`:''}<textarea dir="auto" id="m-${name}" name="${name}"${hint?` aria-describedby="m-${name}-hint"`:''}>${esc(value)}</textarea></div>`;}
function select(name,label,options,value){return `<div class="field"><label for="m-${name}">${tr(label)}</label><select id="m-${name}" name="${name}">${options.map(([v,l])=>`<option value="${v}" ${v===value?'selected':''}>${l}</option>`).join('')}</select></div>`;}
function check(name,label,value=false){return `<label><input type="checkbox" name="${name}" ${value?'checked':''}>${tr(label)}</label>`;}
function utf8base64(text){const b=new TextEncoder().encode(text);let s='';for(let i=0;i<b.length;i+=32768)s+=String.fromCharCode(...b.subarray(i,i+32768));return btoa(s);}
function download(data,name,type='application/json'){if(navigator.userAgent.includes('WardNoteConnect/')){if(!window.WardNoteSecureSave?.save||!/[.](wnx|wnmanifest|wnpart)$/.test(name))throw Error(tr('此部署未提供联网服务；已保存的本机资料不受影响。'));return window.WardNoteSecureSave.save(data,name);}const u=URL.createObjectURL(data instanceof Blob?data:new Blob([data],{type}));const a=document.createElement('a');a.href=u;a.download=name;a.click();setTimeout(()=>URL.revokeObjectURL(u),10000);}
async function patientForm(id){const r=id?record(id):null,d=r?.data||{admitted:dateLocal(),acuity:'unassessed'};modal(r?tr('更新患者信息'):tr('新建患者'),`<div class="field-grid">${input('displayName',tr('姓名 / 研究代号'),d.displayName,'text',true)}${input('caseId',tr('本次住院 / 就诊标识'),d.caseId)}${input('dob',tr('出生日期'),d.dob,'date')}${input('admitted',tr('入院 / 就诊日期'),d.admitted,'date',true)}${input('bed',tr('床位'),d.bed)}${input('service',tr('科室 / 团队'),d.service)}${select('acuity',tr('病情状态'),[['unassessed',careText('unknown',language())],['stable',tr('稳定')],['serious',tr('病重')],['critical',tr('病危')],...(['watch','urgent'].includes(d.acuity)?[[d.acuity,tr('旧状态待确认')]]:[])],d.acuity)}${input('discharged',tr('出院日期（在院留空）'),d.discharged,'date')}</div><p id="discharge-followup" class="notice" role="status" aria-live="polite" hidden></p>${input('codeStatus',tr('复苏医嘱状态 / Code status'),d.codeStatus)}<div class="checks">${check('codeVerified',tr('已核对当前正式医嘱'),d.codeVerified)}</div>${input('allergySummary',tr('重要过敏 / 反应'),d.allergySummary)}${input('precautions',tr('隔离 / 防护及原因'),d.precautions)}${care.linkFields(d,r)}`,r?tr('保存更新'):tr('建立患者'),async(f)=>{const data=care.patientData(d,f,r);const saved=r?put(await json(`/records/${id}`,'PUT',{version:r.version,data})):await create('encounter','',data);S.selected=saved.id;S.view='patients';S.tab='daily';S.noteId=null;render();});
 const date=$('#m-discharged'),notice=$('#discharge-followup');
 date.setAttribute('aria-describedby','discharge-followup');
 const updateReminder=()=>{const count=S.records.filter(x=>x.encounterId===r?.id&&x.type==='task'&&!x.data.done&&!x.data.deletedAt).length;notice.hidden=!date.value||!count;notice.textContent=count?tr('未完成待办')+' · '+count+'。'+tr('请在待办中注明出院后的跟进负责人、联系方式及期限；可继续保存，事项不会自动完成。'):'';};
 date.addEventListener('input',updateReminder);updateReminder();
}
async function newNote(){modal(tr('新建记录'),input('date',tr('记录日期'),dateLocal(),'date',true),tr('建立'),async f=>{const n=await create('note',S.selected,{...blankNote(S.tab),date:f.date});S.noteId=n.id;render();});}
async function labForm(id){
 const r=record(id),d=r?.data||{},original=labSampleTime(d),dateOnly=/^\d{4}-\d{2}-\d{2}$/.test(original),editableTime=original.replace(/(?:Z|[+-]\d{2}:\d{2})$/,'').replace(' ','T');let initialInput=editableTime;
 modal(r?tr('修订检查结果'):tr('添加关键检查'),`<div class="field-grid">${input('name',tr('检验 / 检查项目'),d.name,'text',true)}${input('sampledAt',tr('采样 / 检查时间'),editableTime,dateOnly?'date':'datetime-local',!d.sampleTimeUnknown)}${input('value',tr('原始结果'),d.value,'text',true)}${input('unit',tr('单位（无量纲填“无”）'),d.unit,'text',true)}</div><div class="checks">${check('sampleTimeUnknown',tr('采样 / 检查时间不详，稍后核实'),d.sampleTimeUnknown)}</div><p class="review-note">${tr('请按原报告填写；不自动推定日期或时间。')}</p>${input('source',tr('原报告来源 / 报告标识'),d.source,'text',true)}${input('reference',tr('参考范围 / 备注'),d.reference)}<div class="checks">${check('verified',tr('已对照原报告核对数值、单位和时间'),d.verified)}</div>`,tr('保存'),async f=>{const unknown=!!f.sampleTimeUnknown,sampledAt=unknown?'':f.sampledAt===initialInput&&original?original:f.sampledAt||'';const data={...d,...f,sampledAt,sampleTimeUnknown:unknown,date:sampledAt.slice(0,10),verified:!!f.verified&&!unknown};r?put(await json(`/records/${r.id}`,'PUT',{version:r.version,data})):await create('lab',S.selected,data);render();});
 const form=$('#modal-form'),unknown=$('[name=sampleTimeUnknown]',form),sample=$('[name=sampledAt]',form),verified=$('[name=verified]',form);initialInput=sample.value;
 const sync=()=>{sample.required=!unknown.checked;sample.disabled=unknown.checked;verified.disabled=unknown.checked;if(unknown.checked)verified.checked=false;};unknown.addEventListener('change',sync);sync();
}
async function taskForm(id){
 const r=record(id),d=r?.data||{},encounterId=S.selected;
 if(r&&r.encounterId!==encounterId)throw new Error(tr('来源属于其他患者'));
 const noteLabel=noteLabeler(patientNotes());
 const choices=taskProblemChoices(S.records,encounterId).map(({note,index})=>captureProblemReference(S.records,encounterId,note.id,index));
 const options=[['',tr('不关联')],...(d.problemRef?[['keep',tr('保留现有关联')]]:[]),...choices.map((ref,index)=>['select-'+index,esc(noteLabel(record(ref.noteId))+' · '+tr(record(ref.noteId).data.kind==='daily'?'查房':'初诊')+' · '+ref.problem.title+' · '+tr('来源版本')+' '+ref.sourceVersion)])];
 const relation=`<details class="fold task-link-picker"><summary>${tr('关联临床问题（选填）')}</summary><p class="review-note">${tr('手动选择对应问题；不按名称自动匹配。')}</p>${select('problemLink',tr('关联问题'),options,d.problemRef?'keep':'')}${r?taskProblemHTML(r,S.records):''}</details>`;
 modal(r?tr('更新待办'):tr('添加待办'),select('kind',tr('事项类型'),[['task',tr('待办')],['result',tr('待回报')]],d.kind||'task')+input('title',tr('待回报结果 / 行动'),d.title,'text',true)+input('owner',tr('负责人'),d.owner||S.workspace.clinician)+input('due',tr('到期时间'),d.due,'datetime-local')+area('next',tr('下一步 / 联系方式'),d.next,tr('危急结果：通知对象与时间 → 已采取行动 → 复评时间；按本院流程处理。')+' '+tr('按需注明负责／上级医师、联系条件及接收方确认。'))+area('outcome',tr('结果 / 完成依据'),d.outcome)+relation,tr('保存'),async f=>{
  if(S.selected!==encounterId)throw new Error(tr('来源属于其他患者'));
  const {problemLink,...fields}=f,data={...d,...fields,done:!!d.done};
  if(problemLink==='keep'&&d.problemRef)data.problemRef=d.problemRef;
  else if(problemLink==='')delete data.problemRef;
  else {
   const selected=/^select-(\d+)$/.exec(problemLink||''),ref=selected&&choices[Number(selected[1])];
   if(!ref)throw new Error(tr('关联来源已变化，请重新选择问题。'));
   const fresh=(await json('/records')).records;
   if(S.selected!==encounterId||problemReferenceState({type:'task',encounterId,data:{problemRef:ref}},fresh,encounterId).state!=='current')throw new Error(tr('关联来源已变化，请重新选择问题。'));
   data.problemRef=ref;
  }
  r?put(await json(`/records/${id}`,'PUT',{version:r.version,data})):await create('task',encounterId,data);render();
 });
}
async function summaryForm(){const e=record(S.selected);modal(tr('生成阶段病程汇总'),ui`<p class="review-note">仅汇集本次住院中已有的记录、检验、待办与备忘；生成后仍需核对完整性及临床意义。</p><p class="muted">${tr('不受上述日期范围限制；交接时请核对当前状态。').replace(/^/,tr('【当前未完成事项快照】')+' ')}</p><div class="field-grid">${input('from',tr('开始日期'),e.data.admitted,'date',true)}${input('to',tr('结束日期'),dateLocal(),'date',true)}</div>${select('language',tr('报告语言'),reportLanguages(),'original')}<p class="muted">指定语言将内容提交到已配置文本模型，生成后仍需核对。原文汇总在本地完成。</p>`,tr('生成待核对摘要'),async f=>{put(await json('/summaries','POST',{encounterId:S.selected,...f,labelLanguage:language(),confirmed:f.language!=='original'}));render();});}
async function patientReview(id){const s=record(id);modal(tr('医患共同核对'),ui`<div class="notice">核对患者经历、意愿和对计划的理解；专业检查与诊断由医生核验。</div>${input('participant',tr('参与者及身份'),'','text',true)}${select('status',tr('参与情况'),[['confirmed',tr('已核对讨论的内容')],['corrections',tr('有修正意见或分歧')],['unable',tr('未能参与')],['declined',tr('选择不参与')]],'confirmed')}${area('scope',tr('本次实际核对的内容 / 未参与原因'))}${area('feedback',tr('复述的计划、补充与分歧'))}`,tr('记录本次核对'),async f=>{await create('review',S.selected,{...f,summaryId:s.id,summaryVersion:s.version});render();});}
async function classifyDialog(text='',sourceId=null){const d=await ensureDraft();if(text||sourceId){d.data.text=text;d.data.proposals=[];d.data.candidateSource=null;d.data.sourceId=sourceId;d.data.sourceVersion=sourceId?record(sourceId)?.version:null;d.data.noteId=S.noteId||'';d.data.targetDate=dateLocal();d.data.dayChoice=null;}schedule(d.id);await save(d.id);await openPanel('voice');}
async function startRecording(memo=false){if(S.capture)throw new Error(tr('已有录音正在进行'));if(!navigator.mediaDevices?.getUserMedia||!window.MediaRecorder)throw new Error(tr('当前浏览器不支持录音，或未使用 HTTPS / 本机安全地址。可以导入录音文件。'));const e=record(S.selected);
 modal(tr('确认当前患者并开始录音'),ui`<h3>${esc(e.data.displayName)} · ${esc(e.data.bed||tr('未填床位'))}</h3><p class="muted">住院标识：${esc(e.data.caseId||tr('未填'))}</p>${input('title',tr('录音标题'),memo?`${dateLocal()} ${tr('备忘')}`:ui`${dateLocal()} 查房`)}${area('consent',tr('录音安排补充说明（选填）'))}<div class="checks">${check('confirmed',tr('已确认当前患者和本次录音安排'))}</div><div class="notice">录音过程中保持页面前台及屏幕开启；切换患者前须结束录音。</div>${memo?`<p class="muted">${tr('脱机可录音；转文字需联网并配置语音识别服务。')}</p>`:''}`,tr('开始录音'),async(f,form)=>{if(!f.confirmed)throw new Error(tr('请勾选确认当前患者和录音安排'));const generation=viewGeneration,token=++recordingStart;const current=()=>token===recordingStart&&generation===viewGeneration&&e.id===S.selected&&form.isConnected&&$('#modal').open&&$('#modal-form')===form;if(isLocal()){const capacity=await checkCaptureStorage();if(!current())throw new Error(tr('工作区已锁定，请重新登录'));if(capacity.level==='critical')throw new Error(tr(capacity.message));if(capacity.message)toast(tr(capacity.message));}let stream;try{stream=await navigator.mediaDevices.getUserMedia({audio:{channelCount:1,echoCancellation:true},video:false});}catch(error){throw new Error(tr(error.name==='NotAllowedError'?'麦克风未获授权，请在浏览器站点设置中允许后重试。':error.name==='NotFoundError'?'未找到麦克风，请连接设备后重试。':'无法启用麦克风，请检查设备占用及浏览器权限。'));}let rec;try{
  if(!current())throw new Error(tr('工作区已锁定，请重新登录'));
  const mime=['audio/webm;codecs=opus','audio/mp4','audio/ogg;codecs=opus'].find(m=>MediaRecorder.isTypeSupported(m));
  const media=new MediaRecorder(stream,{...(mime?{mimeType:mime}:{}),audioBitsPerSecond:64000});
  rec=await json('/recordings','POST',{encounterId:e.id,mime:media.mimeType,title:f.title,consent:f.consent.trim()||tr('已确认当前患者和本次录音安排'),date:dateLocal()});
  if(!current())throw new Error(tr('工作区已锁定，请重新登录'));
  put(rec);const c={id:rec.id,memo,media,stream,start:Date.now(),queue:[],next:0,uploading:false,stopped:false,error:null,uploaded:0,patient:e.data.displayName};S.capture=c;
  media.addEventListener('dataavailable',event=>{if(!c.cancelled&&event.data.size){for(let offset=0;offset<event.data.size;offset+=1024*1024)c.queue.push({index:c.next++,blob:event.data.slice(offset,offset+1024*1024)});drain(c);}});
  media.addEventListener('stop',()=>{c.stopCapacity?.();c.stopped=true;c.duration=(Date.now()-c.start)/1000;stream.getTracks().forEach(t=>t.stop());finishCapture(c);});
  media.addEventListener('error',()=>{if(c.cancelled)return;c.error=tr('录音设备中断。请停止并检查已保存部分。');captureUI();});
  media.start(isLocal()?2000:10000);if(isLocal())c.stopCapacity=watchCaptureStorage({active:()=>S.capture===c&&!c.cancelled&&!c.stopped,onCritical:state=>{c.capacityMessage=state.message;toast(tr(state.message),true);if(c.media.state!=='inactive')c.media.stop();},onNotice:state=>toast(tr(state.message))});c.tick=setInterval(captureUI,1000);try{c.wake=await navigator.wakeLock?.request('screen');if(c.cancelled)await c.wake?.release();}catch{}captureUI();
 }catch(error){const c=S.capture;if(c&&c.id===rec?.id){c.cancelled=true;c.stopCapacity?.();clearInterval(c.tick);c.wake?.release().catch(()=>{});S.capture=null;captureUI();}stream.getTracks().forEach(t=>t.stop());throw error;}});
}
function clearSessionView(){briefFolds.clear();closeNoteTools(false);
 viewGeneration++;recordingStart++;
 for(const p of pending.values())clearTimeout(p.timer);
 const c=S.capture;if(c){c.cancelled=true;c.queue=[];c.stopCapacity?.();clearInterval(c.tick);if(c.media.state!=='inactive')c.media.stop();c.stream.getTracks().forEach(t=>t.stop());c.wake?.release().catch(()=>{});S.capture=null;}captureUI();
 const dialog=$('#modal');if(dialog.open)dialog.close();dialog.replaceChildren();
 clearTimeout(timerToast);$('#toast').textContent='';$('#toast').className='';
}
function captureUI(){const c=S.capture,bar=$('#capture-bar');if(!c){bar.hidden=true;bar.replaceChildren();return;}bar.hidden=false;bar.innerHTML=`<div><span class="rec-dot">●</span> ${esc(c.patient)} · ${c.stopped?tr('保存录音中'):c.media.state==='paused'?tr('已暂停'):tr('录音中')} <strong>${duration(c.stopped?c.duration:(Date.now()-c.start)/1000)}</strong> <small>${c.error?esc(tr(c.error)):ui`${c.uploaded} 段已保存`}</small></div><div class="actions">${c.error?btn('retry-audio',tr('重试上传'),'small'):''}${!c.stopped?btn('stop-record',tr('结束并保存'),'small'):''}</div>`;}
async function drain(c){if(c.cancelled||c.uploading||c.error)return;c.uploading=true;try{while(c.queue.length&&!c.cancelled){const item=c.queue[0];await api(`/recordings/${c.id}/chunks/${item.index}`,'PUT',item.blob,true);if(c.cancelled)return;c.queue.shift();c.uploaded++;}}catch(e){if(c.cancelled)return;c.error=e.message;if(c.media.state==='recording')c.media.pause();toast(tr(isLocal()?'本机保存失败，录音已暂停。请检查空间并重试。':'上传中断，录音已暂停。请保持页面开启并重试。'),true);}finally{c.uploading=false;captureUI();if(c.stopped&&!c.queue.length&&!c.error)finishCapture(c);}}
async function finishCapture(c){if(c.cancelled||!c.stopped||c.finishing||c.uploading||c.error||c.queue.length)return;c.finishing=true;try{const saved=await json(`/recordings/${c.id}/finalize`,'POST',{chunks:c.next,duration:c.duration});if(c.cancelled)return;put(saved);c.stopCapacity?.();clearInterval(c.tick);await c.wake?.release().catch(()=>{});if(c.cancelled||S.capture!==c)return;S.capture=null;captureUI();toast([c.capacityMessage?tr(c.capacityMessage):'',tr('原始录音已保存，可在备忘面板中回听。')].filter(Boolean).join(' '),!!c.capacityMessage);render();if(c.memo)openMemos(c.id);}catch(e){if(c.cancelled)return;c.error=e.message;c.finishing=false;captureUI();toast(e.message,true);}}
async function uploadBlob(blob,info){const generation=viewGeneration;if(isLocal()){const capacity=await checkCaptureStorage(blob.size);if(generation!==viewGeneration)throw new Error(tr('工作区已锁定，请重新登录'));if(capacity.level==='critical')throw new Error(tr(capacity.message));if(capacity.message)toast(tr(capacity.message));}const r=put(await json('/recordings','POST',{encounterId:info.encounterId||S.selected,...info,mime:blob.type||info.mime,date:dateLocal()}));let count=0;for(let offset=0;offset<blob.size;offset+=1024*1024){await api(`/recordings/${r.id}/chunks/${count++}`,'PUT',blob.slice(offset,offset+1024*1024),true);}return put(await json(`/recordings/${r.id}/finalize`,'POST',{chunks:count,duration:info.duration||0}));}
async function uploadAudio(){const encounterId=S.selected;modal(tr('导入原始录音'),ui`<div class="field"><label for="audio-file">音频文件（最大 100 MB）</label><input id="audio-file" name="file" type="file" accept="audio/*" required></div>${input('title',tr('标题'))}${area('consent',tr('录音来源与授权情况'))}`,tr('保存录音'),async(f,form)=>{const file=$('input[type=file]',form).files[0];if(file.size>100*1024*1024)throw new Error(tr('文件超过 100 MB，请拆分后导入'));let mime=file.type;if(!mime||mime==='audio/x-m4a')mime=/\.m4a$/i.test(file.name)?'audio/mp4':/\.mp3$/i.test(file.name)?'audio/mpeg':/\.wav$/i.test(file.name)?'audio/wav':mime;await uploadBlob(new Blob([file],{type:mime}),{encounterId,title:f.title||file.name,consent:f.consent,duration:await blobDuration(file)});render();});}
function blobDuration(blob){return new Promise(resolve=>{const u=URL.createObjectURL(blob),a=new Audio(u);const done=v=>{URL.revokeObjectURL(u);a.removeAttribute('src');resolve(v);};a.onloadedmetadata=()=>done(Number.isFinite(a.duration)?a.duration:0);a.onerror=()=>done(0);setTimeout(()=>done(0),4000);});}
async function audioMeta(id){const r=record(id),d=r.data;modal(tr('重要备忘与原声复核'),input('title',tr('标题'),d.title)+area('memo',tr('重要内容 / 保留理由'),d.memo)+ui`<div class="checks">${check('important',tr('整段标为重要原声，持续保留'),d.important)}${check('hold',tr('存在待解决问题或其他保留事项'),d.hold)}${check('audioReviewed',tr('已经核对原录音及对应文字'),d.audioReviewed)}${check('noFurtherNeed',tr('普通原录音无进一步回听需要（重要标记仍优先保护）'),d.noFurtherNeed)}</div><div class="notice">修改后，引用此录音的既有摘要会提示来源变化。请在标记完成后重新汇总并核对。</div>`,tr('保存标记'),async f=>{put(await json(`/recordings/${id}/metadata`,'POST',{version:r.version,title:f.title,memo:f.memo,important:!!f.important,hold:!!f.hold,audioReviewed:!!f.audioReviewed,noFurtherNeed:!!f.noFurtherNeed}));render();});}
async function clipAudio(id){const r=record(id);modal(tr('独立保留重要原声片段'),ui`<p class="review-note">片段将保存为独立 WAV 文件，保留原录音标识及时间范围。请保留足够上下文。</p>${input('title',tr('片段标题'),ui`${r.data.title} · 重要片段`)}<div class="field-grid">${input('start',tr('开始秒数'),0,'number',true)}${input('end',tr('结束秒数'),Math.min(r.data.duration||30,30),'number',true)}</div>`,tr('生成并保存片段'),async f=>{const b=await (await api(`/recordings/${id}/audio`)).arrayBuffer(),ac=new AudioContext();let decoded;try{decoded=await ac.decodeAudioData(b);}finally{await ac.close();}const start=Number(f.start),end=Number(f.end);if(start<0||end<=start||end>decoded.duration+.1)throw new Error(tr('片段范围超出原录音'));const off=new OfflineAudioContext(1,Math.ceil((end-start)*16000),16000),source=off.createBufferSource();source.buffer=decoded;source.connect(off.destination);source.start(0,start,end-start);const rendered=await off.startRendering();const wav=toWav(rendered.getChannelData(0),16000);await uploadBlob(wav,{encounterId:r.encounterId,title:f.title,consent:r.data.consent,parentId:id,start,end,duration:end-start});render();});}
function toWav(samples,rate){const b=new ArrayBuffer(44+samples.length*2),v=new DataView(b);const str=(at,s)=>[...s].forEach((c,i)=>v.setUint8(at+i,c.charCodeAt(0)));str(0,'RIFF');v.setUint32(4,b.byteLength-8,true);str(8,'WAVE');str(12,'fmt ');v.setUint32(16,16,true);v.setUint16(20,1,true);v.setUint16(22,1,true);v.setUint32(24,rate,true);v.setUint32(28,rate*2,true);v.setUint16(32,2,true);v.setUint16(34,16,true);str(36,'data');v.setUint32(40,samples.length*2,true);samples.forEach((x,i)=>v.setInt16(44+i*2,Math.max(-1,Math.min(1,x))*(x<0?32768:32767),true));return new Blob([b],{type:'audio/wav'});}
async function exportDialog(){modal(tr('导出本次住院记录'),ui`<h3>${esc(record(S.selected).data.displayName)}</h3><p class="review-note">范围：本次住院的记录、检验、待办、摘要及核对情况。JSON 和邮件草稿不包含音频文件；草稿与未核实项目会保留其状态；学习复盘不纳入导出。</p><div class="actions">${btn('export-json',tr('下载 JSON'))}${btn('export-csv',tr('下载检验 CSV'))}${btn('export-eml',tr('下载邮件草稿'))}${btn('send-preview',tr('查看发送内容'),'',!S.integrations.export?'disabled':'')}</div><div class="notice">下载文件将含所选患者资料，请选择院方允许的保存位置。邮件草稿不会自动发送。</div>`,null);}
async function exportData(){return json('/export','POST',{encounterId:S.selected});}
async function retentionCheck(){const result=await json('/retention');S.retention=result;$('#retention-list').innerHTML=ui`<div class="table-wrap"><table><thead><tr><th></th><th>录音</th><th>患者</th><th>检查结果</th></tr></thead><tbody>${result.items.map(item=>{const r=record(item.id);return ui`<tr><td><input type="checkbox" data-clean="${r.id}" ${!item.eligible?'disabled':''} aria-label="选择 ${esc(r.data.title)}"></td><td>${esc(r.data.title)}<br><small>${time(r.createdAt)}</small></td><td>${esc(record(r.encounterId)?.data.displayName)}</td><td>${esc(tr(item.reason))}</td></tr>`;}).join('')||tr('<tr><td colspan="4">没有录音资料。</td></tr>')}</tbody></table></div><div class="actions">${btn('clean',tr('确认清理选中资料'),'danger')}</div>`;}
function printNote({includeBackground=false,includeHints=false}={}){
 applyPaperSize();
 const e=record(S.selected),n=record(S.noteId);let content='';
 if(['daily','initial'].includes(S.tab)&&n){
  content=`<p>${dateValue(n.data.date)} · ${n.data.review?tr('医生已复核'):tr('草稿 / 未复核')}</p>`;
  for(const source of $$('.round-sheet > .paper-sheet')){
   const clone=source.cloneNode(true),originals=$$('textarea,input,select',source);
   $$('textarea,input,select',clone).forEach((control,i)=>{const original=originals[i],text=document.createElement('pre');text.dir=original.getAttribute('dir')||'auto';text.textContent=original.type==='checkbox'?(original.checked?'☑':'☐'):original.value||' ';control.replaceWith(text);});
   const shortcut=$('.task-shortcut',clone);if(shortcut){const tasks=document.createElement('div');tasks.innerHTML=tasksPanel(true);$$('input',tasks).forEach(c=>{const t=document.createElement('span');t.textContent=c.checked?'☑':'☐';c.replaceWith(t);});shortcut.replaceWith(tasks);}
   $$('details',clone).forEach(d=>d.open=true);$$('button,.panel-title>.pill'+(includeHints?'':',.hint'),clone).forEach(el=>el.remove());
   clone.classList.add('printed-sheet');content+=clone.outerHTML;
  }
  if(includeBackground){const b=related('background')[0];content+=`<section class="printed-sheet printed-background"><h2>${tr('住院患者背景与持续照护需求')}</h2>${SCHEMAS.background.map(([key,label,hint])=>`<section class="sheet-block"><h3>${esc(tr(label))}</h3>${includeHints?`<p class="hint">${esc(tr(hint))}</p>`:''}<pre dir="auto">${esc(b?.data.fields?.[key]||' ')}</pre></section>`).join('')}</section>`;}
 }else content=related('summary').slice(-1).map(r=>ui`<h2>阶段摘要 · ${r.data.review?tr('已复核'):tr('草稿')}</h2><pre dir="${reportDirection(r.data)}">${esc(r.data.text)}</pre>`).join('')||tr('<p>请打开具体初诊或查房记录进行打印。</p>');
 $('#print-area').innerHTML=ui`<h1>${S.tab==='initial'?tr('初诊病史采集与查体'):tr('住院每日查房记录')}</h1><div class="print-meta">${esc(e.data.displayName)} · ${esc(e.data.caseId)} · 床位 ${esc(e.data.bed)} · ${tr('出生日期')} ${dateValue(e.data.dob||'—')}<br>过敏：${esc(e.data.allergySummary||tr('未评估'))} · 复苏医嘱：${esc(e.data.codeStatus||tr('未核实'))}</div>${content}<p>记录者：${esc(S.workspace.clinician)} · ${dateLocal()} · WardNote ${VERSION} · V007</p><div class="print-boundary"><p>${tr('参考框架：十八项核心制度；CMS CoPs；Joint Commission NPSG／NPG；ACGME CPR；NICE CG50；NHS／CPOC NatSSIPs；G-BA QM-RL。')}</p><p>${esc(tr(PROJECT_NOTICE.purpose))}</p><p>© Junhui Liu M.D. · junhuiliu1025@gmail.com</p></div>`;$('#print-area').classList.toggle('with-teaching',includeHints);window.print();
}
async function loadDemo(){
 if(S.records.some(r=>r.type==='encounter'&&r.data.demo)){toast('演示病例已存在');return;}
 for(const [i,name,bed,acu] of [[1,'陈某 · 演示','12A','watch'],[2,'林某 · 演示','08B','stable'],[3,'周某 · 演示','16A','stable']]){
  const e=await create('encounter','',{displayName:name,caseId:`DEMO-00${i}`,bed,service:'综合内科',admitted:dateLocal(new Date(Date.now()-(i+2)*86400000)),dob:'1960-01-01',acuity:acu,codeStatus:'待与患者沟通并核对医嘱',codeVerified:false,allergySummary:i===1?'青霉素 · 既往皮疹（演示）':'未评估',precautions:'待核实',demo:true});
  if(i===1){const n=blankNote();n.fields.course='演示记录：患者描述咳嗽较前缓解，仍关注活动后的不适。';n.fields.vitals='演示数据：08:00，BP 128/76 mmHg，HR 82 次/分，RR 18 次/分，T 36.8 ℃，SpO₂ 96%（室内空气）。出入量待核。';n.fields.communication='患者希望了解后续检查安排。';n.problems=[{title:'呼吸道症状（虚构演示）',assessment:'记录当前判断，待医生补充',evidence:'请对照病史、体检和原始检查结果',alternative:'尚待核实',plan:'核对既往检查与用药记录',monitor:'追踪待回报结果',contingency:'根据本院流程补充升级条件'}];await create('note',e.id,n);await create('task',e.id,{title:'核对院外用药及检查报告',owner:S.workspace.clinician,due:dateLocal()+'T16:00',done:false,next:'演示任务，无真实患者资料'});await create('lab',e.id,{name:'肌酐（演示）',value:'1.2',unit:'mg/dL',sampledAt:dateLocal()+'T07:30',date:dateLocal(),source:'虚构报告 DEMO-LAB-001',verified:false});}
 }
 render();toast('已载入 3 位虚构患者，所有内容仅作功能演示。');
}
// Patient-scoped auxiliary panels. Drafts are encrypted server records, not localStorage.
const P={encounter:null,open:new Set(),taskKind:'all'};
function draft(){return related('voiceDraft')[0];}
async function ensureDraft(){const encounterId=S.selected,generation=viewGeneration;let d=draft();if(!d)d=await create('voiceDraft',encounterId,{text:'',inputMode:'dictation',language:'original',recognitionLanguage:'auto',noteId:S.noteId||'',targetDate:dateLocal(),proposals:[]});if(generation!==viewGeneration||encounterId!==S.selected)throw new Error(tr('来源属于其他患者'));return d;}
function languageOptions(value,original=true){return reportLanguages(original).map(([v,l])=>`<option value="${v}" ${v===value?'selected':''}>${l}</option>`).join('');}
function taskShortcut(){return ui`<section class="task-shortcut"><span>${tr('待办与待回报 · 未完成 {count} 项').replace('{count}',`<strong><bdi>${related('task').filter(t=>!t.data.done).length}</bdi></strong>`)}</span>${btn('panel-open',tr('打开待办'),'small quiet','data-panel="tasks"')}</section>`;}
function candidateSource(p,i,d){
 const evidence=evidenceFor(p,d.data.text),r=record(d.data.sourceId),anchors=audioEvidence(evidence,d.data.text,r);
 return '<details class="fold candidate-evidence" open><summary>'+tr('原文依据')+'</summary>'+evidence.map(e=>'<blockquote dir="auto">'+esc(e.quote)+'</blockquote>').join('')+(!evidence.length?'<p class="notice">'+tr('候选缺少有效原文依据，请重新生成')+'</p>':'')+'<div class="actions">'+(evidence.length?btn('voice-source',tr('定位原文'),'quiet small','data-index="'+i+'"'):'')+(r&&!r.data.deletedAt?btn('voice-listen',tr('回听来源'),'quiet small','data-index="'+i+'"'):'')+'</div>'+(r?(anchors.length?'<small><bdi dir="ltr">'+anchors.map(a=>duration(a.start)+'–'+duration(a.end)).join(' · ')+'</bdi></small>':'<small>'+tr('无可靠时间定位，可回听整段录音。')+'</small>'):'')+'</details>';
}
async function listenCandidate(index){
 const d=draft(),r=record(d?.data.sourceId),p=d?.data.proposals?.[index];if(!p||!r||r.encounterId!==S.selected||r.data.deletedAt)throw new Error(tr('录音来源已变化，请重新核对'));
 const generation=viewGeneration,encounter=S.selected,anchors=audioEvidence(evidenceFor(p,d.data.text),d.data.text,r),blob=await(await api('/recordings/'+r.id+'/audio')).blob();
 if(generation!==viewGeneration||encounter!==S.selected)throw new Error(tr('工作区已锁定，请重新登录'));
 const url=URL.createObjectURL(blob);
 modal(tr('回听来源'),'<p>'+esc(r.data.title)+'</p><audio id="evidence-audio" controls preload="metadata"></audio><p class="muted">'+tr(anchors.length?'时间位置由识别服务提供，请连同前后语境核对。':'无可靠时间定位，可回听整段录音。')+'</p>','');
 const audio=$('#evidence-audio');audio.addEventListener('loadedmetadata',()=>{if(anchors.length)audio.currentTime=Math.max(0,anchors[0].start-1);},{once:true});audio.src=url;
 $('#modal').addEventListener('close',()=>{audio.pause();audio.removeAttribute('src');URL.revokeObjectURL(url);},{once:true});
}
function voiceHeld(d){
 const rows=d.data.proposals?.map((p,i)=>({p,i})).filter(({p})=>p.reviewOnly===true)||[];
 if(!rows.length)return '';
 return '<details class="fold voice-held" open><summary>'+tr('暂不纳入记录')+' · <bdi>'+rows.length+'</bdi></summary><p class="muted">'+tr('保留完整原文；社会支持、家族史等线索请回看，勿当作闲聊丢弃。')+'</p>'+rows.map(({p,i})=>'<article class="voice-review-item"><strong>'+tr(REVIEW_LABELS[p.reviewReason]||REVIEW_LABELS.context)+'</strong>'+candidateSource(p,i,d)+btn('voice-promote',tr('移至待核对候选'),'small quiet','data-index="'+i+'" '+(!d.data.candidateSource?'disabled':''))+'</article>').join('')+(!d.data.candidateSource?'<p>'+tr('需重新生成候选后再采用；原文和录音仍保留。')+'</p>':'')+'</details>';
}
function voiceDayPrompt(d,notes=patientNotes()){
 const state=voiceDayState(S.records,d);
 if(!state.required)return '';
 const label=noteLabeler(notes);
 const old=state.oldTarget||(!d.data.candidateSource?notes.find(r=>r.data.kind==='daily'&&r.data.date===state.date):null);
 const today=notes.find(r=>r.data.kind==='daily'&&r.data.date===state.today);
 const destination=(note,date)=>note?esc(label(note)):esc(formatDate(date,locale()))+' · '+tr('新建');
 return '<div class="notice" role="status"><strong>'+tr('请先确认跨日草稿的目标日期')+'</strong><div>'+tr('查房')+' · <bdi>'+destination(old,state.date)+'</bdi> → <bdi>'+destination(today,state.today)+'</bdi></div><div class="actions">'+
  btn('voice-day-keep',tr('保留原目标'),'small','data-id="'+d.id+'"')+
  btn('voice-day-today',tr('改选今天'),'small','data-id="'+d.id+'"')+
  '</div><small>'+tr('选择后请重新勾选，核对后才写入。')+'</small></div>';
}
function refreshVoiceDay(d){
 const area=$('#voice-day');
 if(!area||!d||d.encounterId!==S.selected)return false;
 const html=voiceDayPrompt(d);
 if(area.innerHTML!==html)area.innerHTML=html;
 return !!html;
}
function checkVoiceDay(d){
 if(!voiceDayState(S.records,d).required)return true;
 refreshVoiceDay(d);
 $('#voice-day')?.scrollIntoView({block:'center'});
 toast(tr('请先确认跨日草稿的目标日期'),true);
 return false;
}
async function selectVoiceDay(id,move){
 const d=draft();
 if(!d||d.id!==id||d.encounterId!==S.selected)return;
 const hadCandidates=!!d.data.candidateSource;
 d.data=chooseVoiceDay(S.records,d,move);
 if(hadCandidates&&!d.data.candidateSource)toast(tr('原文或目标已变化，请重新生成候选'),true);
 schedule(id);renderPanels();
 await save(id);
}
// Surface a rollover in an open foreground panel, or immediately on resume.
// No clinical data is changed by the timer; generation and commit check again.
let voiceDayShown=dateLocal();
function checkDayRollover(){
 const day=dateLocal();
 if(day!==voiceDayShown){voiceDayShown=day;if($('#voice-day'))refreshVoiceDay(draft());}
}
window.addEventListener('focus',checkDayRollover);
document.addEventListener('visibilitychange',checkDayRollover);
setInterval(checkDayRollover,30000);
function voicePanel(){
 const d=draft();if(!d)return '';
 const notes=patientNotes(),noteLabel=noteLabeler(notes),n=notes.find(x=>x.id===d.data.noteId),valid=!!n;
 const targetLabel=group=>{
  const id=d.data.candidateSource?.targets?.[group]?.id;
  const note=id&&notes.find(x=>x.id===id&&x.data.kind===group);
  return note?esc(noteLabel(note)):id?tr('关联来源不可用'):tr('新建')+' '+esc(formatDate(d.data.candidateSource?.date||dateLocal(),locale()));
 };
 const audio=related('recording').filter(r=>!r.data.deletedAt).sort((a,b)=>b.createdAt.localeCompare(a.createdAt));
 return ui`<div class="actions">${btn('record',tr('开始录音'),'small',S.capture?'disabled':'')}${btn('upload-audio',tr('导入录音'),'small quiet')}</div><div class="field"><label for="speech-language">识别语言</label><select id="speech-language" data-record="${d.id}" data-path="recognitionLanguage">${languageOptions(d.data.recognitionLanguage||'auto',false)}</select><small>${tr('识别服务须支持所选语言。')}</small><small class="voice-privacy-note">${tr('提交整段录音或原文时，寒暄内容也会发送；不填入不等于未发送。')}</small></div>${audio.length?`<details class="fold"><summary>${tr('选择录音转写')}</summary>${audio.map(r=>`<div class="task-row"><span>${esc(r.data.title)}</span>${btn('transcribe',tr('识别此录音'),'small',`data-id="${r.id}" ${!S.integrations.transcribe||!r.data.finalized?'disabled':''}`)}${r.data.transcript?btn('voice-use-audio',tr('使用转写'),'small quiet',`data-id="${r.id}"`):''}</div>`).join('')}</details>`:''}<div class="field"><label for="voice-input-mode">${tr('整理模式')}</label><select id="voice-input-mode" data-record="${d.id}" data-path="inputMode">${[['dictation','医生口述'],['conversation','医患对话']].map(([value,label])=>`<option value="${value}" ${inputMode(d.data.inputMode)===value?'selected':''}>${tr(label)}</option>`).join('')}</select><small>${tr(inputMode(d.data.inputMode)==='conversation'?'本地对话整理仅分段待核对，不自动确认人物或临床意义。':'口述分区标题，如“备忘：…”、“现病史：…”；核对候选后追加，未明确内容请手动选择。')}</small></div><div class="field"><label for="voice-target">目标记录</label><select dir="ltr" id="voice-target" data-record="${d.id}" data-path="noteId"><option value="">${tr('自动分区')}</option>${notes.map(n=>`<option value="${n.id}" ${n.id===d.data.noteId?'selected':''}>${esc(noteLabel(n))} · ${n.data.kind==='daily'?tr('查房'):tr('初诊')}</option>`).join('')}</select></div><div id="voice-day">${voiceDayPrompt(d,notes)}</div><div class="field"><label for="voice-source">转写原文</label><textarea dir="auto" id="voice-source" data-record="${d.id}" data-path="text">${esc(d.data.text)}</textarea></div><div class="field"><label for="report-language">报告语言</label><select id="report-language" data-record="${d.id}" data-path="language">${languageOptions(d.data.language)}</select></div><div class="actions">${btn('voice-candidates',tr('本地归类'),'small')}${btn('voice-model',tr('模型整理 / 翻译'),'small',!valid||!S.integrations.model?.enabled?'disabled':'')}</div><small>${tr('本地归类保留原文；指定语言输出需启用文本模型。')}</small><p class="muted">${tr('口述分区标题，如“备忘：…”、“现病史：…”；核对候选后追加，未明确内容请手动选择。')}</p>${valid?`<details class="fold"><summary>${tr('定位分区')}</summary><div class="section-jumps">${SCHEMAS[n.data.kind].map(([k,l])=>btn('voice-jump',esc(tr(l)),'small quiet',`data-key="${k}" data-id="${n.id}"`)).join('')}</div></details>`:''}${d.data.proposals?.length?ui`<div class="candidate-list"><h3>核对候选内容</h3><p class="review-note">核对药名剂量、否定与不确定性、时间及信息主体；未提及的信息留空。</p><small>${esc(tr('生成语言'))} · ${esc(languageName(d.data.provenance?.language))}</small>${d.data.proposals.map((p,i)=>p.reviewOnly?'':`<div class="voice-candidate"><label><input type="checkbox" data-record="${d.id}" data-path="proposals.${i}.use" ${p.use?'checked':''}> ${tr('采用此段')}</label><select aria-label="${tr('目标分区')} ${i+1}" data-record="${d.id}" data-path="proposals.${i}.section"><option value="">${tr('未明确归类，保留原文待选择')}</option>${routeTargets(n?.data.kind||'daily').map(t=>`<option value="${t.id}" ${p.section===t.id?'selected':''}>${tr(GROUP_LABELS[t.group])}${['daily','initial'].includes(t.group)?' · '+targetLabel(t.group):''} · ${tr(t.label)}</option>`).join('')}</select><textarea dir="${reportDirection(d.data.provenance||{})}" aria-label="${tr('候选内容')} ${i+1}" data-record="${d.id}" data-path="proposals.${i}.text">${esc(p.text)}</textarea>${candidateSource(p,i,d)}</div>`).join('')}${voiceHeld(d)}${d.data.proposals.some(p=>!p.reviewOnly)?btn('voice-apply',tr('核对后追加到记录'),'primary small'):''}<p class="muted">追加保留已有内容，不覆盖原记录。</p></div>`:''}`;
}
function memoSection(){const count=related('memo').length+related('recording').length;return '<details class="brief-memos" id="patient-memos" data-brief-fold="memos" '+(briefFolds.get(S.selected)?.memos?'open':'')+'><summary>'+tr('备忘')+' <bdi>'+count+'</bdi></summary><p class="muted">'+tr('备忘单独保存，不随摘要核对。')+'</p><div class="memo-content">'+memosPanel()+'</div></details>';}
function openMemos(id){const panel=$('#patient-memos');if(!panel)return;P.open.clear();renderPanels();panel.open=true;const state=briefFolds.get(S.selected)||{};state.memos=true;briefFolds.set(S.selected,state);const target=id?document.getElementById('memo-'+id):panel;target?.scrollIntoView({block:'center'});const focus=target?.querySelector('button')||panel.querySelector('summary');focus?.focus({preventScroll:true});}
function memosPanel(){return ui`<div class="actions">${btn('new-memo',tr('＋ 文字备忘'),'small')}${btn('memo-voice',tr('开始录音'),'small',S.capture?'disabled':'')}${btn('upload-audio',tr('导入录音'),'small quiet')}</div>${!S.integrations.transcribe?`<p class="muted">${tr('脱机可录音；转文字需联网并配置语音识别服务。')}</p>`:''}${related('memo').sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).map(r=>`<article class="memo-card" id="memo-${r.id}"><div class="panel-title"><h3>${esc(r.data.title)}</h3><div class="actions">${r.data.voiceSource?btn('memo-locate',tr('查看来源'),'small quiet',`data-id="${esc(r.data.voiceSource.id)}"`):''}${btn('edit-memo',tr('编辑'),'small quiet',`data-id="${r.id}"`)}</div></div><small>${time(r.createdAt)}</small><p class="review-note">${esc(r.data.text)}</p></article>`).join('')}<div class="audio-library">${related('recording').sort((a,b)=>b.createdAt.localeCompare(a.createdAt)).map(audioCard).join('')}</div>${!related('memo').length&&!related('recording').length?tr('<p class="muted">暂无备忘。</p>'):''}`;}
function renderPanels(){
 $('#floating-tools')?.remove();if(!S.selected)return;
 if(P.encounter!==S.selected){P.encounter=S.selected;P.open.clear();P.taskKind='all';}
 if(innerWidth<=700&&P.open.size>1)P.open=new Set([[...P.open].at(-1)]);
 const e=record(S.selected),titles={voice:tr('语音'),tasks:tr('待办')},count=related('task').filter(r=>!r.data.done).length;
 const layer=document.createElement('div');layer.id='floating-tools';
 layer.innerHTML=`<nav class="tool-rail" aria-label="${tr('患者辅助工具')}">${Object.keys(titles).map(k=>btn('panel-toggle',`${icon(k==='voice'?'mic':'check')}${titles[k]}${k==='tasks'?` <span>${count}</span>`:''}`,'small',`data-panel="${k}" aria-expanded="${P.open.has(k)}" aria-controls="float-${k}"`)).join('')}</nav>${[...P.open].map(k=>`<section class="floating-panel" id="float-${k}" data-floating="${k}" role="region" aria-label="${titles[k]}"><header class="float-head" data-drag-handle><div><strong>${titles[k]}</strong><small>${esc(e.data.displayName)} · ${esc(e.data.bed||'—')} · ${esc(e.data.caseId||'—')}</small></div>${btn('panel-toggle','−','quiet small',`data-panel="${k}" aria-label="${tr('收起')}${titles[k]}"`)}</header><div class="float-position">${[['left',tr('靠左')],['right',tr('靠右')],['reset',tr('复位')]].map(([side,label])=>btn('panel-dock',label,'quiet small',`data-panel="${k}" data-side="${side}"`)).join('')}</div><div class="float-body">${k==='voice'?voicePanel():tasksPanel()}</div></section>`).join('')}`;
 document.body.append(layer);placePanels();
}
async function openPanel(name,toggle=false){if(!['voice','tasks'].includes(name))return;if(P.encounter!==S.selected){P.encounter=S.selected;P.open.clear();}if(toggle&&P.open.has(name))P.open.delete(name);else{if(name==='voice')await ensureDraft();if(innerWidth<=700)P.open.clear();P.open.add(name);}renderPanels();}
async function memoForm(id){const r=record(id),d=r?.data||{},encounterId=S.selected;modal(r?tr('编辑备忘'):tr('文字备忘'),input('title',tr('标题'),d.title,'text',true)+area('text',tr('备忘内容'),d.text),tr('保存'),async f=>{r?put(await json(`/records/${id}`,'PUT',{version:r.version,data:{...d,...f,...(d.voiceReview?{voiceReview:null}:{})}})):await create('memo',encounterId,{...f,date:dateLocal()});render();});}
async function voiceMemoForm(id){
 const r=record(id),encounterId=S.selected;if(r?.type!=='recording'||r.encounterId!==encounterId||r.data.deletedAt||!r.data.finalized)throw new Error(tr('请先完成录音保存'));
 const source={id:r.id,version:r.version,title:r.data.title,recordedAt:r.createdAt,transcript:r.data.transcript||''};
 modal(tr('转为文字备忘'),`<p>${esc(source.title)} · ${time(source.recordedAt)}</p><p class="notice">${tr('核对转写后保存为文字备忘，原始录音保留。')}</p>`+input('title',tr('标题'),source.title,'text',true)+area('text',tr('待核对转写 / 手动听录内容'),source.transcript||r.data.memo||'')+`<div class="checks">${check('reviewed',tr('我已核对备忘文字'))}</div>`,tr('保存'),async f=>{
  if(!f.text.trim())throw new Error(tr('备忘需要标题和内容'));if(!f.reviewed)throw new Error(tr('核对转写后保存为文字备忘，原始录音保留。'));
  const next=await create('memo',encounterId,{title:f.title,text:f.text,date:dateLocal(),voiceSource:source,voiceReview:{clinician:S.workspace.clinician,time:new Date().toISOString()}});render();openMemos(next.id);
 });
 $('#modal input[name=reviewed]').required=true;$('#modal textarea[name=text]').required=true;
}
async function voiceCandidates(useModel=false){
 const d=draft(),n=record(d?.data.noteId);if(d?.data.noteId&&(!n||n.encounterId!==S.selected||n.type!=='note')||useModel&&!n)throw new Error(tr('请先选择目标记录'));
 if(!d.data.text.trim())throw new Error(tr('请输入转写文本'));
 if(!checkVoiceDay(d))return;
 if(!useModel&&d.data.language!=='original')throw new Error(tr('指定语言输出需要文本模型；本地归类请选保留原文'));
 const execute=async()=>{if(!checkVoiceDay(d))return;const generation=viewGeneration,encounter=S.selected,snapshot={...routingSnapshot(S.records,encounter,d.data.noteId,voiceDayState(S.records,d).date),text:d.data.text,inputMode:inputMode(d.data.inputMode),language:d.data.language,sourceId:d.data.sourceId||null,sourceVersion:d.data.sourceVersion||null},result=useModel?await json('/model-draft','POST',{encounterId:encounter,text:snapshot.text,kind:n.data.kind,inputMode:snapshot.inputMode,language:snapshot.language,confirmed:true}):{proposals:routeCandidates(snapshot.text,n?.data.kind||'daily',snapshot.inputMode)};
  if(generation!==viewGeneration||encounter!==S.selected)throw new Error(tr('工作区已锁定，请重新登录'));
  if(inputMode(d.data.inputMode)!==snapshot.inputMode||d.data.text!==snapshot.text||d.data.language!==snapshot.language||(d.data.noteId||'')!==snapshot.noteId||(d.data.sourceId||null)!==snapshot.sourceId||(d.data.sourceVersion||null)!==snapshot.sourceVersion)throw new Error(tr('原文或目标已变化，请重新生成候选'));
  d.data.proposals=result.proposals.map(p=>({...p,use:false}));d.data.provenance=result.provenance||{language:'original',generatedAt:new Date().toISOString(),provider:'local',inputMode:snapshot.inputMode};d.data.candidateSource=snapshot;schedule(d.id);if(!await save(d.id))throw new Error(tr('候选保存失败，请重试'));renderPanels();};
 if(useModel)modal(tr('提交到文本模型'),ui`<p>接收服务：${esc(S.integrations.model.host)}</p><p>仅提交当前转写原文，生成结果需人工核对。</p><p>${tr('提交整段录音或原文时，寒暄内容也会发送；不填入不等于未发送。')}</p>`,tr('提交并生成候选'),execute);else await execute();
}
async function applyVoice(){
 const d=draft(),n=record(d?.data.noteId);if(!d?.data.candidateSource)throw new Error(tr('原文或目标已变化，请重新生成候选'));
 if(!checkVoiceDay(d))return;
 if(!d.data.proposals.some(p=>p.use))throw new Error(tr('请先勾选已核对的候选内容'));
 const routed=d.data.candidateSource.routing===1,result=await json(routed?'/voice-route-apply':'/voice-apply','POST',{draftId:d.id,draftVersion:d.version,noteId:n?.id,noteVersion:n?.version,labelLanguage:language()});
 for(const r of result.records||[result.note])if(r)put(r);put(result.draft);
 const note=result.records?.find(r=>r.type==='note')||result.note;if(note){S.tab=note.data.kind;S.noteId=note.id;}
 render();const memo=result.records?.find(r=>r.type==='memo');if(memo)openMemos(memo.id);toast(tr('已追加到目标记录，请复核整份记录'));
}
bindPanelDragging();
window.addEventListener('resize',()=>{if(innerWidth<=700&&P.open.size>1){P.open=new Set([[...P.open].at(-1)]);renderPanels();}});

document.addEventListener('input',e=>{const id=e.target.dataset.record;if(id){const r=record(id);
 if(r.type==='voiceDraft'){
  const path=e.target.dataset.path;
  r.data.targetDate??=voiceDayState(S.records,r).date;
  if(path==='noteId'||path==='text'&&(!r.data.text.trim()||!e.target.value.trim())){
   r.data.targetDate=dateLocal();r.data.dayChoice=null;
  }
 }
 setPath(r.data,e.target.dataset.path,e.target.type==='checkbox'?e.target.checked:e.target.value);if(r.type==='voiceDraft'&&['text','language','noteId','inputMode'].includes(e.target.dataset.path)){r.data.proposals=[];r.data.candidateSource=null;document.querySelector('#float-voice .candidate-list')?.remove();if(e.target.dataset.path!=='text'||$('#voice-day')?.firstElementChild||!r.data.text.trim()||r.data.text.length===1)refreshVoiceDay(r);}if(r.type==='voiceDraft'&&/^proposals\.\d+\.(text|section)$/.test(e.target.dataset.path)){const index=Number(e.target.dataset.path.split('.')[1]);r.data.proposals[index].use=false;const box=document.querySelector('[data-path="proposals.'+index+'.use"]');if(box)box.checked=false;}if(['note','summary'].includes(r.type)){r.data.review=null;document.querySelectorAll(`[data-review-id="${id}"]`).forEach(el=>{el.textContent=tr('编辑中 · 待重新复核');el.className='pill amber';});}schedule(id);refreshSummaryStates();}if(e.target.id==='patient-switch-search'){const q=e.target.value.trim().toLowerCase();const rows=$$('[data-switch-search]');rows.forEach(r=>r.hidden=!r.dataset.switchSearch.includes(q));$('#patient-switch-empty').hidden=rows.some(r=>!r.hidden);}if(e.target.id==='patient-search'){const q=e.target.value.trim().toLowerCase(),rows=$$('[data-search]');rows.forEach(c=>c.hidden=!c.dataset.search.includes(q));$('#census-no-match').hidden=!q||!rows.length||rows.some(c=>!c.hidden);}});
document.addEventListener('change',async e=>{try{if(e.target.closest('#floating-tools')&&e.target.tagName==='SELECT'){if(await flush())renderPanels();}if(e.target.id==='note-select'){if(await flush()){S.noteId=e.target.value;render();}}if(e.target.dataset.precheck){const r=record(e.target.dataset.note);r.data.preRound??={};r.data.preRound[e.target.dataset.precheck]=e.target.checked?{checkedAt:new Date().toISOString(),by:S.workspace.clinician}:null;r.data.review=null;schedule(r.id);if(await save(r.id)){const open=e.target.closest('details').open;render();const panel=$('.pre-round');if(panel)panel.open=open;}}if(e.target.dataset.task){const box=e.target,r=record(box.dataset.task),done=box.checked,expanded=$('.handoff-tasks')?.open;box.disabled=true;updateActions++;try{if(!await flush()){box.checked=!!r.data.done;return;}put(await json(`/records/${r.id}`,'PUT',{version:r.version,data:{...r.data,done,completedAt:done?new Date().toISOString():null,completedBy:done?S.workspace.clinician:null}}));render();if(expanded&&$('.handoff-tasks'))$('.handoff-tasks').open=true;}catch(error){box.checked=!!r.data.done;throw error;}finally{updateActions--;box.disabled=false;}}}catch(err){toast(err.message,true);}});
document.addEventListener('submit',async e=>{if(e.target.id==='policy-form'){e.preventDefault();try{S.workspace=await json('/settings','POST',{retentionDays:Number(new FormData(e.target).get('days'))});toast(tr('候选期限已保存'));render();}catch(err){toast(err.message,true);}}});
// Commit current edits before switching UI language; record text is never translated.
document.addEventListener('change',async e=>{
 if(!e.target.matches('[data-ui-language]'))return;
 const select=e.target,value=select.value;select.disabled=true;
 try{
  if(!await flush()){select.value=language();return;}
  const auth=$('#auth-form'),values=auth?Object.fromEntries(new FormData(auth)):null,initialized=auth?.dataset.initialized==='true';
  const folds=$$('details').map(d=>d.open),scroll=window.scrollY;
  setLanguage(value);
  if(auth){authScreen(initialized);for(const [key,value] of Object.entries(values))if($('#auth-form').elements.namedItem(key))$('#auth-form').elements.namedItem(key).value=value;}
  else if(S.csrf){render();$$('details').forEach((d,i)=>d.open=folds[i]||false);window.scrollTo(0,scroll);captureUI();}else await init();
 }catch(error){select.value=language();toast(error.message,true);}finally{select.disabled=false;}
});
function confirmedToken(value,kind){const native=kind==='send'?'发送本次住院记录':'清理已审核录音',token=language()==='zh'?native:language()==='en'?(kind==='send'?'SEND THIS ENCOUNTER':'DELETE REVIEWED AUDIO'):(kind==='send'?'SEND':'DELETE');return value.trim()===token?native:'';}
document.addEventListener('click',async e=>{
 const b=e.target.closest('[data-action]');if(!b)return;const a=b.dataset.action,id=b.dataset.id;
 if(a==='close-note-tools'){closeNoteTools();return;}if(a==='note-tools'){openNoteTools(b);return;}
 if(a==='close-modal'){$('#modal').close();return;}if(a==='menu'||a==='close-nav'){toggleNavigation(a==='menu');return;}
 if(a==='nav'&&$('.sidebar.open'))toggleNavigation(false);
 if(S.capture&&(['nav','patient-list','open-patient','back','lock','open-timeline','new-patient','edit-patient','link-reflection'].includes(a)||(a==='open-note'&&record(id)?.encounterId!==S.selected))){toast(tr('请先结束并保存当前录音。'),true);return;}
 if(!['draft-export','retry-save','stop-record','retry-audio','unlock-session'].includes(a)&&!await flush(a==='back'||a==='nav'))return;
 b.disabled=true;updateActions++;
 try{
  if(a.startsWith('care-')){if(S.capture)throw Error(tr('请先结束并保存当前录音。'));await care.run(a.slice(5),id,b);return;}
  if(await offlineAction(a,id))return;
  if(a==='nav'){S.selected=null;S.view=b.dataset.view;render();}
  if(a==='back'){S.selected=null;S.view='dashboard';render();}
  if(a==='patient-list')patientList();
  if(a==='open-patient'||a==='open-timeline'){if(record(id)?.type!=='encounter')throw new Error(tr('来源属于其他患者'));$('#modal').close();if(id!==S.selected)P.open.clear();S.selected=id;S.view='patients';S.tab=a==='open-timeline'?'timeline':b.dataset.tab||'daily';S.noteId=null;render();}
  if(a==='open-note'){const n=record(id);S.selected=n.encounterId;S.view='patients';S.noteId=n.id;S.tab=n.data.kind;render();}
  if(a==='daily-tasks')await openPanel('tasks');
  if(a==='tab'){S.tab=b.dataset.tab;S.noteId=null;render();}
  if(a==='new-patient')await patientForm();if(a==='edit-patient')await patientForm(S.selected);
  if(a==='new-note')await newNote();
  if(a==='teaching'){S.teaching=!S.teaching;$('.content')?.classList.toggle('teaching',S.teaching);$$('[data-action=teaching]').forEach(button=>{button.textContent=tr(button.closest('.background-content')?(S.teaching?'收起提示':'显示提示'):(S.teaching?'收起带教提示':'展开带教提示'));});$$('.problem > details.fold').forEach(details=>details.open=S.teaching);}
  if(a==='add-problem'){const n=record(id);n.data.problems.push({});n.data.review=null;schedule(id);render();}
  if(a==='remove-problem'){const n=record(id);modal(tr('移除此问题'),ui`<p>将从当前草稿移除「${esc(n.data.problems[Number(b.dataset.index)].title||tr('未命名问题'))}」。先前保存的版本保留在记录历史中。</p>`,tr('移除'),async()=>{n.data.problems.splice(Number(b.dataset.index),1);n.data.review=null;schedule(id);await save(id);render();});}
  if(a==='retry-save'){await flush();toast([...pending.values()].some(p=>p.error)?tr('仍未保存，请导出草稿后处理连接或版本冲突。'):tr('记录已保存'));}
  if(a==='draft-export')download(JSON.stringify({format:'wardnote-unsaved-draft/1',records:clinicalRecords(S.records,S.selected)},null,2),`wardnote-draft-${dateLocal()}.json`);
  if(a==='verify-note'||a==='verify-summary'||a==='brief-verify'){const r=record(id);modal(tr('确认已核对记录'),tr('<p>请确认已核对原始资料、重要遗漏、临床判断及后续计划。此操作是工作区复核记录，不代替医院正式电子签章。</p>'),tr('确认复核'),async()=>{put(await json(`/records/${id}/verify`,'POST',{version:r.version}));render();});}
  if(a==='new-lab'||a==='edit-lab')await labForm(id);if(a==='new-task'||a==='edit-task')await taskForm(id);
  if(a==='brief-generate')await generateBrief();if(a==='brief-edit')editPatientBrief(id);if(a==='brief-open-source')await openBriefSource(id);if(a==='brief-sources'){const r=record(id);if(r?.type==='brief'&&r.encounterId===S.selected)modal(tr('摘要来源与版本'),briefSourcesContent(r,S.records),null);}
  if(a==='handoff-preview')modal(tr('生成交接预览'),'<p>'+tr('交接预览仅在本地汇集原文。')+'</p><p>'+tr('仅汇集已记录内容；请补充遗漏并核对，不代表已完成正式交接。')+'</p>',tr('生成待核对摘要'),async()=>{put(await json('/summaries','POST',{encounterId:S.selected,format:'sbar',language:'original',labelLanguage:language()}));await reload();render();});
  if(a==='continuity-source'){const r=record(id);if(!belongsToSource(r,S.selected))throw new Error(tr('关联来源不可用'));$('#modal').close();modal(tr('查看来源'),sourceContent(r),null);}
  if(a==='handoff-sources'){const r=record(id);if(r?.type==='summary'&&r.encounterId===S.selected&&r.data.format==='wardnote-sbar/1')modal(tr('摘要来源与版本'),handoffSources(r,S.records),null);}
  if(a==='handoff-copy'){const generation=viewGeneration,encounterId=S.selected;const records=(await json('/records')).records,r=records.find(r=>r.id===id);if(generation!==viewGeneration||S.selected!==encounterId)return;if(!r||r.encounterId!==encounterId||r.data.format!=='wardnote-sbar/1'||!r.data.review||sourcesChanged(r,records))throw new Error(tr('请先核对当前交接预览；来源更新后需重新生成。'));await navigator.clipboard.writeText(r.data.text+'\n\n'+tr('上次核对')+': '+r.data.review.time+' · '+r.data.review.clinician);toast(tr('已复制核对后的交接文本。'));}
  if(a==='summary')await summaryForm();if(a==='patient-review')await patientReview(id);
  if(a==='sources'){const r=record(id);if(r?.type==='summary'&&r.encounterId===S.selected)modal(tr('摘要来源与版本'),periodSources(r,S.records),null);}
  if(a==='panel-open'||a==='panel-toggle')await openPanel(b.dataset.panel,a==='panel-toggle');
  if(a==='panel-dock')dockPanel(b.dataset.panel,b.dataset.side);
  if(a==='task-filter'){P.taskKind=b.dataset.kind;renderPanels();}
  if(a==='new-memo'||a==='edit-memo')await memoForm(id);
  if(a==='memo-voice'){P.open.clear();renderPanels();await startRecording(true);}
  if(a==='voice-memo-review')await voiceMemoForm(id);
  if(a==='memo-locate')openMemos(id);
  if(a==='voice-source'){const d=draft(),e=evidenceFor(d.data.proposals[Number(b.dataset.index)],d.data.text)[0],input=$('#voice-source');input.focus();if(e&&e.start!==null)input.setSelectionRange(e.start,e.end);input.scrollIntoView({block:'center'});}
  if(a==='voice-listen')await listenCandidate(Number(b.dataset.index));
  if(a==='voice-promote'){const d=draft(),p=d?.data.proposals?.[Number(b.dataset.index)];if(!p?.reviewOnly||!d.data.candidateSource)throw new Error(tr('原文或目标已变化，请重新生成候选'));p.reviewOnly=false;p.use=false;p.section='';schedule(d.id);if(await save(d.id))renderPanels();}
  if(a==='voice-day-keep'||a==='voice-day-today')await selectVoiceDay(id,a==='voice-day-today');
  if(a==='voice-candidates')await voiceCandidates();
  if(a==='voice-model')await voiceCandidates(true);
  if(a==='voice-apply')await applyVoice();
  if(a==='voice-jump'){const n=record(id);if(n?.encounterId!==S.selected)throw new Error(tr('请先选择目标记录'));S.noteId=n.id;S.tab=n.data.kind;P.open.clear();render();const target=document.getElementById('f-'+n.id+'-'+b.dataset.key);if(target){for(let p=target.parentElement;p;p=p.parentElement)if(p.tagName==='DETAILS')p.open=true;target.scrollIntoView({block:'center'});target.focus();}}
  if(a==='voice-use-audio'){const r=record(id);await classifyDialog(r.data.transcript||'',r.id);if(draft().data.text.trim()&&draft().data.language==='original')await voiceCandidates();}
  if(a==='classify')await classifyDialog();if(a==='record')await startRecording();if(a==='upload-audio')await uploadAudio();
  if(a==='stop-record'){if(S.capture?.media.state!=='inactive')S.capture.media.stop();}
  if(a==='retry-audio'){const c=S.capture;c.error=null;await drain(c);if(!c.error&&!c.stopped&&c.media.state==='paused')c.media.resume();if(c.stopped)await finishCapture(c);captureUI();}
  if(a==='audio-meta')await audioMeta(id);if(a==='clip')await clipAudio(id);
  if(a==='transcribe'){const encounterId=S.selected,generation=viewGeneration;toast(tr('正在向已配置的语音服务提交此录音…'));const audio=put(await json(`/recordings/${id}/transcribe`,'POST',{language:draft()?.data.recognitionLanguage||'auto'}));if(generation!==viewGeneration||encounterId!==S.selected)throw new Error(tr('来源属于其他患者'));if(!draft()?.data.text.trim()){const d=await ensureDraft();d.data.text=audio.data.transcript;d.data.targetDate=dateLocal();d.data.dayChoice=null;d.data.sourceId=audio.id;d.data.sourceVersion=audio.version;d.data.language='original';schedule(d.id);if(await save(d.id))await voiceCandidates();}render();toast(tr('转写已保存，请核对后用于备忘或查房记录。'));}
  if(a==='transcript'){const r=record(id);modal(tr('语音识别原文'),area('transcript',tr('待核对转写'),r.data.transcript)+ui`<p class="muted">填入记录：先打开对应查房或初诊记录，再使用「粘贴转写并归类」。</p>`,tr('复制到剪贴板'),async()=>{await navigator.clipboard.writeText(r.data.transcript);toast(tr('转写已复制'));});}
  if(a==='audio-download'){const r=record(id),blob=await(await api(`/recordings/${id}/audio`)).blob();download(blob,`wardnote-audio-${id}.${r.data.mime.includes('wav')?'wav':r.data.mime.includes('mp4')?'m4a':r.data.mime.includes('mpeg')?'mp3':'webm'}`);}
  if(a==='export')await exportDialog();
  if(a==='export-json')download(JSON.stringify(await exportData(),null,2),`wardnote-${dateLocal()}.json`);
  if(a==='export-csv'){const data=await exportData();const safe=v=>`"${String(v??'').replace(/^[=+@\-\t\r]/,"'$&").replaceAll('"','""')}"`;const rows=[[tr('项目'),tr('采样时间'),tr('结果'),tr('单位'),tr('来源'),tr('已核对')],...data.records.filter(r=>r.type==='lab').map(r=>[r.data.name,labSampleTime(r.data)||tr('采样时间待核实'),r.data.value,r.data.unit,r.data.source,r.data.verified&&labSampleTime(r.data)?tr('是'):tr('否')])];download('\ufeff'+rows.map(row=>row.map(safe).join(',')).join('\r\n'),`wardnote-labs-${dateLocal()}.csv`,'text/csv;charset=utf-8');}
  if(a==='export-eml'){const data=await exportData();const encoded=utf8base64(JSON.stringify(data,null,2));const boundary='wardnote-boundary';download(`MIME-Version: 1.0\r\nX-Unsent: 1\r\nSubject: WardNote record export\r\nContent-Type: multipart/mixed; boundary="${boundary}"\r\n\r\n--${boundary}\r\nContent-Type: text/plain; charset=utf-8\r\n\r\nPlease review the attached clinical records before sending. Audio is not included.\r\n--${boundary}\r\nContent-Type: application/json; name="record.json"\r\nContent-Disposition: attachment; filename="record.json"\r\nContent-Transfer-Encoding: base64\r\n\r\n${encoded.match(/.{1,76}/g).join('\r\n')}\r\n--${boundary}--\r\n`,`wardnote-draft-${dateLocal()}.eml`,'message/rfc822');}
  if(a==='send-preview'){const data=await exportData();$('#modal').close();modal(tr('确认发送到医院接口'),ui`<p>接收地址：${esc(S.integrations.exportHost)}</p>${area('preview',tr('即将发送的内容'),JSON.stringify(data,null,2)).replace('<textarea','<textarea dir="auto" readonly')}${input('confirm',tr('输入“发送本次住院记录”确认'))}`,tr('发送'),async f=>{await json('/send','POST',{encounterId:S.selected,confirm:confirmedToken(f.confirm,'send'),expectedVersions:data.records.map(r=>({id:r.id,version:r.version}))});toast(tr('接收接口已返回成功响应；请按院内流程确认入库。'));});}
  if(a==='print'){const encounterId=S.selected,noteId=S.noteId;modal(tr('打印记录'),ui`<p>${tr('打印当前记录；住院背景和教学提示可按需选入。')}</p><div class="checks">${check('background','包括住院背景')}${check('hints','包括教学提示')}</div>`,tr('打印'),async f=>{if(encounterId!==S.selected||noteId!==S.noteId)throw new Error(tr('记录已切换，请重新打开打印。'));if(!await flush())throw new Error(tr('保存未完成'));printNote({includeBackground:!!f.background,includeHints:!!f.hints});});}if(a==='backup'&&isLocal()){await offlineAction('offline-backup');return;}if(a==='backup'){const blob=await(await api('/backup','POST',{})).blob();download(blob,`wardnote-encrypted-${dateLocal()}.db`);toast(tr('加密备份已下载，请与工作区密码分别妥善保管。'));}
  if(a==='retention-check')await retentionCheck();
  if(a==='clean'){const ids=$$('[data-clean]:checked').map(c=>c.dataset.clean);if(!ids.length)throw new Error(tr('请先选择满足条件的录音'));modal(tr('清理选中的普通录音'),ui`<p>将删除 ${ids.length} 段原录音及其临时转写，无法在本工作区恢复。已保存摘要和重要独立片段保留；既有备份不会同时删除。</p>${input('confirm',tr('输入“清理已审核录音”确认'))}`,tr('执行清理'),async f=>{await json('/retention/clean','POST',{ids,confirm:confirmedToken(f.confirm,'clean')});await reload();render();await retentionCheck();});}
  if(a==='audit'){const data=await json('/audit');$('#audit-list').innerHTML=ui`<div class="table-wrap"><table><thead><tr><th>时间</th><th>事件</th><th>记录标识</th></tr></thead><tbody>${data.events.map(v=>`<tr><td>${time(v.time)}</td><td>${esc(v.action)}</td><td class="key">${esc(v.id||v.encounterId||'—')}</td></tr>`).join('')}</tbody></table></div>`;}
  if(a==='new-reflection'){const encounterId=S.selected;if(!encounterId)throw new Error(tr('请先选择患者'));modal(tr('添加决策复盘'),input('title',tr('决策与简短背景'),'','text',true)+input('date',tr('学习日期'),dateLocal(),'date',true)+input('reviewDate',tr('复盘日期（可选）'),'','date'),tr('建立'),async f=>{await create('reflection',encounterId,{...f,reason:'',concern:'',next:'',feedback:''});render();});}
  if(a==='link-reflection'){const r=record(id),patients=S.records.filter(x=>x.type==='encounter');if(!patients.length)throw new Error(tr('请先建立患者'));modal(tr('关联学习记录'),`<p>${esc(r.data.title)}</p>${select('encounterId',tr('确认对应患者及本次住院'),[['',tr('请选择')],...patients.map(e=>[e.id,`${e.data.displayName} · ${e.data.caseId||tr('未填标识')}`])],'')}`,tr('确认关联'),async f=>{if(!f.encounterId)throw new Error(tr('请选择患者'));put(await json(`/records/${id}/link`,'POST',{version:r.version,encounterId:f.encounterId}));S.selected=f.encounterId;S.view='patients';S.tab='learning';S.noteId=null;render();});}
  if(a==='resolve-review'){const r=record(id);modal(tr('记录核对意见的处理结果'),`<p>${esc(r.data.scope)}</p><p class="review-note">${esc(r.data.feedback)}</p>${area('action',tr('实际修正、解释及与患者沟通的结果'))}`,tr('保存处理记录'),async f=>{await create('resolution',r.encounterId,{reviewId:r.id,action:f.action});render();});}
  if(a==='unlock-session')modal(tr('重新解锁并保留当前草稿'),input('password',tr('工作区密码'),'','password',true),tr('解锁'),async f=>{const r=await json('/login','POST',{password:f.password});S.csrf=r.csrf;S.workspace=r.workspace;document.querySelector('[data-action=unlock-session]')?.remove();await flush();toast(tr('已重新解锁，当前草稿已尝试保存。'));});
  if(a==='history'){const generation=viewGeneration;closeNoteTools();const h=await json(`/records/${id}/history`);if(generation!==viewGeneration)return;modal(tr('记录修改历史'),h.revisions.map(r=>ui`<details><summary>版本 ${r.version} · ${time(r.updatedAt)}</summary><pre class="print-content" dir="auto">${esc(JSON.stringify(r.data,null,2))}</pre></details>`).join('')||tr('<p>尚无先前保存版本。</p>'),null);}
  if(a==='transcript-apply'){const r=record(id);await classifyDialog(r.data.transcript||r.data.memo||'',r.id);if(draft().data.text.trim()&&draft().data.language==='original')await voiceCandidates();}
  if(a==='demo')await loadDemo();
  if(a==='lock'){clearSessionView();clearAudio();if(isLocal())await logoutOffline();else await json('/logout','POST',{});S.records=[];S.selected=null;S.csrf='';P.open.clear();$('#floating-tools')?.remove();pending.clear();authScreen(true);}
  if(a==='install')await installApp();
 }catch(err){toast(err.message,true);}finally{b.disabled=false;updateActions--;}
});
window.addEventListener('beforeunload',e=>{if(S.capture||pendingWrites>0||[...pending.values()].some(p=>p.changed||p.promise||p.error)){e.preventDefault();e.returnValue='';}});
window.addEventListener('offline',()=>toast(tr(isLocal()?'脱机模式：记录与录音仅保存到本机。':'连接已断开。请保留当前页面，恢复连接后再保存。'),!isLocal()));
window.addEventListener('online',()=>{toast(tr('连接已恢复，正在重试文字保存。'));flush();});
window.addEventListener('beforeinstallprompt',e=>{e.preventDefault();installEvent=e;easyBinding?.refresh();});
window.addEventListener('appinstalled',()=>{installEvent=null;easyBinding?.refresh();});
async function installApp(){const event=installEvent;if(!event)return {outcome:'dismissed'};installEvent=null;try{await event.prompt();return await event.userChoice;}finally{easyBinding?.refresh();}}
function bindEasyEntry(){easyBinding?.dispose();easyBinding=bindEasyStart($('#app'),{language,installAvailable:()=>!!installEvent,onInstall:installApp});}
document.addEventListener('visibilitychange',()=>{if(document.hidden&&S.capture)toast(tr('请保持录音页面在前台，锁屏可能中断采集。'),true);});
async function init(){try{if(await bootOffline()){authScreen(await accountStatus(device.mode));return;}const status=await json('/status');if(status.initialized){try{const session=await json('/session');S.csrf=session.csrf;S.workspace=session.workspace;await reload();render();return;}catch{}}authScreen(status.initialized);}catch(e){$('#app').innerHTML=ui`<div class="loading"><h2>暂时无法连接工作区</h2><p>${esc(e.message)}</p><p>请使用支持加密存储的普通浏览器窗口，并先完成离线资源准备。</p><button class="btn" id="retry-init">重新连接</button></div>`;$('#retry-init').onclick=init;$('#app .loading').insertAdjacentHTML('beforeend',authExtras());}}
setupOfflineUI({auth:authScreen,recording:()=>!!S.capture,notice:toast,render,download,locked:()=>{clearSessionView();S.records=[];S.selected=null;S.csrf='';P.open.clear();pending.clear();clearAudio();$('#floating-tools')?.remove();authScreen(true);},enter:async workspace=>{S.workspace=workspace;S.csrf='device';S.records=[];S.selected=null;S.view='dashboard';pending.clear();P.open.clear();await reload();render();},refresh:async()=>{await reload();render();}});
setupRegions({refresh:()=>S.csrf?render():authScreen(false),notice:toast,beforeChange:async()=>{if(S.capture){toast(tr('请先结束并保存当前录音。'));return false;}return flush();}});
setupUpdates({translate:tr,flush,recording:()=>!!S.capture,busy:()=>updateActions>0||pendingWrites>0||isOfflineBusy()||!!document.querySelector('dialog[open]'),saved:()=>![...pending.values()].some(p=>p.changed||p.promise||p.error)});
init();
