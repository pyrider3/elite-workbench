import './jy-motion.js';
import {initDetails} from './presence';

// 菁英工作台接入 jy-motion：选择器对应站点真实 DOM。
// 选中 tab 原来的渐变底色挪到滑动选中块上：先读出选中 tab 当前（随屏宽变化的）底色、阴影、圆角，
// 抄到选中块上，再用 .jym-ind-on 把 tab 自己的底色去掉，文字颜色不变。
let started=false;
function syncIndicator(){
  const bar=document.querySelector('.sidebar'),ind=bar?.querySelector<HTMLElement>('.jym-ind');
  if(!bar||!ind)return;
  bar.classList.remove('jym-ind-on');
  const act=bar.querySelector('nav button.active,.admin-link.active')||bar.querySelector('nav button');
  if(act){const s=getComputedStyle(act);ind.style.backgroundImage=s.backgroundImage;ind.style.backgroundColor=s.backgroundColor;ind.style.boxShadow=s.boxShadow;ind.style.borderRadius=s.borderRadius}
  bar.classList.add('jym-ind-on');
}
export function initMotion(){
  const M=(window as any).JYMotion;
  if(started||!M)return;started=true;
  let off=false;try{off=localStorage.getItem('jy_motion')==='off'}catch{}
  if(!off)document.documentElement.classList.add('jym-on');
  M.init({
    page:'.content',
    card:'.content>*:not(#profile-badge):not(footer):not(.jym-group):not([data-jym-in]),.content>.jym-group:not([data-jym-in])>*:not(#profile-badge)',
    tabbar:'.sidebar',
    tab:'.sidebar nav button,.sidebar .admin-link',
    active:'.active',
    number:'.stats strong',
    sheet:'.modal,.roster-export-dialog',
    press:'button,a,[role=button]',
    haptic:'.primary,.sidebar nav button,.sidebar .admin-link',
    skip:'[class*="jyb"],#profile-badge,#duty-heat,input,textarea,select,[data-no-press]'
  });
  initDetails();
  syncIndicator();
  let raf=0;addEventListener('resize',()=>{cancelAnimationFrame(raf);raf=requestAnimationFrame(syncIndicator)},{passive:true});
}
