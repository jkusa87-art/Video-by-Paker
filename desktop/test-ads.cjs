const fs=require('node:fs'),vm=require('node:vm'),assert=require('node:assert/strict');
const read=f=>fs.readFileSync(__dirname+'/'+f,'utf8');
let clicks=0, visible=false, change;
const button={click(){clicks++},checkVisibility:()=>visible,getAttribute:()=>null};
function test(hostname,pathname){
  vm.runInNewContext(read('skip-ads.js'),{
    location:{protocol:'https:',hostname,pathname},
    window:{addEventListener:(name,fn)=>fn()},
    MutationObserver:class {constructor(fn){change=fn} observe(){}},
    document:{querySelector:()=>button}
  });
}
test('www.youtube.com','/embed/test');
assert.equal(clicks,0);
visible=true; button.disabled=true; change(); assert.equal(clicks,0);
button.disabled=false; change(); change(); assert.equal(clicks,1);
test('other.example','/embed/test');test('www.youtube.com','/watch');
assert.equal(clicks,1);
let registered=0, before;
const ses={webRequest:{onBeforeRequest(u,f){registered++;before=f},onHeadersReceived(){registered++}}};
const main=read('main.js');
vm.runInNewContext(main.slice(main.indexOf('let engine;'),main.indexOf('async function startAdBlock'))+
  'filterSite(ses); engine=mock; filterSite(ses); filterSite(ses);',
  {ses,mock:{onBeforeRequest:(d,cb)=>cb(d)}});
assert.equal(registered,2);
before(42,d=>assert.equal(d,42));
assert.ok(require('./package.json').build.files.includes('skip-ads.js'));
console.log('OK');
