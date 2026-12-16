import React from 'react';
import {createRoot} from 'react-dom/client';
import App from './App';
import {PublicRecruitment} from './Recruitment';
import './style.css';
import './theme-dark.css';
import './theme-dark-fix.css';
import './ambient.css';
import {playCheckinRitual} from './ritual/checkin-ritual';
const entrance=location.pathname.match(/^\/baoming\/([^/]+)\/?$/);
createRoot(document.getElementById('root')!).render(entrance?<PublicRecruitment slot={entrance[1]}/>:<App/>);

// 只在预览页：地址末尾加 #ritual 可以看打卡成功动画（不会打卡、不发请求）；首页不响应
if(location.pathname.endsWith('/dm-preview.html')){const demo=()=>{if(location.hash==='#ritual'){playCheckinRitual({site:'就业服务基地'});history.replaceState(null,'',location.pathname)}};addEventListener('hashchange',demo);setTimeout(demo,1200)}
