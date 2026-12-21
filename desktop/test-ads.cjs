const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(__dirname+'/'+f,'utf8');
(async()=>{
let clicks=0, visible=false, enabled=true, change;
const button={click(){clicks++},checkVisibility:()=>visible,getAttribute:()=>null};
function test(hostname,pathname){
  vm.runInNewContext(read('skip-ads.js'),{
    require:()=>({ipcRenderer:{invoke:async()=>enabled}}),
    location:{protocol:'https:',hostname,pathname},
    window:{addEventListener:(name,fn)=>fn()},
    MutationObserver:class {constructor(fn){change=fn} observe(){}},
    document:{querySelector:()=>button}
  });
}
test('www.youtube.com','/embed/test');
assert.equal(clicks,0);
visible=true; button.disabled=true; await change(); assert.equal(clicks,0);
button.disabled=false;enabled=false;await change();assert.equal(clicks,0);
enabled=true;await change();await change();assert.equal(clicks,1);
test('other.example','/embed/test');test('www.youtube.com','/watch');
assert.equal(clicks,1);
let registered=0, before, headers;
const ses={webRequest:{onBeforeRequest(u,f){registered++;before=f},onHeadersReceived(u,f){registered++;headers=f}}};
const main=read('main.js');
const sandbox={ses,mock:{onBeforeRequest:(d,cb)=>cb({cancel:true}),onHeadersReceived:(d,cb)=>cb({responseHeaders:{}})}};
vm.runInNewContext(main.slice(main.indexOf('let engine;'),main.indexOf('function syncAdblock'))+
  'filterSite(ses); engine=mock; filterSite(ses); filterSite(ses); disable=()=>{adblockEnabled=false;};',sandbox);
assert.equal(registered,2);
before({},d=>assert.equal(d.cancel,true));
sandbox.disable();
before({},d=>assert.equal(d.cancel,false));
headers({responseHeaders:{a:['b']}},d=>assert.equal(d.responseHeaders.a[0],'b'));
assert.ok(require('./package.json').build.files.includes('skip-ads.js'));
assert.ok(require('./package.json').build.files.includes('adblock-baseline.txt'));
console.log('OK');
})().catch(err=>{console.error(err);process.exitCode=1;});
