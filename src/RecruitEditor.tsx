import {useLayoutEffect,useRef,useState} from 'react';
import {Presence,FlipList,play,tf,sp} from './motion/presence';
import {ArrowLeft,ArrowUp,ArrowDown,X,Plus,Eye,Users,Clock} from 'lucide-react';
import Select from './Select';
import FormFields from './RecruitFormFields';
import {entrancePath,randomSlug} from './recruit-api';
import type {Item} from './recruit-api';
import {CHOICE_TYPES,checkDraft,hasErrors,cleanOptions,toInputTime,fromInputTime} from '../lib/recruit-ui.js';
import type {DraftErrors} from '../lib/recruit-ui.js';

type Field={id:string,label:string,type:string,required:boolean,options:string[]};
type Draft={title:string,description:string,fields:Field[],enabled:boolean,opensAt:number|null,closesAt:number|null,maxResponses:string,slug:string};
const TYPES:[string,string][]=[['text','短文本'],['textarea','长文本'],['phone','电话'],['email','邮箱'],['number','数字'],['radio','单选'],['checkbox','多选'],['select','下拉选择']];
const PRESETS:Omit<Field,'id'>[]=[
 {label:'姓名',type:'text',required:true,options:[]},
 {label:'联系电话',type:'phone',required:true,options:[]},
 {label:'微信号',type:'text',required:false,options:[]},
 {label:'学院 / 专业',type:'text',required:false,options:[]},
 {label:'年级',type:'select',required:false,options:['大一','大二','大三','大四','研究生']},
 {label:'性别',type:'radio',required:false,options:['男','女']},
 {label:'自我介绍',type:'textarea',required:false,options:[]},
];
const field=(preset:Omit<Field,'id'>):Field=>({...preset,options:[...preset.options],id:crypto.randomUUID()});
const blank=():Draft=>({title:'',description:'',fields:PRESETS.slice(0,2).map(field),enabled:true,opensAt:null,closesAt:null,maxResponses:'',slug:randomSlug()});
function fromLive(route:Item,version:Item|null):Draft{
 const base=blank();
 return {...base,title:version?.title||route.name,description:version?.description||'',fields:version?version.fields.map((f:Item)=>({id:f.id,label:f.label,type:f.type,required:!!f.required,options:[...(f.options||[])]})):base.fields,enabled:route.enabled!==false,opensAt:route.opensAt||null,closesAt:route.closesAt||null,maxResponses:route.maxResponses?String(route.maxResponses):'',slug:route.slug};
}
// 23:59 Beijing time, `days` days from now.
const endOfDay=(days:number)=>fromInputTime(toInputTime(Date.now()+days*86400000).slice(0,10)+'T23:59');
function Switch({checked,onChange,children}:{checked:boolean,onChange:(v:boolean)=>void,children:React.ReactNode}){
 return <label className="rc-switch"><input type="checkbox" role="switch" checked={checked} onChange={e=>onChange(e.target.checked)}/><span aria-hidden="true"/>{children}</label>;
}

export default function RecruitEditor({route,version,count,busy,error,onSave,onBack}:{route:Item|null,version:Item|null,count:number,busy:boolean,error:string,onSave:(payload:Item)=>Promise<boolean>,onBack:()=>void}){
 const isNew=!route,initial=useRef<Draft>(route?fromLive(route,version):blank()),[draft,setDraft]=useState<Draft>(initial.current),[timed,setTimed]=useState(!!(draft.opensAt||draft.closesAt)),[errors,setErrors]=useState<DraftErrors>({fields:{}}),[showPreview,setShowPreview]=useState(false),[previewAnswers,setPreviewAnswers]=useState<Record<string,any>>({});
 const grid=useRef<HTMLDivElement>(null),firstToggle=useRef(true);
 useLayoutEffect(()=>{if(firstToggle.current){firstToggle.current=false;return}const pane=grid.current?.querySelector(showPreview?'.rc-preview-pane':'.rc-editor-main');play(pane,[{opacity:0,...tf(showPreview?14:-14,0)},{opacity:1,...tf(0,0)}],sp('soft'))},[showPreview]);
 const dirty=JSON.stringify(draft)!==JSON.stringify(initial.current)||timed!==!!(initial.current.opensAt||initial.current.closesAt);
 const change=(patch:Partial<Draft>)=>setDraft(d=>({...d,...patch}));
 const setField=(id:string,patch:Partial<Field>)=>change({fields:draft.fields.map(f=>f.id===id?{...f,...patch}:f)});
 const move=(i:number,step:number)=>{const fields=[...draft.fields];[fields[i],fields[i+step]]=[fields[i+step],fields[i]];change({fields})};
 const has=(label:string)=>draft.fields.some(f=>f.label===label);
 const link=location.origin+entrancePath(draft.slug||'…');
 function back(){if(dirty&&!confirm('还有修改没有保存，确定离开吗？'))return;onBack()}
 async function save(){
  const effective={...draft,opensAt:timed?draft.opensAt:null,closesAt:timed?draft.closesAt:null},found=checkDraft(effective);
  setErrors(found);
  if(hasErrors(found)){
   const id=found.title?'rc-title':found.general?'rc-general':Object.keys(found.fields).length?'rc-f-'+draft.fields.find(f=>found.fields[f.id])!.id:found.time?'rc-time':'rc-max';
   requestAnimationFrame(()=>{const el=document.getElementById(id);el?.scrollIntoView({block:'center',behavior:'smooth'});(el?.querySelector('input,textarea,button') as HTMLElement|null)?.focus({preventScroll:true})});
   return;
  }
  await onSave({slot:route?.slot,_rev:route?._rev,title:draft.title.trim(),description:draft.description.trim(),fields:draft.fields.map(f=>({id:f.id,label:f.label.trim(),type:f.type,required:f.required,options:CHOICE_TYPES.includes(f.type)?cleanOptions(f.options):[]})),enabled:draft.enabled,opensAt:effective.opensAt,closesAt:effective.closesAt,maxResponses:draft.maxResponses.trim()===''?null:Number(draft.maxResponses),slug:draft.slug.trim()});
 }
 const preview={title:draft.title||'未命名报名',description:draft.description,fields:draft.fields.map(f=>({...f,options:cleanOptions(f.options)}))};
 return <div className="rc-editor">
  <div className="rc-editor-head"><button type="button" className="rc-back" onClick={back}><ArrowLeft size={15}/>返回</button><h2>{isNew?'新建报名':'编辑报名'}</h2><button type="button" className="rc-preview-toggle" aria-pressed={showPreview} onClick={()=>setShowPreview(v=>!v)}><Eye size={14}/>{showPreview?'返回编辑':'预览'}</button></div>
  {!isNew&&<p className="rc-note">改完点「保存修改」就会立即更新线上表单；已经收到的 {count} 份报名不受影响。</p>}
  <div ref={grid} className={'rc-editor-grid'+(showPreview?' show-preview':'')}>
   <div className="rc-editor-main">
    <section className="rc-section">
     <h3><b>1</b>报名内容</h3>
     <label className="field" id="rc-title"><span>报名标题</span><input value={draft.title} maxLength={100} placeholder="例如：第十五期就业大讲堂志愿者" onChange={e=>change({title:e.target.value})} aria-invalid={!!errors.title}/><Presence>{errors.title&&<small className="rc-error" role="alert">{errors.title}</small>}</Presence></label>
     <label className="field"><span>说明（选填，会显示在表单顶部）</span><textarea rows={3} maxLength={2000} value={draft.description} placeholder="时间、地点、要求等" onChange={e=>change({description:e.target.value})}/></label>
    </section>
    <section className="rc-section">
     <h3><b>2</b>要填写的信息</h3>
     <div className="rc-presets" aria-label="快速添加"><span>快速添加</span>{PRESETS.map(p=><button type="button" key={p.label} disabled={has(p.label)||draft.fields.length>=40} onClick={()=>change({fields:[...draft.fields,field(p)]})}><Plus size={12}/>{p.label}</button>)}</div>
     <div id="rc-general"><Presence>{errors.general&&<p className="rc-error" role="alert">{errors.general}</p>}</Presence></div>
     <FlipList className="rc-fields">{draft.fields.map((f,i)=><article className={'rc-field'+(errors.fields[f.id]?' has-error':'')} id={'rc-f-'+f.id} key={f.id}>
      <div className="rc-field-row">
       <div className="rc-order"><button type="button" aria-label={'上移「'+f.label+'」'} disabled={i===0} onClick={()=>move(i,-1)}><ArrowUp size={13}/></button><button type="button" aria-label={'下移「'+f.label+'」'} disabled={i===draft.fields.length-1} onClick={()=>move(i,1)}><ArrowDown size={13}/></button></div>
       <input aria-label={'第'+(i+1)+'个问题的名称'} value={f.label} maxLength={100} placeholder="问题名称，例如：姓名" onChange={e=>setField(f.id,{label:e.target.value})}/>
       <Select aria-label={'第'+(i+1)+'个问题的类型'} value={f.type} onChange={e=>setField(f.id,{type:e.target.value})}>{TYPES.map(([v,l])=><option key={v} value={v}>{l}</option>)}</Select>
       <label className="rc-required"><input type="checkbox" checked={f.required} onChange={e=>setField(f.id,{required:e.target.checked})}/>必填</label>
       <button type="button" className="rc-remove" aria-label={'删除「'+f.label+'」'} onClick={()=>change({fields:draft.fields.filter(x=>x.id!==f.id)})}><X size={15}/></button>
      </div>
      <Presence>{CHOICE_TYPES.includes(f.type)&&<textarea className="rc-options" rows={Math.min(6,Math.max(3,f.options.length+1))} aria-label={'第'+(i+1)+'个问题的选项'} placeholder={'每行写一个选项，例如：\n办公室\n实践部'} value={f.options.join('\n')} onChange={e=>setField(f.id,{options:e.target.value.split('\n')})}/>}</Presence>
      <Presence>{errors.fields[f.id]&&<small className="rc-error" role="alert">{errors.fields[f.id]}</small>}</Presence>
     </article>)}</FlipList>
     <button type="button" className="rc-add" disabled={draft.fields.length>=40} onClick={()=>change({fields:[...draft.fields,field({label:'',type:'text',required:false,options:[]})]})}><Plus size={14}/>添加自定义问题</button>
    </section>
    <section className="rc-section">
     <h3><b>3</b>开放设置</h3>
     <Switch checked={draft.enabled} onChange={v=>change({enabled:v})}>接受报名{!draft.enabled&&<em>（已暂停，打开链接会看到「报名已暂停」）</em>}</Switch>
     <Switch checked={timed} onChange={v=>{setTimed(v);if(!v)change({opensAt:null,closesAt:null})}}>限定报名时间</Switch>
     <Presence>{timed&&<div className="rc-time" id="rc-time">
      <label className="field"><span><Clock size={12}/>开始时间（不填 = 立即开始）</span><input type="datetime-local" step={60} value={toInputTime(draft.opensAt)} onChange={e=>change({opensAt:fromInputTime(e.target.value)})}/></label>
      <label className="field"><span><Clock size={12}/>截止时间（不填 = 手动关闭）</span><input type="datetime-local" step={60} value={toInputTime(draft.closesAt)} onChange={e=>change({closesAt:fromInputTime(e.target.value)})}/></label>
      <div className="rc-quick"><span>快速设置截止：</span>{[['今晚 23:59',0],['3 天后',3],['1 周后',7]].map(([l,d])=><button type="button" key={String(l)} onClick={()=>change({closesAt:endOfDay(Number(d))})}>{l}</button>)}</div>
      <small className="muted">时间均为北京时间。{errors.time&&<b className="rc-error"> {errors.time}</b>}</small>
     </div>}</Presence>
     <label className="field" id="rc-max"><span><Users size={12}/>名额上限（不填 = 不限）</span><input type="number" inputMode="numeric" min={1} max={100000} step={1} placeholder="不限" value={draft.maxResponses} onChange={e=>change({maxResponses:e.target.value})}/>
      <small className="muted">按所有人累计，满了自动停止；修改表单不会让名额清零。{!isNew&&<> 目前已报名 {count} 人。</>}</small><Presence>{errors.max&&<small className="rc-error" role="alert">{errors.max}</small>}</Presence></label>
    </section>
    <section className="rc-section">
     <h3><b>4</b>分享链接</h3>
     <p className="rc-link-preview">{decodeURI(link)}</p>
     <details className="rc-custom-link"><summary>自定义链接后缀{!isNew&&'（修改后，旧链接和旧二维码会失效）'}</summary>
      <div className="entrance-slug"><span>/baoming/</span><input aria-label="链接后缀" maxLength={60} value={draft.slug} onChange={e=>change({slug:e.target.value})}/></div>
      <small className="muted">1 至 60 个文字、字母、数字、短横线或下划线。</small>
     </details>
    </section>
   </div>
   <aside className="rc-preview-pane" aria-label="预览"><div className="rc-preview"><span className="rc-preview-tag">预览（不会提交）</span><h1>{preview.title}</h1>{preview.description&&<p className="recruit-description">{preview.description}</p>}<FormFields form={preview} answers={previewAnswers} setAnswers={setPreviewAnswers}/><button type="button" className="primary wide" disabled>提交报名</button></div></aside>
  </div>
  <div className="rc-savebar">
   <span className={'rc-savebar-state'+(dirty?' dirty':'')}>{error?<b className="rc-error" role="alert">{error}</b>:dirty?'有未保存的修改':isNew?'填好后点右侧按钮发布':'已是最新'}</span>
   <button type="button" onClick={back}>取消</button>
   <button type="button" className="primary" disabled={busy||(!isNew&&!dirty)} onClick={()=>void save()}>{busy?'正在保存…':isNew?'创建并发布':'保存修改'}</button>
  </div>
 </div>;
}
