// SPDX-License-Identifier: LicenseRef-WardNote-Personal-Noncommercial-1.0
// One explicitly authorized modal session. Never include this module in standalone clients.
import {buildTransfer,checkTransfer} from './transfer.js';
import {SCHEMAS,PROBLEM_FIELDS} from './domain.js';
import {careText} from './care-text.js';
const phrases={
  to:['接收范围','Recipients','Destinatarios','Destinataires','Получатели','المستلمون','प्राप्तकर्ता','وصول کنندگان'],
  ward:['全病区授权成员','All authorized ward members','Todo el equipo autorizado','Toute l’équipe autorisée','Весь допущенный персонал','كل أعضاء القسم المصرح لهم','वार्ड के सभी अधिकृत सदस्य','وارڈ کے تمام مجاز ارکان'],
  visit:['附本次就诊只读资料','Attach read-only visit','Adjuntar visita de solo lectura','Joindre le dossier en lecture seule','Приложить визит для чтения','إرفاق الزيارة للقراءة فقط','केवल पढ़ने हेतु मुलाकात जोड़ें','صرف مطالعے کے لیے معائنہ منسلک کریں'],
  hidden:['本次仅可分享 SBAR','SBAR only for this visit','Solo SBAR en esta visita','SBAR seul pour cette visite','Только SBAR для этого визита','يمكن مشاركة SBAR فقط','केवल SBAR साझा कर सकते हैं','صرف SBAR بھیجا جا سکتا ہے'],
  view:['本次就诊 · 只读','Visit · read only','Visita · solo lectura','Visite · lecture seule','Визит · только чтение','الزيارة · للقراءة فقط','मुलाकात · केवल पढ़ें','معائنہ · صرف مطالعہ'],
  approve:['已核对接收范围、内容与记录标识，确认发送。','I checked recipients, content and record IDs and authorize sending.','Verifiqué destinatarios, contenido e identificadores y autorizo el envío.','Destinataires, contenu et identifiants vérifiés. J’autorise l’envoi.','Получатели, данные и коды проверены. Разрешаю отправку.','تحققت من المستلمين والمحتوى والمعرّفات وأوافق على الإرسال.','प्राप्तकर्ता, सामग्री और पहचान जाँची। भेजने की अनुमति है।','وصول کنندگان، مواد اور شناخت جانچ لی۔ بھیجنے کی اجازت ہے۔'],
  title:['团队交接','Team handoff','Entrega de turno en equipo','Relève en équipe','Передача смены в команде','تسليم المناوبة للفريق','टीम हैंडओवर','ٹیم حوالگی'],
  consent:['仅本次连接团队服务并记录账号和授权时间。关闭即断开。','Connect to the team for this session and log the account and authorization time. Closing ends access.','Conectar al equipo solo esta vez y registrar la cuenta y la hora de autorización. Cerrar finaliza la sesión.','Autoriser cette session et enregistrer le compte et l’heure de connexion. Fermer met fin à la session.','Подключиться к команде на этот сеанс и записать аккаунт и время разрешения. Закрытие завершит сеанс.','اتصل بالفريق لهذه الجلسة فقط وسجّل الحساب ووقت التفويض. الإغلاق ينهي الجلسة.','केवल इस सत्र में टीम से जुड़ें और खाता व अनुमति का समय दर्ज करें। बंद करने से सत्र समाप्त होगा।','صرف اس نشست میں ٹیم سے جڑیں اور کھاتہ و اجازت کا وقت درج کریں۔ بند کرنے سے نشست ختم ہو گی۔'],
  password:['团队专用密码','Team account password','Contraseña de la cuenta del equipo','Mot de passe du compte d’équipe','Пароль личной учётной записи команды','كلمة مرور حساب الفريق','टीम खाते का पासवर्ड','ٹیم اکاؤنٹ کا پاس ورڈ'],
  sso:['使用机构已验证的身份','Use institution-verified identity','Usar identidad verificada por la institución','Utiliser l’identité vérifiée par l’établissement','Войти с подтверждённой учреждением учётной записью','استخدام الهوية التي تحققت منها المؤسسة','संस्था द्वारा सत्यापित पहचान का उपयोग करें','ادارے سے تصدیق شدہ شناخت استعمال کریں'],
  connect:['授权并连接','Authorize and connect','Autorizar y conectar','Autoriser et se connecter','Разрешить и подключиться','تفويض واتصال','अनुमति दें और जुड़ें','اجازت دیں اور جڑیں'],
  refresh:['刷新','Refresh','Actualizar','Actualiser','Обновить','تحديث','रीफ़्रेश','تازہ کریں'],
  admin:['管理员','Administrator','Administrador','Administrateur','Администратор','مسؤول','व्यवस्थापक','منتظم'],
  reader:['只读','Read only','Solo lectura','Lecture seule','Только чтение','قراءة فقط','केवल पढ़ें','صرف پڑھیں'],
  writer:['可发布和追加','Publish and reply','Publicar y responder','Publier et répondre','Публикация и ответы','نشر ورد','प्रकाशित करें और उत्तर दें','شائع کریں اور جواب دیں'],
  role:['权限','Access','Acceso','Accès','Доступ','الصلاحيات','अनुमतियाँ','اجازت'],
  members:['成员','Members','Miembros','Membres','Участники','الأعضاء','सदस्य','ارکان'],
  add:['添加成员','Add member','Añadir miembro','Ajouter un membre','Добавить участника','إضافة عضو','सदस्य जोड़ें','رکن شامل کریں'],
  revoke:['撤销访问','Revoke access','Revocar acceso','Révoquer l’accès','Отозвать доступ','إلغاء الصلاحية','पहुँच रद्द करें','رسائی منسوخ کریں'],
  leave:['退出团队并撤销本人访问权限','Leave team and revoke my access','Salir del equipo y revocar mi acceso','Quitter l’équipe et révoquer mon accès','Выйти из команды и отозвать свой доступ','مغادرة الفريق وإلغاء صلاحيتي','टीम छोड़ें और अपनी पहुँच रद्द करें','ٹیم چھوڑیں اور اپنی رسائی ختم کریں'],
  change:['修改团队密码','Change team password','Cambiar contraseña del equipo','Changer le mot de passe de l’équipe','Сменить пароль в команде','تغيير كلمة مرور حساب الفريق','टीम का पासवर्ड बदलें','ٹیم کا پاس ورڈ بدلیں'],
  nextPassword:['新密码','New password','Nueva contraseña','Nouveau mot de passe','Новый пароль','كلمة مرور جديدة','नया पासवर्ड','نیا پاس ورڈ'],
  send:['发布交接快照','Publish handoff snapshot','Publicar copia del informe de turno','Publier une copie de la relève','Опубликовать снимок передачи смены','نشر نسخة التسليم','हैंडओवर की प्रति प्रकाशित करें','حوالگی کی نقل شائع کریں'],
  none:['暂无交接记录','No handoffs yet','Aún no hay entregas','Aucune relève pour le moment','Передач смены пока нет','لا توجد تسليمات بعد','अभी कोई हैंडओवर नहीं है','ابھی حوالگی کا ریکارڈ نہیں'],
  notice:['仅供团队查阅。签收仅表示收到，正式交接按机构流程进行。','For team review. Receipt confirms delivery only. Follow the institutional handoff process.','Para consulta del equipo. El acuse solo confirma la recepción. Siga el proceso formal del centro.','Pour consultation par l’équipe. L’accusé confirme uniquement la réception. Suivre la procédure officielle de relève.','Для просмотра командой. Отметка о получении подтверждает лишь доставку. Следуйте процедуре передачи смены учреждения.','للمراجعة الجماعية. الإقرار يؤكد الاستلام فقط. اتبع إجراءات التسليم الرسمية للمؤسسة.','टीम की समीक्षा के लिए। रसीद केवल प्राप्ति की पुष्टि है। औपचारिक हैंडओवर के लिए संस्थान की प्रक्रिया अपनाएँ।','ٹیم کے جائزے کے لیے۔ رسید صرف وصولی کی تصدیق ہے۔ باضابطہ حوالگی کے لیے ادارے کا طریقہ اپنائیں۔'],
  old:['已有新版','Superseded','Hay una versión posterior','Version remplacée','Есть более новая версия','توجد نسخة أحدث','नया संस्करण उपलब्ध है','نیا نسخہ موجود ہے'],
  received:['签收','Acknowledge receipt','Acusar recibo','Accuser réception','Подтвердить получение','تأكيد الاستلام','प्राप्ति की पुष्टि','وصولی کی تصدیق'],
  clarify:['请求澄清','Request clarification','Pedir aclaración','Demander des précisions','Запросить уточнение','طلب توضيح','स्पष्टीकरण माँगें','وضاحت طلب کریں'],
  note:['补充说明','Additional note','Nota adicional','Note complémentaire','Дополнение','ملاحظة إضافية','अतिरिक्त टिप्पणी','اضافی وضاحت'],
  newer:['较新记录','Newer entries','Más recientes','Plus récentes','Новые записи','سجلات أحدث','नई प्रविष्टियाँ','نئے اندراجات'],
  older:['较早记录','Older entries','Anteriores','Plus anciennes','Ранние записи','سجلات أقدم','पुरानी प्रविष्टियाँ','پرانے اندراجات'],
  latest:['仅显示最近 8 条回复','Showing the latest 8 replies','Se muestran las últimas 8 respuestas','Seules les 8 dernières réponses sont affichées','Показаны последние 8 ответов','تُعرض آخر 8 إجابة','केवल अंतिम 8 उत्तर दिखाए गए हैं','صرف آخری 8 جوابات دکھائے گئے ہیں'],
  success:['已完成','Done','Listo','Terminé','Готово','تم','पूरा हुआ','مکمل'],
  check:['请检查输入及确认项。','Check entries and confirmation.','Revise los datos y la confirmación.','Vérifiez les données et la confirmation.','Проверьте данные и подтверждение.','تحقق من البيانات والتأكيد.','प्रविष्टियाँ और पुष्टि जाँचें।','اندراج اور تصدیق چیک کریں۔'],
  denied:['请核对账号、授权及当前权限。','Check identity, authorization and permissions.','Verifique identidad, autorización y permisos.','Vérifiez votre identité, l’autorisation et vos droits.','Проверьте учётную запись, разрешение и права доступа.','تحقق من الهوية والتفويض والصلاحيات.','पहचान, अनुमति और पहुँच जाँचें।','شناخت، اجازت اور رسائی چیک کریں۔'],
  conflict:['记录或账号有变更，请刷新核对。','Record or account changed. Refresh and review.','El registro o la cuenta cambió. Actualice y revise.','Compte ou dossier modifié. Actualisez et vérifiez.','Запись или аккаунт изменены. Обновите и проверьте.','تغير السجل أو الحساب. حدّث الصفحة وراجع.','रिकॉर्ड या खाता बदला है। रीफ़्रेश करके जाँचें।','ریکارڈ یا اکاؤنٹ تبدیل ہوا ہے۔ تازہ کر کے دیکھیں۔'],
  missing:['未启用团队服务或找不到记录。','Team service disabled or record unavailable.','Servicio de equipo desactivado o registro no disponible.','Service d’équipe désactivé ou dossier indisponible.','Служба команды отключена или запись недоступна.','خدمة الفريق معطلة أو السجل غير متاح.','टीम सेवा बंद है या रिकॉर्ड उपलब्ध नहीं है।','ٹیم سروس بند ہے یا ریکارڈ دستیاب نہیں۔'],
  retry:['暂时无法确认结果，请稍后刷新核对。','Outcome uncertain. Refresh and verify later.','Resultado sin confirmar. Actualice y verifique más tarde.','Résultat incertain. Actualisez et vérifiez plus tard.','Результат неизвестен. Обновите и проверьте позже.','النتيجة غير مؤكدة. حدّث وراجع لاحقًا.','परिणाम अनिश्चित है। बाद में रीफ़्रेश करके जाँचें।','نتیجہ غیر یقینی ہے۔ بعد میں تازہ کر کے دیکھیں۔'],
  expired:['团队连接已结束，请重新授权。','Team session ended. Authorize again.','La sesión del equipo terminó. Vuelva a autorizar.','Session d’équipe terminée. Renouvelez l’autorisation.','Сеанс завершён. Войдите снова.','انتهت الجلسة. أعد التفويض.','टीम सत्र समाप्त हुआ। फिर से अनुमति दें।','ٹیم کا سیشن ختم ہو گیا۔ دوبارہ اجازت دیں۔']
};

export function openTeam({S,device,language,tr,esc,input,area,modal,time,toast,sourcesChanged,summary}){
  const i=['zh','en','es','fr','ru','ar','hi','ur'].indexOf(language());
  const t=k=>phrases[k]?.[i]??phrases[k]?.[1]??'';
  if(device.mode!=='institution'||!device.key||S.csrf!=='device'||
    !(location.protocol==='https:'||['localhost','127.0.0.1','[::1]'].includes(location.hostname))){
    toast(t('denied'),true);return;
  }
  const ctx=device.context(),selected=S.selected,snap=summary?structuredClone(summary):null;
  const button=(action,label,index='')=>`<button type="button" class="btn small" data-team="${action}" data-index="${index}">${esc(label)}</button>`;
  const checkbox=(name,label)=>`<label class="check"><input type="checkbox" name="${name}"> ${esc(label)}</label>`;
  const bdi=value=>`<bdi dir="auto">${esc(value)}</bdi>`;
  const password=(name,label=t('password'))=>input(name,label,'','password').replace('<input ','<input autocomplete="off" minlength="12" maxlength="200" ');
  const user=name=>input(name,tr('账号')).replace('<input ','<input autocomplete="off" maxlength="64" ');
  const opts=(name,label,options)=>`<div class="field"><label for="t-${name}">${esc(label)}</label><select id="t-${name}" name="${name}">${options.map(k=>`<option value="${k}">${esc(t(k))}</option>`).join('')}</select></div>`;
  modal(t('title'),'<section id="ward-team"></section>',null);
  const dialog=document.querySelector('#modal'),root=dialog.querySelector('#ward-team'),form=root.closest('form');
  const error=dialog.querySelector('.form-error');
  error.setAttribute('role','alert');
  dialog.querySelector('.modal-foot button').textContent=tr('关闭');
  form.onsubmit=e=>e.preventDefault();
  form.autocomplete='off';
  let token='',busy=false,closed=false,session=null,offset=0,timer,controller;
  const live=()=>!closed&&dialog.open&&dialog.contains(root)&&device.generation===ctx.generation&&
    device.mode===ctx.mode&&device.slot===ctx.slot&&device.key&&S.csrf==='device';
  const field=name=>form.elements.namedItem(name);
  const val=name=>field(name)?.value||'';
  const notify=msg=>{if(live()){error.textContent=msg;error.scrollIntoView({block:'nearest'});}};
  const headers=key=>({'Content-Type':'application/json',...(key?{Authorization:'Bearer '+key}:{})});
  const net={mode:'same-origin',redirect:'error',cache:'no-store',referrerPolicy:'no-referrer',method:'POST'};
  function forget(){
    if(closed)return;
    closed=true;clearTimeout(timer);
    controller?.abort();
    window.removeEventListener('pagehide',hide);
    dialog.removeEventListener('close',forget);
    observer.disconnect();
    root.replaceChildren();
    if(token)fetch('/api/team/logout',{...net,headers:headers(token),credentials:session?.external?'same-origin':'omit',body:'{}',keepalive:true}).catch(()=>{});
    token='';session=null;
    if(dialog.contains(root))form.remove();
  }
  function hide(){if(dialog.open&&dialog.contains(root))dialog.close();forget();}
  const observer=new MutationObserver(()=>{if(!live())forget();});
  observer.observe(dialog,{childList:true,attributes:true,attributeFilter:['open']});
  dialog.addEventListener('close',forget);
  window.addEventListener('pagehide',hide);
  async function post(action,body={}){
    if(!live())throw Error(t('expired'));
    // Never send the personal device unlock secret as an institutional password.
    for(const key of ['password','currentPassword']){
      if(body[key]&&await device.sameUnlockPassword(body[key]))throw Error(t('check'));
    }
    if(!live())throw Error(t('expired'));
    controller=new AbortController();
    const timeout=setTimeout(()=>controller.abort(),16000);
    try{
      const response=await fetch('/api/team/'+action,{...net,headers:headers(token),signal:controller.signal,
         credentials:(session?.external||body.external)?'same-origin':'omit',body:JSON.stringify(body)});
      if(!live())throw Error(t('expired'));
      if(!response.ok){
        if(response.status===401&&token){hide();toast(t('expired'),true);}
        const code={400:'check',401:'denied',403:'denied',404:'missing',409:'conflict',413:'check'};
        throw Error(t(code[response.status]||'retry'));
      }
      const data=await response.json();
      if(!live())throw Error(t('expired'));
      clearTimeout(timer);timer=setTimeout(()=>{if(live()){hide();toast(t('expired'),true);}},15*60000);
      return data;
    }finally{clearTimeout(timeout);controller=null;}
  }
  function login(){
    root.innerHTML=`<p class="notice">${bdi(location.origin)}</p>${user('teamUser')}${checkbox('external',t('sso'))}
      ${password('teamPassword')}${checkbox('allow',t('consent'))}
      <div class="actions">${button('login',t('connect'))}</div>`;
    field('external').onchange=()=>{
      const p=field('teamPassword');p.value='';p.disabled=field('external').checked;
      p.closest('.field').hidden=p.disabled;
    };
  }
  function settings(){
    const {members,role,external}=session;
    const admin=role==='admin';
    const management=admin?`<details class="fold"><summary>${t('members')}</summary>
      ${members.map((m,j)=>m.active?`<div class="actions">${bdi(m.username)} · ${t(m.role)}
         ${m.role==='admin'?'':button('revoke',t('revoke'),j)}</div>`:'').join('')}
      ${user('member')}${external?'':password('memberPassword')}
      ${opts('memberRole',t('role'),['reader','writer'])}${button('add',t('add'))}</details>`:
      button('leave',t('leave'));
    const change=external?'':`<details class="fold"><summary>${t('change')}</summary>${password('oldPassword')}${password('newPassword',t('nextPassword'))}${button('password',t('change'))}</details>`;
    return `<div class="actions">${button('refresh',t('refresh'))}${button('logout',tr('注销'))}</div>${change}${management}`;
  }
  let preview;
  function visitFor(rows){
    const pack=buildTransfer(rows,selected);
    // Exclude other handoff documents and version-only metadata from this single handoff.
    pack.records=pack.records.filter(r=>['lab','task','background','note','medEvent'].includes(r.type));
    const ids=new Set(pack.records.map(r=>r.id));
    pack.revisions=pack.revisions.filter(r=>ids.has(r.id));
    return checkTransfer(pack);
  }
  function visitView(s){
    const c=k=>careText(k,language());
    const lines=(fields,keys)=>keys.filter(([k])=>fields?.[k]).map(([k,label])=>tr(label)+' · '+fields[k]).join('\n');
    const block=(label,content)=>`<article><strong>${esc(label)}</strong><div class="care-text" dir="auto">${esc(content)}</div></article>`;
    const d=s.encounter.data;
    const header=[d.displayName,d.caseId,d.dob,d.admitted,d.discharged,d.service,d.bed,
       tr(({stable:'稳定',critical:'病危',serious:'病重',urgent:'旧状态待确认',watch:'旧状态待确认'})[d.acuity]||c('unknown')),
       d.allergySummary,d.precautions,d.codeStatus,tr(d.codeVerified?'已核对当前正式医嘱':'待核对'),d.followDate,d.followDone?c('done'):''].filter(Boolean).join(' · ');
    return `<details class="fold"><summary>${t('view')} · ${s.records.length}</summary>${block(tr('患者信息'),header)}
      ${s.records.map(r=>{
        const x=r.data,version=' · v'+r.version;
        if(r.type==='task')return block(tr(x.done?'已完成':'未完成待办')+version,[x.title,x.owner,x.due,x.next,x.outcome,x.completedAt].filter(Boolean).join(' · '));
        if(r.type==='lab')return block(tr('检查与化验')+version,[x.name,x.value,x.unit,x.sampledAt||c('unknownTime'),x.source,x.reference,tr(x.verified?'已核对':'待核对')].filter(Boolean).join(' · '));
        if(r.type==='medEvent')return block(c('med')+version,[x.date,x.drug,c(x.action),x.dose,x.reason,x.response].filter(Boolean).join(' · '));
        if(r.type==='background')return block(tr('初诊与背景')+version,lines(x.fields,SCHEMAS.background));
        return block(tr(x.kind==='initial'?'初诊与背景':'每日查房')+' · '+x.date+version,[lines(x.fields,SCHEMAS[x.kind]),...(x.problems||[]).map(p=>lines(p,PROBLEM_FIELDS)),x.review?.clinician,x.review?.time].join('\n'));
      }).join('')}</details>`;
  }
  function handoff(){
    if(!snap||session.role==='reader')return '';
    if(!fresh(S.records))return `<p class="notice">${esc(stale())}</p>`;
    const s=snap;
    try{preview=visitFor(S.records);if(new TextEncoder().encode(JSON.stringify(preview)).length>96*1024)preview=null;}catch{preview=null;}
    return `<details open class="fold"><summary>${t('send')} · ${tr('已复核')} ${time(s.data.review.time)}</summary>
      <p>${bdi(label())} · ${tr('来源版本')} ${s.version}</p><p class="muted">${bdi(s.encounterId)} · ${bdi(s.id)}</p>
      <div class="note-excerpt" dir="auto">${esc(s.data.text)}</div>
      <label class="field">${t('to')}<select name="audience"><option value="">—</option>
        ${(session.recipients||[]).map((u,i)=>`<option value="u${i}">${esc(u)}</option>`).join('')}
        <option value="ward">${t('ward')}</option></select></label>
      ${preview?visitView(preview)+checkbox('attach',t('visit')):'<p>'+t('hidden')+'</p>'}
      ${checkbox('share',t('approve'))}${button('publish',t('send'))}</details>`;
  }
  const label=()=>sbarLabel(snap,S.records);
  function sbarLabel(s,records){
    const r=records.find(e=>e.id===s.encounterId&&e.type==='encounter');
    return [r?.data.displayName,r?.data.bed,r?.data.caseId].filter(Boolean).join(' · ')||s.encounterId;
  }
  const stale=()=>tr('请先核对当前交接预览；来源更新后需重新生成。');
  function fresh(records){
    const r=records.find(e=>e.id===snap.id&&e.type==='summary');
    return r&&r.data.format==='wardnote-sbar/1'&&r.encounterId===selected&&S.selected===selected&&
      r.encounterId===snap.encounterId&&r.version===snap.version&&r.data.review?.time&&
      r.data.review.time===snap.data.review?.time&&r.data.text===snap.data.text&&
      !sourcesChanged(r,records)&&sbarLabel(r,records)===label();
  }
  function card(p,j){
    const can=session.role!=='reader'&&!p.superseded;
    const choices=['clarify','note'];
    if(p.by!==session.username)choices.unshift('received');
    return `<details class="summary-card fold"><summary>${bdi(p.label)} · ${time(p.at)} · ${bdi(p.by)}
      ${p.superseded?' · '+t('old'):''}</summary>
      <small>${tr('来源版本')} ${p.version} · ${tr('已复核')} ${time(p.reviewedAt)}</small>
      <div class="note-excerpt" dir="auto">${esc(p.text)}</div>
      <small>${t('to')} · ${bdi(p.recipient||t('ward'))}</small>
      ${p.visit?visitView(checkTransfer(p.visit)):''}
      ${can?`${opts('reply'+j,t('title'),choices)}${area('note'+j,t('note'))}
        ${button('reply',tr('发送'),j)}`:''}
      ${p.moreReplies?`<p>${t('latest')}</p>`:''}
      ${p.replies.map(r=>`<p>${bdi(r.by)} · ${time(r.at)} · ${t(r.status)}</p>
        ${r.note?`<div class="note-excerpt" dir="auto">${esc(r.note)}</div>`:''}`).join('')}
    </details>`;
  }
  async function refresh(next=offset){
    const data=await post('list',{offset:next});
    if(!live())return;
    session=data;offset=next;
    root.innerHTML=`<strong>${bdi(session.team)} · ${bdi(session.username)} · ${t(session.role)}</strong>
      <p class="muted">${t('notice')}</p>${settings()}${handoff()}
      ${data.posts.map(card).join('')||`<p>${t('none')}</p>`}
      <div class="actions">${offset?button('newer',t('newer')):''}${data.more?button('older',t('older')):''}</div>`;
  }
  async function act(action,index){
    if(action==='logout'){hide();return;}
    if(action==='login'){
      const external=field('external').checked;
      if(!field('allow').checked||!val('teamUser').trim()||(!external&&!val('teamPassword')))throw Error(t('check'));
      const password=val('teamPassword');field('teamPassword').value='';
      const data=await post('login',{confirmed:true,username:val('teamUser'),...(external?{external:true}:{password})});
      if(!live()||!data.token)throw Error(t('retry'));
      token=data.token;session=data;
      root.innerHTML=button('refresh',t('refresh'));
      return refresh(0);
    }
    if(action==='refresh'||action==='newer'||action==='older')return refresh(action==='older'?offset+10:action==='newer'?Math.max(0,offset-10):0);
    if(action==='password'||action==='leave'){
      if(!window.confirm(t(action)+' · '+session.username+'?'))return;
      const payload=action==='password'?{currentPassword:val('oldPassword'),password:val('newPassword')}:{};
      if(action==='password'){field('oldPassword').value='';field('newPassword').value='';}
      await post(action,payload);hide();toast(t('success'));return;
    }
    if(action==='add'){
      const payload={username:val('member'),role:val('memberRole')};
      if(!session.external){
        if(val('memberPassword').trim().length<12)throw Error(tr('密码需要 12–200 个字符'));
        payload.password=val('memberPassword');field('memberPassword').value='';
      }
      await post('add',payload);
    }else if(action==='revoke'){
      const {username}=session.members[index];
      if(!window.confirm(t('revoke')+' · '+username+'?'))return;
      await post('revoke',{username});
    }else if(action==='publish'){
      const audience=val('audience'),recipient=audience==='ward'?'':session.recipients?.[Number(audience.slice(1))];
      if(!audience||recipient==null||!field('share').checked)throw Error(t('check'));
      const attach=!!field('attach')?.checked;
      const current=await device.state(ctx);
      if(!live()||!fresh(current.records)||!fresh(S.records))throw Error(stale());
      if(attach){
        const now=visitFor(current.records);
        if(!preview||JSON.stringify({...now,createdAt:preview.createdAt})!==JSON.stringify(preview))throw Error(stale());
      }
      await post('publish',{recipient,...(attach?{visit:preview,visitConfirmed:true}:{}),confirmed:true,label:label(),encounterId:snap.encounterId,summaryId:snap.id,
        version:snap.version,text:snap.data.text,reviewedAt:snap.data.review.time});
    }else if(action==='reply'){
      const p=session.posts[index],status=val('reply'+index),note=val('note'+index).trim();
      if(status!=='received'&&!note)throw Error(t('check'));
      if(!window.confirm(t(status)+' · '+p.label+' · '+session.team+'?'))return;
      await post('reply',{id:p.id,status,note});
    }else return;
    if(!live())return;
    await refresh(action==='reply'?offset:0);
    if(live())toast(t('success'));
  }
  root.addEventListener('change',ev=>{
    if(['audience','attach'].includes(ev.target.name)&&field('share'))field('share').checked=false;
  });
  root.onclick=async event=>{
    const b=event.target.closest('[data-team]');
    if(!b||busy||!live())return;
    busy=true;error.textContent='';
    root.inert=true;
    try{await act(b.dataset.team,Number(b.dataset.index));}
    catch(e){if(live())notify([t('check'),t('denied'),t('conflict'),t('missing'),stale(),tr('密码需要 12–200 个字符')].includes(e.message)?e.message:t('retry'));}
    finally{root.inert=false;busy=false;}
  };
  login();
}
