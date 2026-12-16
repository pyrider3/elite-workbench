import {useEffect,useState} from 'react';
import QRCode from 'qrcode';
import {Plus,Copy,Download,QrCode,Pencil,Pause,Play,Archive,Clock,Users,ClipboardList} from 'lucide-react';
import {copyText} from './clipboard';
import {Presence,FlipList} from './motion/presence';

import {entrancePath} from './recruit-api';
import type {Item} from './recruit-api';
import {entranceStatus,describeWindow} from '../lib/recruit-ui.js';

function Share({route,ref}:{route:Item,ref?:any}){
 const url=location.origin+entrancePath(route.slug),[image,setImage]=useState(''),[message,setMessage]=useState('');
 useEffect(()=>{let active=true;setImage('');QRCode.toDataURL(url,{width:360,margin:3,errorCorrectionLevel:'M'}).then(v=>{if(active)setImage(v)}).catch(()=>{if(active)setMessage('二维码生成失败，请刷新重试')});return()=>{active=false}},[url]);
 const fileName=(String(route.name).replace(/[\\/:*?"<>|]/g,'_')||'报名')+'-二维码.png';
 return <div className="rc-share" ref={ref}>
  <Presence variant="pop" flow={false}>{image&&<img className="rc-qr" src={image} alt={route.name+'的报名二维码'}/>}</Presence>
  <div className="rc-share-body">
   <a href={url} target="_blank" rel="noreferrer">{decodeURI(url)}</a>
   <div className="rc-share-actions">
    <button type="button" onClick={()=>void copyText(url).then(()=>setMessage('链接已复制')).catch(()=>setMessage('请长按上方链接复制'))}><Copy size={14}/>复制链接</button>
    {image&&<a className="rc-button" href={image} download={fileName}><Download size={14}/>保存二维码</a>}
   </div>
   <Presence>{message&&<small role="status">{message}</small>}</Presence>
  </div>
 </div>;
}

function Card({route,count,now,busy,shared,onShare,onEdit,onResults,onToggle,onArchive}:{route:Item,count:number,now:number,busy:boolean,shared:boolean,onShare:()=>void,onEdit:()=>void,onResults:()=>void,onToggle:()=>void,onArchive:()=>void}){
 const status=entranceStatus(route,count,now),max=route.maxResponses,percent=max?Math.min(100,Math.round(count/max*100)):0;
 return <article className={'rc-card is-'+status.key}>
  <header><h3>{route.name}</h3><span className={'rc-status '+status.key}>{status.label}</span></header>
  <p className="rc-meta"><Clock size={13}/>{describeWindow(route)}</p>
  <div className="rc-count"><div><strong>{count}</strong><span>{max?' / '+max+' 人':' 人已报名'}</span></div>{max?<i aria-hidden="true"><b style={{width:percent+'%'}}/></i>:null}</div>
  <div className="rc-card-actions">
   <button type="button" className="primary" onClick={onResults}><Users size={14}/>查看名单</button>
   <button type="button" onClick={onShare} aria-expanded={shared}><QrCode size={14}/>分享</button>
   <button type="button" onClick={onEdit}><Pencil size={14}/>编辑</button>
   <button type="button" disabled={busy} onClick={onToggle}>{route.enabled?<><Pause size={14}/>暂停</>:<><Play size={14}/>开放</>}</button>
  </div>
  <Presence>{shared&&<Share route={route}/>}</Presence>
  <button type="button" className="rc-archive" disabled={busy} onClick={onArchive}><Archive size={12}/>归档</button>
 </article>;
}

export default function RecruitList({routes,counts,loaded,busy,highlight,onNew,onEdit,onResults,onToggle,onArchive}:{routes:Item[],counts:Map<string,number>,loaded:boolean,busy:boolean,highlight:string,onNew:()=>void,onEdit:(slot:string)=>void,onResults:(slot:string)=>void,onToggle:(route:Item)=>void,onArchive:(route:Item)=>void}){
 const[now]=useState(Date.now),[shared,setShared]=useState(highlight),count=(r:Item)=>counts.get(r.slot)||0,rank:Record<string,number>={open:0,scheduled:1,full:2,paused:3,draft:3,closed:4},sorted=[...routes].sort((a,b)=>rank[entranceStatus(a,count(a),now).key]-rank[entranceStatus(b,count(b),now).key]||(b.createdAt||0)-(a.createdAt||0));
 const ended=sorted.filter(r=>entranceStatus(r,count(r),now).key==='closed'),current=sorted.filter(r=>!ended.includes(r));
 const card=(r:Item)=><Card key={r.slot} route={r} count={count(r)} now={now} busy={busy} shared={shared===r.slot} onShare={()=>setShared(shared===r.slot?'':r.slot)} onEdit={()=>onEdit(r.slot)} onResults={()=>onResults(r.slot)} onToggle={()=>onToggle(r)} onArchive={()=>onArchive(r)}/>;
 return <>
  <div className="rc-toolbar"><button type="button" className="primary" onClick={onNew}><Plus size={15}/>新建报名</button></div>
  <Presence k={!loaded?'load':!routes.length?'none':'list'}>{!loaded?<p className="compact-empty">正在读取…</p>
  :!routes.length?<div className="rc-empty"><ClipboardList size={30}/><h3>还没有报名</h3><p>点「新建报名」，写好要填的信息，就能得到一个链接和二维码发给大家。</p><button type="button" className="primary" onClick={onNew}><Plus size={15}/>新建第一个报名</button></div>
  :<div className="rc-list-body">
   {current.length?<FlipList className="rc-grid">{current.map(card)}</FlipList>:<p className="compact-empty">目前没有进行中的报名。</p>}
   {ended.length>0&&<details className="rc-ended" open={!current.length}><summary>已结束的报名（{ended.length}）</summary><FlipList className="rc-grid">{ended.map(card)}</FlipList></details>}
  </div>}</Presence>
 </>;
}
