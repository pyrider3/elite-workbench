/* 菁英工作台 · 进场 / 退场过渡（2026-12-15）
 * 全站统一一种机制：
 *  - <Presence>：包住一个会出现 / 消失 / 被替换的元素。出现时浮现，消失时先播完退场再卸载；
 *    换 k（加载→内容、切日期、切筛选）时旧的绝对定位原地淡出、新的同时淡入，不闪白。
 *    在文档流里出现或消失时，后面的内容用 FLIP 平滑让位。
 *  - useFlipList：列表增删、筛选、排序，留下的项平滑移到新位置，新项错落浮现，删掉的项原地淡出。
 *  - initDetails：全站 <details> 展开 / 收起，内容浮现，下方内容 FLIP 让位，收起先播完再合上。
 * 只动 opacity 和 translate / scale（独立变换属性，和元素原有的 transform、jy-motion 的按压不冲突）。
 * 曲线用 JYMotion.spring 的 snappy / soft / pop；系统「减少动态效果」或 jy_motion=off 时全部跳过。 */
import {cloneElement,isValidElement,useLayoutEffect,useRef,useState} from 'react';
import type {ReactElement,ReactNode,RefObject} from 'react';

type Anim={finished:Promise<unknown>,cancel():void};
type Box={x:number,y:number,w:number,h:number};
const NOOP:Anim={finished:Promise.resolve(),cancel(){}};
const M=()=>(window as any).JYMotion;
const IND=typeof CSS!=='undefined'&&!!CSS.supports&&CSS.supports('translate','1px');
const reduceMq=typeof matchMedia==='function'?matchMedia('(prefers-reduced-motion: reduce)'):null;

export function motionOn(){
 if(!M()||typeof Element==='undefined'||typeof Element.prototype.animate!=='function'||reduceMq?.matches||document.hidden)return false;
 try{if(localStorage.getItem('jy_motion')==='off')return false}catch{}
 return true;
}
export function sp(name:'snappy'|'soft'|'pop',scale=1){
 const s=M()?.spring?.[name];
 return s?{duration:Math.round(s.duration*scale),easing:s.easing as string}:{duration:Math.round(320*scale),easing:'cubic-bezier(.2,.8,.2,1)'};
}
/** translate + scale 关键帧：支持独立变换属性就用 translate/scale，否则退回 transform。 */
export function tf(x:number,y:number,s=1):Keyframe{
 return IND?{translate:`${x}px ${y}px`,scale:String(s)}:{transform:`translate(${x}px,${y}px) scale(${s})`};
}
export function play(el:Element|null|undefined,frames:Keyframe[],o:KeyframeAnimationOptions):Anim{
 if(!el||!motionOn())return NOOP;
 try{const a=el.animate(frames,{fill:'backwards',...o});a.finished.catch(()=>{});return a}catch{return NOOP}
}

type Variant={from:Keyframe,to:Keyframe,out:Keyframe,curve:'snappy'|'soft'|'pop'};
const V:Record<string,Variant>={
 rise:{from:{opacity:0,...tf(0,8,.985)},to:{opacity:1,...tf(0,0,1)},out:{opacity:0,...tf(0,-4,.985)},curve:'soft'},
 pop:{from:{opacity:0,...tf(0,0,.94)},to:{opacity:1,...tf(0,0,1)},out:{opacity:0,...tf(0,0,.94)},curve:'pop'},
 fade:{from:{opacity:0},to:{opacity:1},out:{opacity:0},curve:'soft'},
 drop:{from:{opacity:0,...tf(0,-6,.97)},to:{opacity:1,...tf(0,0,1)},out:{opacity:0,...tf(0,-4,.97)},curve:'snappy'},
 toast:{from:{opacity:0,...tf(0,18,.96)},to:{opacity:1,...tf(0,0,1)},out:{opacity:0,...tf(0,12,.96)},curve:'pop'},
 overlay:{from:{opacity:0},to:{opacity:1},out:{opacity:0},curve:'soft'},
};
/** 进场后打上标记，jy-motion 的整页卡片动画就不会再给它补一遍。 */
function markIn(el:Element){el.setAttribute('data-jym-in','')}

/* ---------- 后面的内容让位（FLIP） ---------- */
const BOUNDARY='main.content,.modal,.roster-export-dialog,.recruit-public,body';
function stacks(p:Element){
 const cs=getComputedStyle(p),d=cs.display;
 if(d.includes('flex'))return cs.flexDirection.startsWith('column')&&cs.flexWrap==='nowrap';
 if(d.includes('grid'))return cs.gridTemplateColumns.trim().split(/\s+/).length<=1;
 return d==='block'||d==='flow-root'||d==='list-item';
}
/** 元素之后、在同一纵向流里的兄弟，以及祖先之后的兄弟（直到页面主体）。 */
export function followers(node:Element){
 const out:HTMLElement[]=[];let n:Element=node;
 for(let depth=0;depth<7&&n.parentElement;depth++){
  const p:Element=n.parentElement;
  if(!stacks(p))break;
  for(let s=n.nextElementSibling;s;s=s.nextElementSibling){
   if(!(s instanceof HTMLElement)||s.classList.contains('jym-ghost'))continue;
   const pos=getComputedStyle(s).position;if(pos==='absolute'||pos==='fixed')continue;
   out.push(s);if(out.length>=24)return out;
  }
  if(p.matches(BOUNDARY))break;
  n=p;
 }
 return out;
}
function curY(el:Element){
 if(!IND)return 0;const t=getComputedStyle(el).translate;if(!t||t==='none')return 0;
 const parts=t.split(/\s+/);return parseFloat(parts[1]||'0')||0;
}
const flipping=new WeakMap<Element,Anim>();
function slideY(el:Element,dy:number){
 if(Math.abs(dy)<1)return;
 flipping.get(el)?.cancel();
 const a=play(el,[tf(0,dy),tf(0,0)],sp('snappy'));flipping.set(el,a);
}
/** 量一下后面内容的位置，DOM 改完后调用返回的函数，它们就从旧位置滑到新位置。 */
export function measureFollowers(node:Element|null){
 if(!node||!motionOn())return ()=>{};
 const list=followers(node).map(el=>[el,el.getBoundingClientRect().top-curY(el)] as const);
 return ()=>{for(const [el,top] of list){if(!el.isConnected)continue;const now=el.getBoundingClientRect().top-curY(el);slideY(el,top-now)}};
}
function outerH(el:HTMLElement){const cs=getComputedStyle(el);return el.offsetHeight+(parseFloat(cs.marginTop)||0)+(parseFloat(cs.marginBottom)||0)}

/* ---------- Presence ---------- */
type Entry={id:number,key:unknown,el:ReactElement,state:'in'|'out',fresh?:boolean,revived?:boolean,leaving?:boolean,anim?:Anim,node?:HTMLElement|null,saved?:string};
let uid=0;
function mergeRef(orig:any,mine:(n:HTMLElement|null)=>void){
 return (n:HTMLElement|null)=>{mine(n);if(typeof orig==='function')orig(n);else if(orig&&typeof orig==='object')orig.current=n};
}
/**
 * 包住一个元素（必须是一个 DOM 元素，或会把 ref 传到 DOM 的组件）。
 *  - children 为假：退场后卸载；为真：进场。
 *  - k 变了：旧的原地淡出，新的淡入（交叉）。
 *  - flow：在文档流里，出现 / 消失时后面的内容让位；弹层、toast 之类用 flow={false}。
 *  - stagger：进场时让子元素错落 30ms 浮现（适合 加载中→列表）。
 */
export function Presence({children,k,variant='rise',flow=true,stagger=false}:{children?:ReactNode,k?:unknown,variant?:keyof typeof V,flow?:boolean,stagger?:boolean}){
 const child=isValidElement(children)?children as ReactElement:null;
 const key=child?(k===undefined?'on':k):null;
 const store=useRef<Entry[]|null>(null),[,force]=useState(0),pendingFlip=useRef<(()=>void)|null>(null);
 if(store.current===null)store.current=child?[{id:++uid,key,el:child,state:'in'}]:[];
 else{
  const list=store.current,cur=list.find(e=>e.state==='in');
  if(child){
   if(cur&&cur.key===key)cur.el=child;
   else{
    if(cur)cur.state='out';
    const back=list.find(e=>e.state==='out'&&e.key===key);
    if(back){back.state='in';back.el=child;back.revived=true;list.splice(list.indexOf(back),1);list.push(back)}
    else list.push({id:++uid,key,el:child,state:'in',fresh:true});
   }
  }else if(cur)cur.state='out';
  // 连续快速切换时，最多保留一个正在退场的旧内容，避免残影堆积
  const outs=list.filter(e=>e.state==='out');
  if(outs.length>1)for(const e of outs.slice(0,-1)){e.anim?.cancel();list.splice(list.indexOf(e),1)}
 }
 const list=store.current;
 useLayoutEffect(()=>{
  if(pendingFlip.current){pendingFlip.current();pendingFlip.current=null}
  const incoming=list.some(e=>e.state==='in'&&(e.fresh||e.revived));
  const outgoing=list.some(e=>e.state==='out'&&!e.leaving);
  const v=V[variant]||V.rise;
  for(const e of list){
   if(e.state==='out'&&!e.leaving){
    e.leaving=true;const node=e.node;
    if(!node||!motionOn()){list.splice(list.indexOf(e),1);force(n=>n+1);continue}
    node.style.pointerEvents='none';node.setAttribute('aria-hidden','true');node.setAttribute('inert','');
    const cross=flow&&incoming;
    if(cross){
     e.saved=node.getAttribute('style')||'';
     const top=node.offsetTop,left=node.offsetLeft,w=node.offsetWidth,h=node.offsetHeight;
     Object.assign(node.style,{position:'absolute',top:top+'px',left:left+'px',width:w+'px',height:h+'px',margin:'0',zIndex:'2',boxSizing:'border-box'});
    }
    let a=play(node,[v.to,v.out],{...sp(v.curve==='soft'?'snappy':v.curve,cross?.55:.6),fill:'forwards'});
    if(variant==='overlay'){
     // 弹窗本体跟着遮罩一起退场：居中弹窗缩小淡出，贴底的弹层滑下去
     const box=node.querySelector('.modal,.roster-export-dialog');
     if(box){const r=box.getBoundingClientRect(),bottom=r.bottom>=innerHeight-2&&r.height<innerHeight*.95;
      const b=play(box,[tf(0,0,1),bottom?tf(0,Math.min(r.height,innerHeight)):tf(0,10,.95)],{...sp('snappy',.6),fill:'forwards'});
      const both=Promise.all([a.finished,b.finished]);const first=a;a={finished:both,cancel(){first.cancel();b.cancel()}}}
    }
    e.anim=a;
    a.finished.then(()=>{
     if(e.state!=='out'||!list.includes(e))return;
     if(flow&&!cross&&!list.some(x=>x.state==='in'))pendingFlip.current=measureFollowers(node);
     list.splice(list.indexOf(e),1);force(n=>n+1);
    },()=>{});
   }
  }
  for(const e of list){
   if(e.state!=='in'||!(e.fresh||e.revived))continue;
   const node=e.node,wasRevived=!!e.revived;e.fresh=false;e.revived=false;
   if(!node)continue;
   if(wasRevived){e.anim?.cancel();e.leaving=false;if(e.saved!==undefined){node.setAttribute('style',e.saved);e.saved=undefined}node.style.pointerEvents='';node.removeAttribute('aria-hidden');node.removeAttribute('inert')}
   markIn(node);
   if(stagger&&node.children.length){
    play(node,[{opacity:0},{opacity:1}],{duration:120,easing:'ease-out'});
    Array.from(node.children).slice(0,10).forEach((c,i)=>play(c,[{opacity:0,...tf(0,8,.985)},{opacity:1,...tf(0,0,1)}],{...sp('soft'),delay:i*30}));
   }else play(node,[v.from,v.to],sp(v.curve));
   if(flow&&!outgoing&&!wasRevived){const h=outerH(node);for(const f of followers(node))slideY(f,-h)}
  }
 });
 return <>{list.map(e=>cloneElement(e.el,{key:e.id,ref:mergeRef((e.el as any).props?.ref??(e.el as any).ref,n=>{e.node=n})} as any))}</>;
}

/* ---------- 列表 FLIP ---------- */
function offsetIn(el:HTMLElement,c:HTMLElement):Box{
 let x=0,y=0,n:Element|null=el;
 while(n&&n!==c&&n instanceof HTMLElement&&c.contains(n)){x+=n.offsetLeft;y+=n.offsetTop;n=n.offsetParent}
 if(n!==c){let p:Element|null=c;while(p&&p!==n&&p instanceof HTMLElement){x-=p.offsetLeft;y-=p.offsetTop;p=p.offsetParent}x-=c.clientLeft;y-=c.clientTop}
 return {x,y,w:el.offsetWidth,h:el.offsetHeight};
}
function curXY(el:Element){
 if(!IND)return {x:0,y:0};const t=getComputedStyle(el).translate;if(!t||t==='none')return {x:0,y:0};
 const [a,b]=t.split(/\s+/);return {x:parseFloat(a)||0,y:parseFloat(b||'0')||0};
}
const ghosts=new WeakMap<HTMLElement,{n:number,pos:string}>();
function ghostOut(el:HTMLElement,b:Box,c:HTMLElement){
 const g=el.cloneNode(true) as HTMLElement;
 g.classList.add('jym-ghost');g.removeAttribute('id');g.querySelectorAll('[id]').forEach(x=>x.removeAttribute('id'));
 g.setAttribute('aria-hidden','true');g.setAttribute('inert','');
 Object.assign(g.style,{position:'absolute',left:b.x+'px',top:b.y+'px',width:b.w+'px',height:b.h+'px',margin:'0',pointerEvents:'none',boxSizing:'border-box',zIndex:'0'});
 const st=ghosts.get(c)||{n:0,pos:c.style.position};
 if(st.n===0&&getComputedStyle(c).position==='static')c.style.position='relative';
 st.n++;ghosts.set(c,st);c.appendChild(g);
 const a=play(g,[{opacity:1,...tf(0,0,1)},{opacity:0,...tf(0,0,.96)}],{...sp('snappy',.55),fill:'forwards'});
 const done=()=>{g.remove();st.n--;if(st.n===0){c.style.position=st.pos;ghosts.delete(c)}};
 a.finished.then(done,done);
}
/** 给列表容器用：子元素按 React key 复用 DOM，这里比较前后位置做 FLIP。第一次渲染不动（整页进场另有动画）。 */
export function useFlipList(ref:RefObject<HTMLElement|null>){
 const st=useRef<{root:HTMLElement|null,pos:Map<HTMLElement,Box>,w:number}>({root:null,pos:new Map(),w:0});
 useLayoutEffect(()=>{
  const c=ref.current,s=st.current;
  if(!c){s.root=null;s.pos=new Map();return}
  const kids=Array.from(c.children).filter(k=>k instanceof HTMLElement&&!k.classList.contains('jym-ghost')) as HTMLElement[];
  const next=new Map<HTMLElement,Box>();for(const k of kids)next.set(k,offsetIn(k,c));
  const w=c.clientWidth;
  if(s.root===c&&s.w===w&&motionOn()){
   const added=kids.filter(k=>!s.pos.has(k)),removed=[...s.pos.keys()].filter(k=>!next.has(k));
   if(added.length+removed.length>24)play(c,[{opacity:.3},{opacity:1}],{duration:200,easing:'ease-out'});
   else{
    for(const k of kids){
     const a=s.pos.get(k);if(!a)continue;const b=next.get(k)!,cur=curXY(k);
     const dx=a.x-b.x+cur.x,dy=a.y-b.y+cur.y;if(Math.abs(dx)<1&&Math.abs(dy)<1)continue;
     flipping.get(k)?.cancel();flipping.set(k,play(k,[tf(dx,dy),tf(0,0)],sp('snappy')));
    }
    added.forEach((k,i)=>{markIn(k);play(k,[{opacity:0,...tf(0,8,.97)},{opacity:1,...tf(0,0,1)}],{...sp('soft'),delay:Math.min(i,8)*30})});
    for(const k of removed)ghostOut(k,s.pos.get(k)!,c);
   }
  }
  s.root=c;s.pos=next;s.w=w;
 });
}

/* ---------- 一次性的出现动画（数字、状态徽章换了值） ---------- */
export function useChangePop<T>(value:T){
 const ref=useRef<HTMLElement>(null),prev=useRef(value);
 useLayoutEffect(()=>{if(prev.current!==value){prev.current=value;play(ref.current,[{opacity:.3,...tf(0,0,.82)},{opacity:1,...tf(0,0,1)}],sp('pop'))}},[value]);
 return ref;
}

/* ---------- <details> 展开 / 收起 ---------- */
const closing=new WeakMap<HTMLDetailsElement,Anim[]>();
function bodyOf(d:HTMLDetailsElement){return Array.from(d.children).filter(c=>c.tagName!=='SUMMARY') as HTMLElement[]}
export function openDetails(d:HTMLDetailsElement){
 const busy=closing.get(d);if(busy){busy.forEach(a=>a.cancel());closing.delete(d);return}
 const after=measureFollowers(d);d.open=true;
 const kids=bodyOf(d),floating=kids.length>0&&['absolute','fixed'].includes(getComputedStyle(kids[0]).position);
 kids.forEach((c,i)=>play(c,floating?[V.drop.from,V.drop.to]:[{opacity:0,...tf(0,-6)},{opacity:1,...tf(0,0)}],{...sp(floating?'snappy':'soft'),delay:Math.min(i,4)*30}));
 if(!floating)after();
}
export function closeDetails(d:HTMLDetailsElement){
 if(!d.open||closing.has(d))return;
 if(!motionOn()){d.open=false;return}
 const kids=bodyOf(d),anims=kids.map(c=>play(c,[{opacity:1,...tf(0,0)},{opacity:0,...tf(0,-6)}],{...sp('snappy',.45),fill:'forwards'}));
 closing.set(d,anims);
 Promise.all(anims.map(a=>a.finished)).then(()=>{
  if(closing.get(d)!==anims)return;closing.delete(d);
  const after=measureFollowers(d);d.open=false;anims.forEach(a=>a.cancel());after();
 },()=>{});
}
let detailsReady=false;
export function initDetails(){
 if(detailsReady)return;detailsReady=true;
 document.addEventListener('click',e=>{
  if(e.defaultPrevented||!motionOn())return;
  const t=e.target as Element|null,sum=t?.closest?.('summary');if(!sum)return;
  const d=sum.parentElement;if(!(d instanceof HTMLDetailsElement)||d.querySelector(':scope>summary')!==sum)return;
  if(t!==sum&&t?.closest('a,button,input,select,textarea,label')&&sum.contains(t!.closest('a,button,input,select,textarea,label')))return;
  e.preventDefault();
  if(d.open&&!closing.has(d))closeDetails(d);else openDetails(d);
 });
}

/** 带 FLIP 的列表容器：<FlipList as="ul" className="…">…</FlipList>。可以直接放进 Presence。 */
export function FlipList({as='div',ref,children,...rest}:any){
 const inner=useRef<HTMLElement|null>(null);useFlipList(inner);
 const Tag=as;
 return <Tag {...rest} ref={(n:HTMLElement|null)=>{inner.current=n;if(typeof ref==='function')ref(n);else if(ref)ref.current=n}}>{children}</Tag>;
}
