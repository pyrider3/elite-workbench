import Select from './Select';
import {Presence} from './motion/presence';
import type {Item} from './recruit-api';

type Answers=Record<string,any>;
export default function FormFields({form,answers,setAnswers,errors={},disabled=false}:{form:Item,answers:Answers,setAnswers:(answers:Answers)=>void,errors?:Record<string,string>,disabled?:boolean}){
 const set=(id:string,value:unknown)=>setAnswers({...answers,[id]:value});
 return <>{form.fields.map((f:Item)=>{
  const error=errors[f.id],value=answers[f.id];
  return <fieldset className={'recruit-public-field'+(error?' has-error':'')} id={'rf-'+f.id} key={f.id}>
   <legend>{f.label}{f.required&&<span> *</span>}</legend>
   {['radio','checkbox'].includes(f.type)?<div className="recruit-choices">{f.options.map((option:string)=><label key={option}><input type={f.type} name={f.id} disabled={disabled} checked={f.type==='checkbox'?(value||[]).includes(option):value===option} onChange={e=>set(f.id,f.type==='checkbox'?(e.target.checked?[...(value||[]),option]:(value||[]).filter((x:string)=>x!==option)):option)}/>{option}</label>)}</div>
   :f.type==='select'?<Select aria-label={f.label} disabled={disabled} value={value||''} onChange={e=>set(f.id,e.target.value)}><option value="">请选择</option>{f.options.map((x:string)=><option key={x}>{x}</option>)}</Select>
   :f.type==='textarea'?<textarea aria-label={f.label} maxLength={2000} rows={3} value={value||''} disabled={disabled} onChange={e=>set(f.id,e.target.value)}/>
   :<input aria-label={f.label} type={f.type==='phone'?'tel':f.type==='email'?'email':f.type==='number'?'number':'text'} inputMode={f.type==='number'?'decimal':undefined} maxLength={2000} value={value||''} disabled={disabled} onChange={e=>set(f.id,e.target.value)}/>}
   <Presence>{error&&<p className="rc-field-error" role="alert">{error}</p>}</Presence>
  </fieldset>;
 })}</>;
}
