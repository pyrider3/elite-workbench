import {useEffect,useRef,useState} from 'react';
import {mountDotMatrix,type DMInfo} from './dotmatrix/engine';
import {campusCalendar} from '../lib/calendar.js';
import {doorContact} from '../lib/door-contacts.js';
import './dotmatrix/dotmatrix.css';

// 顶部日期卡 → 点阵屏。数据全部来自“今天谁在值班”用的 /dashboard（今天的班次和到岗记录），
// 开门人来自网站已有的 door-contacts，周数来自 campusCalendar；不写死任何姓名。
type Shift={id:string,date:string,site:string,start:string,end:string,names:string[],leaves?:string[],enabled?:boolean};
type Row={shiftId:string,name:string,status:string,checkin?:number|null,override?:{status?:string}|null};
type Dash={date:string,serverTime?:number,shifts:Shift[],attendance:Row[]}|null;

const fmt=new Intl.DateTimeFormat('zh-CN',{timeZone:'Asia/Shanghai',month:'numeric',day:'numeric',weekday:'short',hour:'2-digit',minute:'2-digit',second:'2-digit',hour12:false});
const bjDate=(now:number)=>new Date(now+28800000).toISOString().slice(0,10);
const at=(date:string,time:string)=>Date.parse(date+'T'+time+':00+08:00');
const OFF_DUTY=new Set(['leave','cancelled','absent']);

export function dutyInfo(now:number,data:Dash,sites:readonly string[]):Pick<DMInfo,'on'|'next'>{
 const today=bjDate(now);
 if(!data||data.date!==today||!Array.isArray(data.shifts))return {on:null,next:null};
 const rows=data.attendance||[];
 // 有人、没停班、不是全员请假的班次才算
 const live=data.shifts.filter(s=>s.enabled!==false&&s.date===today&&s.names.some(n=>!s.leaves?.includes(n)));
 const ongoing=live.filter(s=>at(s.date,s.start)<=now&&now<at(s.date,s.end));
 let on:DMInfo['on']=null;
 if(ongoing.length){
  const per=new Map<string,Set<string>>(sites.map(x=>[x,new Set<string>()]));
  for(const s of ongoing)for(const n of s.names){
   const r=rows.find(r=>r.shiftId===s.id&&r.name===n);if(!r)continue;
   const st=r.override?.status??r.status;
   if(r.checkin&&!OFF_DUTY.has(st)){if(!per.has(s.site))per.set(s.site,new Set());per.get(s.site)!.add(n)}
  }
  const list=[...per].map(([name,set])=>({name,n:set.size}));
  on={total:list.reduce((a,x)=>a+x.n,0),sites:list};
 }
 const upcoming=live.filter(s=>at(s.date,s.start)>now).sort((a,b)=>a.start.localeCompare(b.start));
 let next:DMInfo['next']=null;
 if(upcoming.length){
  const n=upcoming[0],cur=ongoing.slice().sort((a,b)=>a.end.localeCompare(b.end))[0];
  const pct=cur?Math.max(0,Math.min(1,(now-at(cur.date,cur.start))/(at(cur.date,cur.end)-at(cur.date,cur.start)))):null;
  next={start:n.start,left:Math.max(1,Math.ceil((at(n.date,n.start)-now)/60000)),pct};
 }
 return {on,next};
}

let booted=false;
export default function DotMatrix({data,sites}:{data:Dash,sites:readonly string[]}){
 const scr=useRef<HTMLDivElement>(null),cv=useRef<HTMLCanvasElement>(null),gl=useRef<HTMLCanvasElement>(null);
 const src=useRef<{data:Dash,offset:number}>({data:null,offset:0});
 const api=useRef<{refresh:()=>void}|null>(null);
 const [aria,setAria]=useState(''),[still,setStill]=useState(false);
 // 用服务器时间校正本机时钟（只在刚拿到数据时取一次差值）
 useEffect(()=>{src.current.data=data;const o=data?.serverTime?data.serverTime-Date.now():0;src.current.offset=Math.abs(o)<600000?o:0;api.current?.refresh()},[data]);
 useEffect(()=>{
  let reduced=false;try{reduced=matchMedia('(prefers-reduced-motion: reduce)').matches||localStorage.getItem('jy_motion')==='off'}catch{}setStill(reduced);
  const getInfo=(t:number):DMInfo=>{
   const now=t+src.current.offset,p=fmt.formatToParts(new Date(now)),g=(k:string)=>p.find(x=>x.type===k)?.value||'';
   const date=bjDate(now),door=(doorContact(date) as {name?:string}|undefined)?.name||null;
   return {mo:+g('month'),d:+g('day'),wd:g('weekday'),h:+g('hour')%24,mi:+g('minute'),s:+g('second'),date,y:+date.slice(0,4),week:campusCalendar(date).semesterWeek,door,...dutyInfo(now,src.current.data,sites)};
  };
  const m=mountDotMatrix(scr.current!,cv.current!,gl.current!,getInfo,{reduced,boot:!booted,onLabel:(name,a)=>{scr.current?.setAttribute('data-screen',name);setAria(a)}});
  booted=true;api.current=m;
  return()=>{api.current=null;m.destroy()};
 },[sites]);
 return <section className="semester-card dm-card">
  <div className="dm-scr" ref={scr} tabIndex={still?-1:0} role="group" aria-roledescription="点阵屏" aria-label={aria+(still?'':'。点按或左右滑动切换，长按播放小动画')} data-no-press>
   <canvas ref={cv} aria-hidden="true"/><canvas className="dm-glow" ref={gl} aria-hidden="true"/>
  </div>
 </section>;
}
