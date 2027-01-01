'use strict';
// A hermetic test of actual Electron webRequest filtering. No ads or network
// requests are sent to any external service; the ad hostname maps to loopback.
const {app, BrowserWindow, session}=require('electron');
const {ElectronBlocker}=require('@ghostery/adblocker-electron');
const fs=require('node:fs'),path=require('node:path'),os=require('node:os');
const vm=require('node:vm'),http=require('node:http'),assert=require('node:assert/strict');
const temp=fs.mkdtempSync(path.join(os.tmpdir(),'paker-adblock-test-'));
app.setPath('userData',temp);
app.commandLine.appendSwitch('host-resolver-rules','MAP ads.paker-test.localhost 127.0.0.1');
app.commandLine.appendSwitch('no-proxy-server');
let requests=0;
const server=http.createServer((req,res)=>{
  res.setHeader('Cache-Control','no-store');
  if(req.url.startsWith('/ad.js')){
    requests++;
    res.setHeader('Content-Type','application/javascript');
    res.end('window.pakerAdFixtureLoaded=true;');
  } else {
    res.setHeader('Content-Type','text/html');
    res.end('<!doctype html><meta charset="utf-8"><title>Ad filtering test</title>');
  }
});
const timer=setTimeout(()=>{console.error('Ad blocking runtime timeout');app.exit(1);},60000);
app.whenReady().then(async()=>{
  await new Promise((resolve,reject)=>{server.once('error',reject);server.listen(0,'127.0.0.1',resolve);});
  const port=server.address().port;
  const primary=new BrowserWindow({show:false,webPreferences:{contextIsolation:true,nodeIntegration:false,sandbox:true}});
  const secondary=new BrowserWindow({show:false,webPreferences:{partition:'paker-test-secondary',contextIsolation:true,nodeIntegration:false,sandbox:true}});
  const siteWins=new Map([['test',secondary]]);
  let settings={};
  const source=fs.readFileSync(path.join(__dirname,'main.js'),'utf8');
  const begin=source.indexOf('let engine;'),end=source.indexOf('async function startAdBlock',begin);
  assert.ok(begin>=0 && end>begin);
  const scope={session,siteWins,readSettings:()=>settings,writeSettings:o=>{settings=o;},next:ElectronBlocker.parse('||ads.paker-test.localhost^')};
  vm.createContext(scope);
  // Exercise the same handlers used by the normal application, including both
  // Ghostery's primary-session integration and the isolated secondary session.
  vm.runInContext(source.slice(begin,end)+'\ninstallAdblock(next);',scope);
  await Promise.all([primary.loadURL('http://127.0.0.1:'+port),secondary.loadURL('http://127.0.0.1:'+port)]);
  let seq=0;
  async function probe(w,blocked){
    const count=requests;
    const url='http://ads.paker-test.localhost:'+port+'/ad.js?case='+ ++seq;
    const result=await w.webContents.executeJavaScript(`new Promise(resolve=>{
      const s=document.createElement('script');
      s.src=${JSON.stringify(url)};
      const timeout=setTimeout(()=>resolve('timeout'),8000);
      s.onload=()=>{clearTimeout(timeout);resolve('loaded');};
      s.onerror=()=>{clearTimeout(timeout);resolve('blocked');};
      document.head.appendChild(s);
    })`);
    assert.equal(result,blocked?'blocked':'loaded');
    assert.equal(requests,count+(blocked?0:1));
  }
  await probe(primary,true); await probe(secondary,true);
  assert.equal(vm.runInContext('setAdblockState(false)',scope),false);
  await probe(primary,false); await probe(secondary,false);
  assert.equal(vm.runInContext('setAdblockState(true)',scope),true);
  await probe(primary,true); await probe(secondary,true);
  console.log('Actual Electron ad request filtering and enable/disable verified in both sessions');
  // Minimize does not destroy a service window; close the main owned set
  // with the exact production helper, and confirm the secondary is gone.
  secondary.minimize();
  assert.equal(secondary.isDestroyed(),false);
  const lifecycleStart=source.indexOf('function closeOnlineWindows()');
  const lifecycleEnd=source.indexOf('function createWindow()',lifecycleStart);
  assert.ok(lifecycleStart>=0 && lifecycleEnd>lifecycleStart);
  // widok strony YouTube zamyka się razem z oknami serwisów
  vm.runInContext('var youTubeHidden=0; function hideYouTube(){youTubeHidden++} var musicClosed=0; const music={quit(){musicClosed++}};',scope);
  vm.runInContext(source.slice(lifecycleStart,lifecycleEnd)+'\ncloseOnlineWindows();',scope);
  assert.ok(secondary.isDestroyed());
  assert.equal(siteWins.size,0);
  assert.equal(vm.runInContext('youTubeHidden',scope),1);
  assert.equal(vm.runInContext('musicClosed',scope),1);
  console.log('Online child windows closed; minimization did not destroy the window');
  clearTimeout(timer);
  primary.destroy();server.close();app.exit(0);
}).catch(err=>{console.error(err);clearTimeout(timer);server.close();app.exit(1);});
