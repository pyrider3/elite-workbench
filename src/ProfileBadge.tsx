import {useEffect,useRef} from 'react';
import './badge/badge.js';
import './badge/pass.css';

type BadgeData={name:string,title:string,total:number,duty:number,count:number,since:string};
const OPTS={skin:'pass',spec:true,strap:{color:'#312e81',ink:'rgba(255,255,255,.72)',stitch:'rgba(255,255,255,.22)'}};

export default function ProfileBadge({data}:{data:BadgeData|null}){
  const host=useRef<HTMLDivElement>(null),badge=useRef<any>(null);
  useEffect(()=>{
    if(!data||!host.current)return;
    if(!badge.current){badge.current=(window as any).JYBadge.mount(host.current,data,OPTS);(window as any).__badge=badge.current}
    else badge.current.update(data);
  },[data?.name,data?.title,data?.total,data?.duty,data?.count,data?.since]);
  useEffect(()=>()=>{badge.current?.destroy();badge.current=null;(window as any).__badge=null},[]);
  return <div id="profile-badge" ref={host} style={{marginBottom:14}}/>;
}
