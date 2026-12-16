import {useMemo,useState} from 'react';
import {ArrowLeft,Download,Search,Pencil} from 'lucide-react';
import type {Item} from './recruit-api';
import {buildTable,filterRows,entranceStatus} from '../lib/recruit-ui.js';
import {Presence} from './motion/presence';

const PAGE=20;
const stamp=(ms:number)=>new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'numeric',day:'numeric',hour:'2-digit',minute:'2-digit',hourCycle:'h23'}).format(new Date(ms));
// A leading = + - @ would be run as a formula by spreadsheet apps, so it is neutralised.
const csvCell=(v:string)=>'"'+v.replace(/^[=+@-]/,"'").replaceAll('"','""')+'"';

export default function RecruitResults({route,responses,onBack,onEdit}:{route:Item,responses:Item[],onBack:()=>void,onEdit:()=>void}){
 const[query,setQuery]=useState(''),[page,setPage]=useState(1),table=useMemo(()=>buildTable(responses),[responses]),rows=filterRows(table.rows,query),pages=Math.max(1,Math.ceil(rows.length/PAGE)),current=Math.min(page,pages);
 const status=entranceStatus(route,responses.length,Date.now()),max=route.maxResponses;
 function exportCsv(){
  const lines=[['提交时间（北京时间）',...table.columns.map(c=>c.label)],...rows.map(r=>[new Date(r.createdAt).toLocaleString('zh-CN',{timeZone:'Asia/Shanghai',hour12:false}),...r.cells])];
  const a=document.createElement('a'),url=URL.createObjectURL(new Blob(['﻿'+lines.map(l=>l.map(csvCell).join(',')).join('\r\n')],{type:'text/csv;charset=utf-8'}));
  a.href=url;a.download=(String(route.name).replace(/[\\/:*?"<>|]/g,'_')||'报名')+'-名单.csv';a.click();URL.revokeObjectURL(url);
 }
 return <div className="rc-results">
  <div className="rc-editor-head"><button type="button" className="rc-back" onClick={onBack}><ArrowLeft size={15}/>返回</button><h2>{route.name}</h2><span className={'rc-status '+status.key}>{status.label}</span></div>
  <div className="rc-results-bar">
   <div className="rc-results-total"><strong>{responses.length}</strong><span>{max?' / '+max+' 人':' 人已报名'}</span></div>
   <label className="rc-search"><Search size={14}/><input aria-label="搜索名单" placeholder="搜索姓名、电话等" value={query} onChange={e=>{setQuery(e.target.value);setPage(1)}}/></label>
   <button type="button" disabled={!rows.length} onClick={exportCsv}><Download size={14}/>导出{query.trim()?'搜索结果':'名单'}</button>
   <button type="button" onClick={onEdit}><Pencil size={14}/>编辑报名</button>
  </div>
  <Presence k={!responses.length?'none':!rows.length?'nomatch':'table'+current}>{!responses.length?<p className="rc-empty-note">还没有人报名。把链接或二维码发出去，报名的人会实时出现在这里。</p>
  :!rows.length?<p className="rc-empty-note">没有找到包含「{query.trim()}」的报名。</p>
  :<div className="rc-table-wrap"><table className="rc-table"><thead><tr><th>#</th><th>提交时间</th>{table.columns.map(c=><th key={c.key}>{c.label}</th>)}</tr></thead>
   <tbody>{rows.slice((current-1)*PAGE,current*PAGE).map((r,i)=><tr key={r.id}><td>{rows.length-((current-1)*PAGE+i)}</td><td className="rc-time-cell">{stamp(r.createdAt)}</td>{r.cells.map((c,j)=><td key={j}>{c||'—'}</td>)}</tr>)}</tbody></table></div>}</Presence>
  {pages>1&&<div className="rc-pager"><button type="button" disabled={current<=1} onClick={()=>setPage(current-1)}>上一页</button><span>{current} / {pages}</span><button type="button" disabled={current>=pages} onClick={()=>setPage(current+1)}>下一页</button></div>}
 </div>;
}
