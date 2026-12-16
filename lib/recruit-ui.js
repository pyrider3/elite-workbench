// Pure helpers shared by the public sign-up page and the admin editor (mirrors the server's rules).
export const CHOICE_TYPES=['radio','checkbox','select'];
const BEIJING=8*3600000;
export const toInputTime=ms=>ms?new Date(Number(ms)+BEIJING).toISOString().slice(0,16):'';
export const fromInputTime=value=>{if(!value)return null;const t=Date.parse(value+':00+08:00');return Number.isFinite(t)?t:null};
export const cleanOptions=options=>[...new Set((options||[]).map(x=>String(x).trim()).filter(Boolean))];

// Problems with an admin draft, keyed so the editor can show each one beside its own field.
export function checkDraft(draft){
 const errors={fields:{}};
 if(!String(draft.title||'').trim())errors.title='请填写报名标题';
 if(!draft.fields.length)errors.general='至少添加一个要填写的问题';
 for(const f of draft.fields){
  if(!String(f.label||'').trim())errors.fields[f.id]='请填写这个问题的名称';
  else if(CHOICE_TYPES.includes(f.type)){const n=cleanOptions(f.options).length;if(!n)errors.fields[f.id]='请至少填写一个选项（每行一个）';else if(n>40)errors.fields[f.id]='选项最多40个'}
 }
 if(draft.opensAt&&draft.closesAt&&draft.opensAt>=draft.closesAt)errors.time='截止时间须晚于开始时间';
 if(draft.maxResponses!==''&&draft.maxResponses!=null){const n=Number(draft.maxResponses);if(!Number.isInteger(n)||n<1||n>100000)errors.max='名额须为1至100000的整数，留空表示不限'}
 return errors;
}
export const hasErrors=e=>!!(e.title||e.general||e.time||e.max||Object.keys(e.fields).length);

// Problems with a filled-in public form, keyed by field id.
export function checkAnswers(form,answers){
 const errors={};
 for(const f of form.fields){
  const v=answers[f.id],empty=f.type==='checkbox'?!(v||[]).length:!String(v??'').trim();
  if(empty){if(f.required)errors[f.id]=CHOICE_TYPES.includes(f.type)?'请选择'+f.label:'请填写'+f.label;continue}
  const text=String(v).trim();
  if(f.type==='number'&&!Number.isFinite(Number(text)))errors[f.id]='请填写数字';
  else if(f.type==='email'&&!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text))errors[f.id]='邮箱格式不对';
  else if(f.type==='phone'&&!/^\+?[\d ()-]{6,25}$/.test(text))errors[f.id]='电话号码格式不对';
 }
 return errors;
}

// Same order the server uses to decide whether an entrance accepts submissions.
export function entranceStatus(route,count,now){
 if(!route.versionId)return {key:'draft',label:'未发布'};
 if(!route.enabled)return {key:'paused',label:'已暂停'};
 if(route.opensAt&&now<route.opensAt)return {key:'scheduled',label:'未开始'};
 if(route.closesAt&&now>=route.closesAt)return {key:'closed',label:'已结束'};
 if(route.maxResponses&&count>=route.maxResponses)return {key:'full',label:'名额已满'};
 return {key:'open',label:'进行中'};
}
const stamp=ms=>new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(ms));
export const describeWindow=route=>route.opensAt&&route.closesAt?stamp(route.opensAt)+' 至 '+stamp(route.closesAt):route.opensAt?stamp(route.opensAt)+' 开始，不设截止':route.closesAt?'截止 '+stamp(route.closesAt):'不限时间';

// Sign-ups from every published version of one entrance, laid out as a single table:
// questions that share a name and type end up in the same column, newest first.
const cell=v=>Array.isArray(v)?v.join('、'):String(v??'');
export function buildTable(responses){
 const sorted=[...responses].sort((a,b)=>b.createdAt-a.createdAt),columns=new Map();
 for(const r of sorted)for(const f of r.fields||[]){const key=JSON.stringify([f.label,f.type]);if(!columns.has(key))columns.set(key,{key,label:f.label})}
 const list=[...columns.values()];
 return {columns:list,rows:sorted.map(r=>{const byKey=new Map((r.fields||[]).map(f=>[JSON.stringify([f.label,f.type]),cell(r.answers?.[f.id])]));return {id:r.id,createdAt:r.createdAt,cells:list.map(c=>byKey.get(c.key)||'')}})};
}
export const filterRows=(rows,query)=>{const q=String(query||'').trim().toLowerCase();return q?rows.filter(r=>r.cells.some(c=>c.toLowerCase().includes(q))):rows};
