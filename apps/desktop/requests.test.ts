import test from 'node:test';
import assert from 'node:assert/strict';
import {mkdtemp,readFile,rm} from 'node:fs/promises';
import {resolve,join} from 'node:path';
import {createHash} from 'node:crypto';
import {downloadInstaller} from './src/main/download.js';
import {advance,floor} from './src/main/physics.js';

test('throws rebound at display edges and settle above the taskbar after one bounce',()=>{
  const area={x:-1600,y:-100,width:1600,height:980};
  const body={x:-150,y:100,vx:1300,vy:-1100,bounced:false};
  let bounces=0;
  for(let i=0;i<300;i++){
    const vy=body.vy;
    const done=advance(body,area,0.016);
    assert.ok(body.x>=area.x && body.x<=-92 && body.y>=area.y && body.y<=floor(area));
    if(vy>0 && body.vy<0)bounces++;
    if(done)break;
  }
  assert.equal(bounces,1);
  assert.equal(body.y,floor(area));
  assert.equal(body.vx,0);
});
import {folderPlan,isFolderRequest} from './src/folder-request.js';

test('typed and spoken folder requests',()=>{
  for(const phrase of [
    'Please create a folder named Launch with tasks.txt',
    'Create a Launch folder with tasks.txt.',
    'Can you make a folder called Launch and create a file named tasks dot txt inside it?'
  ]){
    assert.ok(isFolderRequest(phrase));
    assert.deepEqual(folderPlan(phrase),{action:'folder',name:'Launch',files:[{name:'tasks.txt',content:''}]});
  }
  assert.equal(folderPlan('Create a folder and a file inside it')?.files[0].name,'notes.txt');
  assert.equal(isFolderRequest('How do I create a folder?'),false);
  assert.equal(folderPlan('create a folder named ../outside'),undefined);
});

test('interruptions resume at the exact byte and corrupt downloads are removed',async t=>{
  const root=await mkdtemp(resolve('.download-test-'));
  t.after(()=>rm(root,{recursive:true,force:true}));
  const path=join(root,'test.bin');
  const url='https://example.invalid/update';
  const expected=createHash('sha256').update('abcdef').digest('hex');
  const response=(data:string,status=200)=>{
    const result=new Response(data,{status,headers:{'content-range':'bytes 3-5/6'}});
    Object.defineProperty(result,'url',{value:url});
    return result;
  };
  const progress:number[]=[];
  await downloadInstaller(url,path,6,expected,n=>progress.push(n),async(_,opts)=>{
    if(!progress.length)return response('abc');
    assert.equal(new Headers(opts?.headers).get('range'),'bytes=3-');
    return response('def',206);
  });
  assert.deepEqual(progress,[50,100]);
  assert.equal(await readFile(path,'utf8'),'abcdef');
  const bad=join(root,'bad.bin');
  await assert.rejects(downloadInstaller(url,bad,6,expected,()=>{},async()=>response('broken')),/verification/);
  await assert.rejects(readFile(bad),{code:'ENOENT'});
});
