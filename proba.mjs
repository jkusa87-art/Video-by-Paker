import { chromium } from 'playwright-core'; import http from 'http'; import fs from 'fs';
const w=ms=>new Promise(r=>setTimeout(r,ms));
http.createServer((q,r)=>{r.setHeader('content-type','text/html');const u=new URL(q.url,'http://x');r.end(`<body style="margin:0;background:#eee;height:900px"><div style="width:800px;height:450px"><div id=p></div></div><div id=obok style="padding:40px">obok</div><script src="https://www.youtube.com/iframe_api"></script><script>function onYouTubeIframeAPIReady(){window.log=[];window.pl=new YT.Player('p',{width:'100%',height:'100%',videoId:'${u.searchParams.get('v')}',playerVars:Object.assign({autoplay:1,mute:1,rel:0,playsinline:1,hl:'pl',origin:location.origin},${u.searchParams.get('pv')||'{}'}),events:{onReady:()=>log.push('ready'),onStateChange:e=>log.push('st'+e.data),onError:e=>log.push('err'+e.data),onApiChange:()=>log.push('api '+JSON.stringify(pl.getOptions&&pl.getOptions()))}})}</script>`)}).listen(8123);
const b=await chromium.launch({channel:'chrome',headless:false,args:['--autoplay-policy=no-user-gesture-required']});
async function shot(p,n){const j=await p.screenshot({type:'jpeg',quality:45,clip:{x:0,y:0,width:800,height:520}});console.log('EKRAN '+n+' '+j.toString('base64'))}
for(const [n,v,pv] of [['lang','M7lc1UVf-VE','{"cc_lang_pref":"pl"}'],['bez','M7lc1UVf-VE','{}'],['wl','M7lc1UVf-VE','{"cc_load_policy":1,"cc_lang_pref":"pl"}']]){
 const c=await b.newContext({viewport:{width:1000,height:700},locale:'pl-PL'}),p=await c.newPage(); await p.goto('http://localhost:8123/?v='+v+'&pv='+encodeURIComponent(pv)); await w(12000);
 const f=p.frames().find(x=>/embed/.test(x.url())); console.log('##',n,await p.evaluate(()=>[log,pl.getOption&&pl.getOption('captions','track')]).catch(e=>e.message));
 const cap=()=>f.evaluate(()=>({napisy:[...document.querySelectorAll('.ytp-caption-segment')].map(x=>x.textContent).join('|'),klasy:document.querySelector('.html5-video-player')?.className,cc:[...document.querySelectorAll('button')].filter(x=>/CC|napis|caption/i.test(x.className+x.ariaLabel+x.title)).map(x=>[x.className,x.ariaLabel,x.getAttribute('aria-pressed')])})).catch(e=>e.message);
 console.log(JSON.stringify(await cap())); await shot(p,n);
 if(n==='wl'){await p.evaluate(()=>pl.setOption('captions','track',{})); await w(1500); console.log('po setOption',JSON.stringify(await cap()));await shot(p,'wl_po')}
 if(n==='bez'){
  const vis=()=>f.evaluate(()=>{const q=[...document.querySelectorAll('.html5-video-player *')].filter(e=>{const r=e.getBoundingClientRect();return r.width>20&&r.height>10&&/button|progress|control|title|overlay/i.test(e.className+e.tagName)&&e.checkVisibility({opacityProperty:true,visibilityProperty:true})});let o=e=>{let v=1;for(;e;e=e.parentElement)v*=+getComputedStyle(e).opacity;return v};return q.filter(e=>o(e)>.2).slice(0,40).map(e=>e.tagName+'.'+String(e.className).slice(0,70))});
  await p.mouse.move(400,200); await p.mouse.move(420,220); await w(400); console.log('MYSZ',JSON.stringify(await f.evaluate(()=>document.querySelector('.html5-video-player')?.className)),JSON.stringify(await vis())); await shot(p,'mysz');
  await p.mouse.click(420,220); await w(600); await p.mouse.click(420,220); await w(600); console.log('KLIK',await p.evaluate(()=>pl.getPlayerState()),JSON.stringify(await vis())); await shot(p,'klik');
  await p.mouse.move(300,495); await p.mouse.click(300,495); for(const t of [200,800,1500,2000]){await w(t);console.log('OBOK +'+t,(await vis()).length,JSON.stringify(await f.evaluate(()=>[document.querySelector('.html5-video-player')?.className,document.activeElement?.className])))} await shot(p,'obok');
  console.log('DRZEWO',await f.evaluate(()=>{const o=(e,d)=>d>5?'':[...e.children].map(c=>' '.repeat(d)+c.tagName+'.'+String(c.className?.baseVal??c.className).slice(0,110)+'\n'+o(c,d+1)).join('');return o(document.querySelector('.html5-video-player'),0)}));
 }
 await c.close();
}
await b.close();process.exit(0);
