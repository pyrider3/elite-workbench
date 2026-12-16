import {useState} from 'react';
import {Presence,FlipList} from './motion/presence';

import {Check,Plus,ShieldCheck,Sparkles,X} from 'lucide-react';

type RecordDraft={name:string;hours:string|number;event:string;note:string;_k?:string};

const PRESET_HOURS=[0.5,1,1.5,2,3];

function splitNames(raw:string){
  return raw
    .split(/[、,，;；\s]+/)
    .map(s=>s.trim())
    .filter(Boolean);
}

export default function DirectVolunteerModal({
  busy,
  onRecognize,
  onSubmit,
}:{
  busy:boolean;
  onRecognize:(text:string)=>Promise<{records:RecordDraft[];engine:string}>;
  onSubmit:(payload:{records:Array<{name:string;hours:number;event:string;note:string}>;reviewNote?:string})=>Promise<boolean>;
}){
  const [mode,setMode]=useState<'manual'|'ai'>('manual');
  const [namesText,setNamesText]=useState('');
  const [hours,setHours]=useState('1');
  const [event,setEvent]=useState('');
  const [note,setNote]=useState('');
  const [reviewNote,setReviewNote]=useState('');
  const [aiText,setAiText]=useState('');
  const [aiRecords,setAiRecords]=useState<RecordDraft[]>([]);
  const [aiEngine,setAiEngine]=useState('');
  const [recognizing,setRecognizing]=useState(false);
  const [submitting,setSubmitting]=useState(false);
  const [error,setError]=useState('');

  const parsedNames=splitNames(namesText);
  const numericHours=Number(hours);
  const manualValid=parsedNames.length>=1&&parsedNames.length<=50&&event.trim().length>0&&Number.isFinite(numericHours)&&numericHours>=0.01&&numericHours<=100;
  const disabled=busy||submitting||recognizing;

  async function handleManualSubmit(e:React.FormEvent){
    e.preventDefault();
    if(disabled)return;
    if(!parsedNames.length){setError('请至少填写一个姓名');return;}
    if(parsedNames.length>50){setError('单次最多录入 50 人');return;}
    if(!event.trim()){setError('请填写活动名称或加时原因');return;}
    if(!Number.isFinite(numericHours)||numericHours<0.01||numericHours>100){setError('时长需在 0.01 至 100 小时之间');return;}
    setError('');
    setSubmitting(true);
    try{
      const records=parsedNames.map(n=>({name:n,hours:numericHours,event:event.trim(),note:note.trim()}));
      await onSubmit({records,reviewNote:reviewNote.trim()||undefined});
    }catch(err:any){
      setError(err?.message||'录入失败，请重试');
    }finally{
      setSubmitting(false);
    }
  }

  async function handleRecognize(e:React.FormEvent){
    e.preventDefault();
    if(disabled||!aiText.trim())return;
    setError('');
    setRecognizing(true);
    setAiRecords([]);
    try{
      const result=await onRecognize(aiText);
      setAiRecords(result.records.map(r=>({name:r.name,hours:String(r.hours),event:r.event,note:r.note||'',_k:crypto.randomUUID()})));
      setAiEngine(result.engine||'AI 识别');
    }catch(err:any){
      setError(err?.message||'AI 识别失败，请重试');
    }finally{
      setRecognizing(false);
    }
  }

  async function handleAiSubmit(e:React.FormEvent){
    e.preventDefault();
    if(disabled||!aiRecords.length)return;
    setError('');
    setSubmitting(true);
    try{
      const records=aiRecords.map(r=>({
        name:String(r.name||'').trim(),
        hours:Number(r.hours),
        event:String(r.event||'').trim(),
        note:String(r.note||'').trim(),
      }));
      await onSubmit({records,reviewNote:reviewNote.trim()||undefined});
    }catch(err:any){
      setError(err?.message||'录入失败，请重试');
    }finally{
      setSubmitting(false);
    }
  }

  const editAiRow=(index:number,key:keyof RecordDraft,value:string)=>{
    setAiRecords(prev=>prev.map((row,i)=>i===index?{...row,[key]:value}:row));
  };

  return <div className="direct-volunteer-form">
    <p className="direct-volunteer-banner"><ShieldCheck size={16}/><span>录入后将直接标记为<strong>已通过</strong>，立即计入个人档案与志愿时长排名，并记入管理操作记录。</span></p>
    <div className="direct-mode-tabs" role="tablist" aria-label="免审批录入方式">
      <button type="button" role="tab" aria-selected={mode==='manual'} aria-pressed={mode==='manual'} disabled={disabled} onClick={()=>{setMode('manual');setError('')}}>手动录入</button>
      <button type="button" role="tab" aria-selected={mode==='ai'} aria-pressed={mode==='ai'} disabled={disabled} onClick={()=>{setMode('ai');setError('')}}><Sparkles size={14}/>AI 批量识别直录</button>
    </div>

    <Presence k={mode}>{mode==='manual'?(
      <form onSubmit={handleManualSubmit}>
        <label className="field">
          <span>姓名（支持多人，用顿号、逗号、空格或换行分隔）</span>
          <textarea
            name="names"
            rows={2}
            required
            maxLength={1200}
            disabled={disabled}
            placeholder="例如：张三、李四、王五"
            value={namesText}
            onChange={e=>{setNamesText(e.target.value);setError('')}}
          />
          <Presence>{parsedNames.length>0&&<small className="direct-names-hint">已识别 {parsedNames.length} 人：{parsedNames.slice(0,8).join('、')}{parsedNames.length>8?' 等':''}</small>}</Presence>
        </label>
        <label className="field">
          <span>时长（小时）</span>
          <input
            name="hours"
            type="number"
            min="0.01"
            max="100"
            step="0.01"
            required
            disabled={disabled}
            value={hours}
            onChange={e=>{setHours(e.target.value);setError('')}}
          />
          <div className="hours-presets" aria-label="快捷时长">
            {PRESET_HOURS.map(h=><button type="button" key={h} aria-pressed={Number(hours)===h} disabled={disabled} onClick={()=>setHours(String(h))}>{h} 小时</button>)}
          </div>
        </label>
        <label className="field">
          <span>活动名称 / 加时原因</span>
          <input
            name="event"
            required
            maxLength={100}
            disabled={disabled}
            placeholder="例如：校园双选会物资搬运"
            value={event}
            onChange={e=>{setEvent(e.target.value);setError('')}}
          />
        </label>
        <label className="field">
          <span>补充说明（选填）</span>
          <input
            name="note"
            maxLength={1000}
            disabled={disabled}
            placeholder="活动日期、地点或具体工作内容"
            value={note}
            onChange={e=>setNote(e.target.value)}
          />
        </label>
        <label className="field">
          <span>直录备注（选填）</span>
          <input
            name="reviewNote"
            maxLength={1000}
            disabled={disabled}
            placeholder="留空默认记录为：管理员免审批直录"
            value={reviewNote}
            onChange={e=>setReviewNote(e.target.value)}
          />
        </label>
        <Presence>{error&&<p className="entry-error" role="alert">{error}</p>}</Presence>
        <button className="primary wide" type="submit" disabled={disabled||!manualValid}>
          <Check size={16}/>{submitting?'正在录入…':parsedNames.length>1?`免审批直接生效（${parsedNames.length} 人）`:'免审批直接生效'}
        </button>
      </form>
    ):(
      <div className="direct-ai-flow">
        <form onSubmit={handleRecognize}>
          <label className="field">
            <span>粘贴活动加时说明</span>
            <textarea
              rows={3}
              required
              maxLength={4000}
              disabled={disabled}
              placeholder="例如：张三、李四在校园双选会搬物资，各加3小时；王五协助签到加1.5小时"
              value={aiText}
              onChange={e=>{setAiText(e.target.value);setError('')}}
            />
          </label>
          <div className="direct-ai-actions">
            <button className="primary" type="submit" disabled={disabled||!aiText.trim()}><Sparkles size={15}/>{recognizing?'正在识别…':'AI 识别名单'}</button>
            <button type="button" disabled={disabled} onClick={()=>setAiRecords(prev=>[...prev,{name:'',hours:'1',event:'',note:'',_k:crypto.randomUUID()}])}><Plus size={15}/>手动加一行</button>
          </div>
        </form>
        <Presence>{error&&<p className="entry-error" role="alert">{error}</p>}</Presence>
        <Presence>{aiRecords.length>0&&<FlipList as="form" className="direct-ai-preview" onSubmit={handleAiSubmit}>
          <div className="direct-ai-preview-head">
            <strong>待直录名单（{aiRecords.length} 条）</strong>
            {aiEngine&&<small className="muted">{aiEngine}</small>}
          </div>
          {aiRecords.map((r,i)=><div className="recognition-record" key={r._k||i}>
            <div className="recognition-fields">
              <label className="field"><span>姓名</span><input value={r.name} maxLength={30} required disabled={disabled} onChange={e=>editAiRow(i,'name',e.target.value)}/></label>
              <label className="field"><span>小时</span><input type="number" min="0.01" max="100" step="0.01" value={r.hours} required disabled={disabled} onChange={e=>editAiRow(i,'hours',e.target.value)}/></label>
              <button type="button" className="icon" aria-label="删除这条记录" disabled={disabled} onClick={()=>setAiRecords(p=>p.filter((_,j)=>j!==i))}><X size={16}/></button>
            </div>
            <label className="field"><span>活动</span><input value={r.event} maxLength={100} required disabled={disabled} onChange={e=>editAiRow(i,'event',e.target.value)}/></label>
            <label className="field"><span>补充说明（选填）</span><input value={r.note} maxLength={1000} disabled={disabled} onChange={e=>editAiRow(i,'note',e.target.value)}/></label>
          </div>)}
          <label className="field">
            <span>直录备注（选填）</span>
            <input name="reviewNote" maxLength={1000} disabled={disabled} placeholder="留空默认记录为：管理员免审批直录" value={reviewNote} onChange={e=>setReviewNote(e.target.value)}/>
          </label>
          <button className="primary wide" type="submit" disabled={disabled||!aiRecords.length}>
            <Check size={16}/>{submitting?'正在录入…':`确认并免审批直接生效（${aiRecords.length} 条）`}
          </button>
        </FlipList>}</Presence>
      </div>
    )}</Presence>
  </div>;
}
