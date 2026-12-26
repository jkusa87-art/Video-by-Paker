const http=require('http'),{chromium}=require('playwright');
const A='aqz-KE-bpKQ',B='eRsGyueVLvQ',C='R6MlUcmOul8';
const page=(pl,v)=>`<!doctype html><div id=p></div><script src="https://www.youtube.com/iframe_api"></script><script>window.L=[];function onYouTubeIframeAPIReady(){window.P=new YT.Player('p',{width:800,height:450,videoId:'${v}',playerVars:{autoplay:1,mute:1,playsinline:1,origin:location.origin${pl?`,playlist:'${pl}'`:''}},events:{onReady:()=>L.push('ready '+P.getVideoData().video_id+' '+P.getPlaylistIndex()+' '+JSON.stringify(P.getPlaylist())),onStateChange:e=>L.push('stan '+e.data+' '+P.getVideoData().video_id+' '+P.getPlaylistIndex()),onError:e=>L.push('blad '+e.data)}})}</script>`;
(async()=>{const s=http.createServer((q,r)=>{const u=new URL(q.url,'http://x');r.setHeader('content-type','text/html');r.setHeader('referrer-policy','strict-origin-when-cross-origin');r.end(page(u.searchParams.get('pl'),A))});await new Promise(k=>s.listen(8080,k));
const b=await chromium.launch({executablePath:process.env.CHROME_BIN,args:['--autoplay-policy=no-user-gesture-required']});
for(const mob of [false,true])for(const [n,pl] of [['stare: kolejka bez wybranego',B+','+C],['nowe: wybrany pierwszy',[A,B,C].join()],['bez kolejki','']]){
const x=await b.newContext(mob?{isMobile:true,hasTouch:true,viewport:{width:900,height:500},userAgent:'Mozilla/5.0 (Linux; Android 13; X) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/131.0.0.0 Mobile Safari/537.36'}:{});const p=await x.newPage();await p.goto('http://localhost:8080/?pl='+pl);await p.waitForTimeout(9000);
console.log('##',mob?'telefon':'komputer',n,'| wybrany',A,'|',JSON.stringify(await p.evaluate(()=>[L,P.getVideoData().video_id,P.getDuration()])));
await p.evaluate(()=>{L.length=0;P.nextVideo()});await p.waitForTimeout(5000);console.log('   po nextVideo:',JSON.stringify(await p.evaluate(()=>[L,P.getVideoData().video_id])));await x.close();}
await b.close();s.close()})().catch(e=>{console.error(e);process.exit(1)});
