import {useEffect,useMemo,useRef,useState} from 'react';
import type {FormEvent} from 'react';
import {Check,Clock,Users} from 'lucide-react';
import FormFields from './RecruitFormFields';
import RecruitList from './RecruitList';
import RecruitEditor from './RecruitEditor';
import RecruitResults from './RecruitResults';
import {api} from './recruit-api';
import type {Item} from './recruit-api';
import {checkAnswers} from '../lib/recruit-ui.js';
import {Presence} from './motion/presence';


type Answers=Record<string,any>;
export {FormFields};
const stampText=(ms:number)=>new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'long',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(ms));
const draftKey=(slot:string)=>'elite-signup-draft:'+slot;
// A half-filled form survives a refresh or a dropped connection; storage may be unavailable, so never depend on it.
const loadDraft=(slot:string):Answers=>{try{return JSON.parse(localStorage.getItem(draftKey(slot))||'{}')}catch{return {}}};
const saveDraft=(slot:string,answers:Answers)=>{try{localStorage.setItem(draftKey(slot),JSON.stringify(answers))}catch{/* private mode */}};
const clearDraft=(slot:string)=>{try{localStorage.removeItem(draftKey(slot))}catch{/* private mode */}};
const STATE_TITLE:Record<string,string>={unpublished:'此入口暂未发布',paused:'报名已暂停',scheduled:'报名尚未开始',closed:'报名已结束',full:'名额已满'};

export function PublicRecruitment({slot}:{slot:string}){
 const[data,setData]=useState<Item|null>(null),[answers,setAnswers]=useState<Answers>({}),[errors,setErrors]=useState<Record<string,string>>({}),[error,setError]=useState(''),[busy,setBusy]=useState(false),[done,setDone]=useState(false),[submissionId]=useState(()=>crypto.randomUUID()),restored=useRef(false);
 useEffect(()=>{api('/forms/'+slot).then(setData).catch(e=>setError(e.message))},[slot]);
 useEffect(()=>{document.title=data?.form?.title||data?.title||'报名表'},[data]);
 useEffect(()=>{
  if(data?.state!=='open'||restored.current)return;restored.current=true;
  const saved=loadDraft(slot),keep:Answers={};
  for(const f of data.form.fields){const v=saved[f.id];if(f.type==='checkbox'?Array.isArray(v)&&v.every((x:unknown)=>f.options.includes(x)):typeof v==='string'&&(!['radio','select'].includes(f.type)||f.options.includes(v)))keep[f.id]=v}
  if(Object.keys(keep).length)setAnswers(keep);
 },[data,slot]);
 useEffect(()=>{
  if(data?.state!=='scheduled')return;let active=true;
  const poll=()=>api('/forms/'+slot).then(x=>{if(active)setData(x)}).catch(()=>{});
  const remaining=Math.max(0,Number(data.opensAt)-Number(data.serverTime)),timer=setTimeout(poll,Math.min(remaining+300,2147483647)),interval=setInterval(poll,30000);
  return()=>{active=false;clearTimeout(timer);clearInterval(interval)};
 },[slot,data?.state,data?.opensAt]);
 function update(next:Answers){
  setAnswers(next);saveDraft(slot,next);
  if(Object.keys(errors).length){const now=checkAnswers(data!.form,next);setErrors(Object.fromEntries(Object.keys(errors).filter(k=>now[k]).map(k=>[k,now[k]])))}
 }
 async function submit(e:FormEvent){
  e.preventDefault();if(busy)return;setError('');
  const found=checkAnswers(data!.form,answers);
  if(Object.keys(found).length){
   setErrors(found);const first=data!.form.fields.find((f:Item)=>found[f.id]);
   requestAnimationFrame(()=>{const box=document.getElementById('rf-'+first.id);box?.scrollIntoView({block:'center',behavior:'smooth'});(box?.querySelector('input,textarea,button') as HTMLElement|null)?.focus({preventScroll:true})});
   return;
  }
  setErrors({});setBusy(true);
  try{await api('/forms/submit',{slot:data!.slot,versionId:data!.form.id,answers,submissionId});clearDraft(slot);setDone(true);window.scrollTo({top:0})}
  catch(err:any){setError(err.message)}
  finally{setBusy(false)}
 }
 const title=data?.form?.title||data?.title||'报名表';
 return <main className="recruit-public"><div className="recruit-brand">{title}</div><section className="panel"><Presence k={!data?'load':data.state!=='open'?'closed':done?'done':'form'}>{
  !data?<p>{error||'正在读取表单…'}</p>
  :data.state!=='open'?<div className="recruit-state"><h1>{STATE_TITLE[data.state]}</h1>
   {data.state==='scheduled'&&data.opensAt&&<div className="recruit-start-time"><span>报名开始时间（北京时间）</span><strong>{stampText(data.opensAt)}</strong><small>到点后页面会自动检查开放状态</small></div>}
   <p className="muted">{data.state==='scheduled'?'请在开始时间后填写报名表。':data.state==='full'?'本表单已达到收取上限，感谢关注。':'请留意主办方的开放通知。'}</p></div>
  :done?<div className="recruit-success"><Check size={32}/><h1>提交成功</h1><p>你的报名信息已收到，请勿重复提交，可以关闭页面了。</p></div>
  :<div className="recruit-form-body"><h1>{data.form.title}</h1>
   {data.form.description&&<p className="recruit-description">{data.form.description}</p>}
   {(data.remaining!=null||data.closesAt)&&<div className="rc-public-meta">{data.remaining!=null&&<span><Users size={13}/>还剩 {data.remaining} 个名额</span>}{data.closesAt&&<span><Clock size={13}/>{stampText(data.closesAt)} 截止</span>}</div>}
   <form noValidate onSubmit={submit}>
    <FormFields form={data.form} answers={answers} setAnswers={update} errors={errors} disabled={busy}/>
    <Presence>{Object.keys(errors).length>0&&<p role="alert" className="entry-error">还有 {Object.keys(errors).length} 项没有填好，已在上方标出。</p>}</Presence>
    <Presence>{error&&<p role="alert" className="entry-error">{error}</p>}</Presence>
    <button className="primary wide" disabled={busy}>{busy?'正在提交…':'提交报名'}<Check size={16}/></button>
   </form></div>
 }</Presence></section></main>;
}

type View={name:'list'}|{name:'edit',slot?:string}|{name:'results',slot:string};
export default function RecruitmentManager(){
 const[data,setData]=useState<Item>({forms:[],routes:[],versions:[],responses:[]}),[loaded,setLoaded]=useState(false),[view,setView]=useState<View>({name:'list'}),[busy,setBusy]=useState(false),[error,setError]=useState(''),[notice,setNotice]=useState(''),[highlight,setHighlight]=useState('');
 const load=()=>api('/admin/recruit/data').then(x=>{setData(x);setLoaded(true);return x});
 useEffect(()=>{load().catch(e=>setError(e.message))},[]);
 const counts=useMemo(()=>{const m=new Map<string,number>();for(const r of data.responses)m.set(r.slot,(m.get(r.slot)||0)+1);return m},[data.responses]);
 async function action(path:string,payload:Item){
  if(busy)return false;setBusy(true);setError('');
  try{const r=await api(path,payload);await load();return r}catch(e:any){setError(e.message);return false}finally{setBusy(false)}
 }
 const route=view.name==='list'?null:data.routes.find((r:Item)=>r.slot===('slot' in view?view.slot:''))||null;
 function go(next:View){setView(next);setError('');setNotice('');window.scrollTo({top:0})}
 return <div className="rc-manager">
  <Presence>{error&&view.name!=='edit'&&<p className="entry-error" role="alert">{error}</p>}</Presence>
  <Presence>{notice&&<p role="status" className="recruit-message">{notice}</p>}</Presence>
  <Presence k={view.name+':'+('slot' in view?view.slot||'':'')}><div className="rc-view">
  {view.name==='list'&&<div className="section-head rc-head"><div><h2>招募表单</h2><p className="muted">创建报名表、分享链接、查看名单</p></div></div>}
  {view.name==='list'&&<RecruitList routes={data.routes} counts={counts} loaded={loaded} busy={busy} highlight={highlight}
   onNew={()=>go({name:'edit'})} onEdit={slot=>go({name:'edit',slot})} onResults={slot=>go({name:'results',slot})}
   onToggle={async(r)=>{const ok=await action('/admin/recruit/toggle',{slot:r.slot,enabled:!r.enabled});if(ok)setNotice(r.enabled?'已暂停，打开链接的人会看到「报名已暂停」。':'已重新开放报名。')}}
   onArchive={async(r)=>{if(!confirm('归档「'+r.name+'」？\n\n链接会立即失效，这个报名和已收到的名单将不再显示在这里（数据仍保留在服务器备份中）。'))return;const ok=await action('/admin/recruit/archive',{slot:r.slot,_rev:r._rev});if(ok)setNotice('已归档。')}}/>}
  {view.name==='edit'&&(view.slot&&!route?<p className="compact-empty">这个报名不存在或已归档。<button className="text-btn" onClick={()=>go({name:'list'})}>返回列表</button></p>
   :<RecruitEditor key={route?.slot||'new'} route={route} version={route?data.versions.find((v:Item)=>v.id===route.versionId)||null:null} count={route?counts.get(route.slot)||0:0} busy={busy} error={error}
    onBack={()=>go({name:'list'})}
    onSave={async(payload)=>{const r=await action('/admin/recruit/campaign',payload);if(!r)return false;setView({name:'list'});setHighlight(r.slot);setNotice(payload.slot?(r.published?'已保存并更新线上表单，已收到的报名不受影响。':'已保存。'):'已创建并发布，链接可以分享了。');window.scrollTo({top:0});return true}}/>)}
  {view.name==='results'&&(route?<RecruitResults route={route} responses={data.responses.filter((r:Item)=>r.slot===route.slot)} onBack={()=>go({name:'list'})} onEdit={()=>go({name:'edit',slot:route.slot})}/>
   :<p className="compact-empty">这个报名不存在或已归档。<button className="text-btn" onClick={()=>go({name:'list'})}>返回列表</button></p>)}
  </div></Presence>
 </div>;
}
