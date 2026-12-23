import { chromium } from 'playwright-core'; import http from 'http'; import fs from 'fs';
const w=ms=>new Promise(r=>setTimeout(r,ms));
http.createServer((q,r)=>{r.setHeader('content-type','text/html');const u=new URL(q.url,'http://x');r.end(`<body style="margin:0;background:#eee;height:900px"><div style="width:608px;height:342px"><div id=p></div></div><div id=obok style="padding:40px">obok</div><script src="https://www.youtube.com/iframe_api"></script><script>function onYouTubeIframeAPIReady(){window.log=[];window.pl=new YT.Player('p',{width:'100%',height:'100%',videoId:'${u.searchParams.get('v')}',playerVars:Object.assign({autoplay:1,mute:1,rel:0,playsinline:1,hl:'pl',origin:location.origin},${u.searchParams.get('pv')||'{}'}),events:{onReady:()=>log.push('ready'),onStateChange:e=>log.push('st'+e.data),onError:e=>log.push('err'+e.data),onApiChange:()=>log.push('api '+JSON.stringify(pl.getOptions&&pl.getOptions()))}})}</script>`)}).listen(8123);
const b=await chromium.launch({channel:'chrome',headless:false,args:['--autoplay-policy=no-user-gesture-required']});
async function shot(p,n){const j=await p.screenshot({type:'jpeg',quality:45,clip:{x:0,y:0,width:800,height:520}});console.log('EKRAN '+n+' '+j.toString('base64'))}

const c=await b.newContext({viewport:{width:1000,height:700},locale:'pl-PL'}),p=await c.newPage(); await c.addInitScript('((require)=>{'+fs.readFileSync('skip-ads.js','utf8')+'})(()=>({ipcRenderer:{invoke:async()=>false}}))');await p.route('https://pakersoft.com/proba/**',async r=>{const u=new URL(r.request().url());const x=await fetch('http://localhost:8123/'+u.search);r.fulfill({contentType:'text/html',body:await x.text()})}); await p.goto('https://pakersoft.com/proba/?v=dQw4w9WgXcQ&pv=%7B%7D'); await w(9000);
const f=p.frames().find(x=>/embed/.test(x.url()));
const tree=()=>f.evaluate(()=>{const o=(e,d)=>d>22?'':[...e.children].filter(c=>!/^(svg|path|use|script|style)$/i.test(c.tagName)&&(c.getBoundingClientRect().width||getComputedStyle(c).display==='contents')).map(c=>{const r=c.getBoundingClientRect(),g=getComputedStyle(c);return ' '.repeat(d)+c.tagName+(c.id?'#'+c.id:'')+'.'+String(c.className?.baseVal??c.className).slice(0,150)+` [${r.x|0},${r.y|0},${r.width|0},${r.height|0}] ${g.position} ${g.overflowY} ${g.maxHeight}`+(c.children.length?'':' "'+c.textContent.slice(0,30)+'"')+(c.getAttribute('aria-label')?' aria='+c.getAttribute('aria-label'):'')+'\n'+o(c,d+1)}).join('');return o(document.body,0)});
const btn=()=>f.evaluate(()=>{const x=[...document.querySelectorAll('button')].filter(x=>/ustaw|setting/i.test(x.className+x.ariaLabel+x.title));return x.map(e=>[e.className,e.ariaLabel,JSON.stringify(e.getBoundingClientRect())])});
const move=async()=>{await p.mouse.move(200,150);await p.mouse.move(220,160,{steps:4});await w(400)};
await move();console.log('BTN',JSON.stringify(await btn()));
const before=await tree();
const open=async()=>{await move();await f.evaluate(()=>{const e=[...document.querySelectorAll('button')].find(x=>/ustaw|setting/i.test(x.className+x.ariaLabel+x.title));e&&e.click()});await w(1200)};
const vis=()=>f.evaluate(()=>[...document.querySelectorAll('*')].filter(e=>e.children.length===0&&/^(Jakość|Prędkość|Quality)/.test(e.textContent)&&e.getBoundingClientRect().height&&e.checkVisibility({opacityProperty:true,visibilityProperty:true})).length);

const X=()=>f.evaluate(()=>[document.querySelector('#paker-x')?.hidden,JSON.stringify(document.querySelector('.ytSpecBottomSheetLayoutHost')?.getBoundingClientRect())]);
await open();await shot(p,'menu');console.log('OTWARTE',await vis(),await X());
await f.click('#paker-x');await w(800);console.log('po X',await vis(),await X());
await open();await p.evaluate(()=>document.querySelector('#p').contentWindow.postMessage('paker:schowaj-pasek','https://www.youtube.com'));await w(800);console.log('po obok',await vis(),await X());
await open();await p.keyboard.press('Escape');await w(800);console.log('po Esc',await vis());
await open();await f.evaluate(()=>[...document.querySelectorAll('.ytListItemViewModelLayoutWrapper')].find(e=>/Jako/.test(e.textContent)).click());await w(1500);await shot(p,'jakosc');console.log('JAKOSC',await X());
await f.evaluate(()=>[...document.querySelectorAll('.ytSpecBottomSheetLayoutHost *')].filter(e=>/^(360p|240p)/.test(e.textContent)).pop()?.click());await w(1500);await shot(p,'po_wyborze');console.log('WYBRANO',await X());
await b.close();process.exit(0);
