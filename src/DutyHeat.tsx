import {useEffect,useRef} from 'react';
import './heat/heat.js';

type HeatRecord={date:string,shifts:number,hours:number,label?:string,time?:string};

// records: null = 没选姓名；undefined = 正在读取，保持当前画面不动
export default function DutyHeat({records}:{records:HeatRecord[]|null|undefined}){
  const host=useRef<HTMLDivElement>(null),heat=useRef<any>(null);
  const key=records===undefined?'loading':JSON.stringify(records);
  useEffect(()=>{
    if(!host.current||records===undefined)return;
    if(!heat.current){heat.current=(window as any).JYHeat.mount(host.current,{since:'2026-10-11',records});(window as any).__heat=heat.current}
    else heat.current.update({records});
  },[key]);
  useEffect(()=>()=>{heat.current?.destroy();heat.current=null;(window as any).__heat=null},[]);
  return <div id="duty-heat" ref={host}/>;
}
