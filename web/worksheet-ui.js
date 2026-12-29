// SPDX-License-Identifier: LicenseRef-WardNote-Personal-Noncommercial-1.0
// Data preparation is shared by the patient table and worksheet previews.
export const PRE_ROUND=[['handoff','交班信息'],['nursing','护理记录'],['results','检查与化验'],['consults','会诊意见'],['medications','用药执行情况']];
// A missing or invalid clinical time is never replaced by the entry timestamp.
export function validSampleTime(value) {
 if(typeof value!=='string')return false;
 const m=/^(\d{4}-\d{2}-\d{2})(?:[T ](\d{2}):(\d{2})(?::(\d{2})(?:\.\d{1,3})?)?(?:Z|[+-](\d{2}):(\d{2}))?)?$/.exec(value);
 if(!m||Number(m[1].slice(0,4))<1||[m[2],m[5]].some(x=>x!==undefined&&Number(x)>23)||[m[3],m[4],m[6]].some(x=>x!==undefined&&Number(x)>59))return false;
 const date=new Date(m[1]+'T00:00:00Z');return Number.isFinite(date.getTime())&&date.toISOString().slice(0,10)===m[1];
}
export const labSampleTime=data=>data?.sampleTimeUnknown===true||!validSampleTime(data?.sampledAt)?'':data.sampledAt;
// An explicit offset defines an instant. Local clocks and date-only records have
// independent precision and must not acquire an assumed zone or sampling hour.
export function sampleBasis(data){
 const value=labSampleTime(data);
 if(!value)return '';
 if(value.length===10)return '仅有日期';
 return /(?:Z|[+-]\d\d:\d\d)$/.test(value)?'已注明时区':'未注明时区';
}
function sampleKey(value){
 const iso=value.replace(' ','T');
 if(/(?:Z|[+-]\d\d:\d\d)$/.test(iso))return new Date(iso).toISOString();
 if(iso.length<=10)return iso;
 // Normalize optional seconds for comparison only. Never infer an event time for date-only samples.
 const [clock,frac='']=iso.split('.');
 return (clock.length===16?clock+':00':clock)+'.'+frac.padEnd(3,'0');
}
export function labTimeOrder(a,b){
 const at=labSampleTime(a.data),bt=labSampleTime(b.data);
 return Number(!!bt)-Number(!!at)||sampleKey(bt).localeCompare(sampleKey(at))||
   String(b.createdAt||b.updatedAt||'').localeCompare(String(a.createdAt||a.updatedAt||''));
}
export const undatedLabs=(records,encounterId)=>records.filter(r=>r.type==='lab'&&r.encounterId===encounterId&&!r.data.deletedAt&&!labSampleTime(r.data)).sort(labTimeOrder);
export function selectedTrends(records, encounterId, throughDate='9999-12-31') {
 const groups=new Map(),counts=new Map();
 for(const r of records){
  if(r.type!=='lab'||r.encounterId!==encounterId||r.data.deletedAt)continue;
  const basis=sampleBasis(r.data);
  if(!basis||r.data.sampledAt.slice(0,10)>throughDate)continue;
  const {name,unit}=r.data,series=JSON.stringify([name,unit]),key=JSON.stringify([name,unit,basis]);
  if(!groups.has(key)){
   groups.set(key,{name,unit,series,basis,values:[]});
   counts.set(series,(counts.get(series)||0)+1);
  }
  groups.get(key).values.push(r);
 }
 return [...groups.values()].map(({name,unit,series,basis,values})=>{
  // Give each distinct sampling time one column. Entry order must not imply clinical sequence.
  const byTime=new Map();
  for(const r of values){
   const key=sampleKey(r.data.sampledAt);
   if(!byTime.has(key))byTime.set(key,[]);
   byTime.get(key).push(r);
  }
  const slots=[...byTime.keys()].sort().slice(-3).map(key=>byTime.get(key));
  return {name,unit,timeLabel:counts.get(series)>1||basis==='仅有日期'?basis:'',slots,values:slots.flat()};
 });
}
