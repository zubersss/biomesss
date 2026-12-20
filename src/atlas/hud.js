import { BIOMES } from './travel.js';

const paths=[
  '<path d="M12 20V8m-3 3Q2 10 3 4q7-1 7 7Zm3 5q0-10 9-10 0 9-9 10Z"/>',
  '<circle cx="16" cy="6" r="3"/><path d="M2 18 9 8l7 10m-4 0 5-6 5 6M2 20h20"/>',
  '<path d="M12 2v20M3.3 7 20.7 17M3.3 17 20.7 7M9 4l3 3 3-3M9 20l3-3 3 3M3 10l4-1-1-4m15 9-4 1 1 4M3 14l4 1-1 4m15-9-4-1 1-4"/>',
  '<path d="M7 21Q1 18 4 11T20 3q2 15-5 17-4 2-8 1ZM4 22 16 8m-4 5v-3m-4 7h5"/>'
];
function icon(path) {
  return '<svg viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.85" stroke-linecap="round" stroke-linejoin="round">'+path+'</svg>';
}
const vortex=icon('<path d="M12 12a2 2 0 0 0-3 2c1 4 9 3 10-3 1-7-10-11-15-4M3 7l.5 4L7 9M21 12c0 8-11 13-17 4m16 1 .5-5-4 2"/>');
const arrow=icon('<path d="M3 12h15m-5-5 5 5-5 5M12 3h9v18h-9"/>');
const voice=icon('<path d="M3 9h4l6-5v16l-6-5H3ZM17 9q3 3 0 6m2-10q7 7 0 14"/>');
const quiet=icon('<path d="M3 9h4l6-5v16l-6-5H3ZM17 10l5 5m0-5-5 5"/>');
export function controls() {
  const el=document.createElement('section');
  el.id='atlas';
  el.innerHTML=`<style>
#atlas{--mint:#5affd7;--navy:rgba(12,33,37,.86);--cream:#fff4d2;--gap:clamp(12px,3.6vh,28px);--u:clamp(38px,9.3vh,60px);
position:fixed;inset:0;z-index:28;touch-action:none;color:var(--cream);user-select:none;overflow:hidden;font:600 clamp(12px,2.7vh,17px)/1.15 system-ui,sans-serif}
#atlas canvas,#atlas .shade,#atlas .flash{position:absolute;inset:0;display:block;width:100%;height:100%;touch-action:none}
#atlas canvas{cursor:grab}#atlas canvas:active{cursor:grabbing}
#atlas .shade,#atlas .flash{pointer-events:none}
#atlas .shade{background:linear-gradient(#16132661,transparent 23%,transparent 75%,#0a111f59),radial-gradient(ellipse at center,transparent 57%,#08142936)}
#atlas .flash{opacity:0;background:radial-gradient(ellipse,#fffae6 2%,var(--mint) 34%,#15404c 88%);transition:opacity .36s;z-index:10}
#atlas .flash.in{opacity:1}
#atlas svg{height:1.56em;width:1.56em;display:block;flex:none}
#atlas button{display:flex;align-items:center;justify-content:center;cursor:pointer;color:inherit;border:none;font:inherit;background:transparent;padding:0;line-height:1;box-sizing:border-box;touch-action:none}
#atlas button:active{transform:scale(.94)}
#atlas .brand{position:absolute;top:var(--gap);left:max(env(safe-area-inset-left),var(--gap));display:flex;align-items:center;gap:.7em;height:var(--u);text-shadow:0 2px 4px #101024,0 1px 8px #151c26;pointer-events:none}
#atlas .brand svg{width:2.6em;height:2.6em;filter:drop-shadow(0px 2px 4px #161225aa)}
#atlas .brand strong,#atlas .brand small{display:block}
#atlas .brand small{letter-spacing:.24em;font-size:.72em;color:#ffe4a6;font-weight:750}
#atlas .brand strong{margin-top:.11em;font-size:1.2em;font-weight:680}
#atlas nav,#atlas .sound,#atlas .close,#atlas .hint{background:var(--navy);border:1px solid #fff3c55c;box-shadow:0 3px 9px #0c142b47;border-radius:50vh}
#atlas nav{box-sizing:border-box;position:absolute;top:var(--gap);left:50%;transform:translateX(-50%);height:var(--u);display:flex;padding:3px}
#atlas nav button{height:100%;min-width:calc(var(--u) + 2px);border-radius:50vh}
#atlas nav button b{display:none}
#atlas nav button[aria-pressed=true]{color:#113338;background:var(--mint);padding:0 1em 0 .85em;gap:.52em}
#atlas nav button[aria-pressed=true] b{display:inline;font-weight:750}
#atlas .sound,#atlas .close{position:absolute;right:max(env(safe-area-inset-right),var(--gap));top:var(--gap);height:var(--u);width:var(--u)}
#atlas .close{display:none;top:auto;bottom:calc(33% + var(--gap));right:4.5vw}
#atlas.active .close{display:flex}
#atlas .aim{position:absolute;top:50%;left:50%;transform:translate(-50%,-50%);border-radius:50%;width:4px;height:4px;background:white;box-shadow:0 0 2px 1px #162a2c9c;pointer-events:none}
#atlas .aim:after{content:'';position:absolute;inset:-7px;border-radius:50%;border:1.4px solid #fff9e299;box-shadow:0 0 2px #0d263566}
#atlas .pad,#atlas .fire{width:clamp(78px,20.5vh,138px);aspect-ratio:1;position:absolute;bottom:7.8%;border-radius:50%}
#atlas .pad{left:5%;pointer-events:none;background:#08232945;box-shadow:0 0 0 1.5px #fff6d49c,inset 0 0 10px #11202166;display:grid;place-items:center}
#atlas .pad i{display:block;border-radius:100%;width:45%;height:45%;background:#fffcdf8a;border:2px solid #ffffefd9;box-shadow:0 2px 11px #08172058}
#atlas .fire{width:clamp(66px,16.4vh,112px);right:3.7%;bottom:9%;background:var(--mint);color:#103938;border:3px solid #153337;box-shadow:0 0 0 1.5px #fff1bd,0 4px 12px #18163085,inset 0 0 0 3px #fff6;flex-direction:column;gap:.2em;font-weight:750}
#atlas .fire svg{height:2.22em;width:2.22em}
#atlas .hint{max-width:54%;font-weight:540;position:absolute;bottom:5.6%;left:50%;transform:translateX(-50%);padding:.65em 1.14em;text-align:center;pointer-events:none;transition:opacity .25s}
@media(max-aspect-ratio:3/2),(max-width:625px){#atlas .brand{display:none}#atlas nav{left:var(--gap);transform:none}#atlas .hint{max-width:41%}}
@media(pointer:fine){#atlas .pad{display:none}}
</style>
<canvas aria-label="Explore Atlas Station"></canvas><div class="shade"></div>
<div class="brand">${icon('<path d="m12 1 2.8 8.2L23 12l-8.2 2.8L12 23l-2.8-8.2L1 12l8.2-2.8Z" stroke-width="1.3"/><circle cx="12" cy="12" r="8.4" stroke-width="1"/><circle cx="12" cy="12" r="1"/>')}<div><small>BIOMES</small><strong>Atlas Station</strong></div></div>
<nav aria-label="Choose portal destination">${BIOMES.map((b,i)=>'<button title="'+b.label+' ('+(i+1)+')" aria-label="'+b.label+'">'+icon(paths[i])+'<b>'+b.label+'</b></button>').join('')}</nav>
<button class="sound" aria-label="Toggle sound"></button><div class="aim"></div><div class="pad"><i></i></div>
<button class="close" aria-label="Close portal">${icon('<path d="M6 6l12 12M6 18 18 6"/>')}</button>
<button class="fire"></button><div class="hint" role="status"></div><div class="flash"></div>`;
  const get=s=>el.querySelector(s);
  const tabs=Array.from(el.querySelectorAll('nav button'));
  function select(i){
    el.style.setProperty('--mint','#'+BIOMES[i].color.toString(16).padStart(6,'0'));
    tabs.forEach((btn,j)=>btn.setAttribute('aria-pressed',String(i===j)));
  }
  function action(ready){
    el.classList.toggle('active',ready);
    get('.fire').innerHTML=ready?arrow+'Enter':vortex+'Cast';
  }
  function volume(enabled){
    get('.sound').innerHTML=enabled?voice:quiet;
    get('.sound').setAttribute('aria-pressed',String(enabled));
  }
  return {el,get,tabs,select,action,volume};
}
