import {test} from 'node:test';
import assert from 'node:assert/strict';
import {generateKeyPairSync,sign} from 'node:crypto';
import {selectUpdate,verifyUpdate} from './src/main/release.js';

const hash='a'.repeat(64);
const name='Pixel-Setup-0.10.0-x64.exe';
const data={draft:false,prerelease:false,tag_name:'v0.10.0',assets:[
  {name,state:'uploaded',size:123,digest:'sha256:'+hash},
  {name:name+'.sig',state:'uploaded',size:64}
]};
test('only newer stable Windows releases with verification metadata qualify',()=>{
  assert.equal(selectUpdate('0.3.0',data)?.name,name);
  assert.equal(selectUpdate('0.10.0',data),null);
  assert.equal(selectUpdate('1.0.0',data),null);
  assert.equal(selectUpdate('0.3.0',{...data,draft:true}),null);
  assert.equal(selectUpdate('0.3.0',{...data,prerelease:true}),null);
  assert.throws(()=>selectUpdate('0.3.0',{...data,tag_name:'v../setup'}));
  assert.throws(()=>selectUpdate('0.3.0',{...data,assets:data.assets.slice(0,1)}));
});
test('signature binds the digest to the exact installer name',()=>{
  const pair=generateKeyPairSync('ed25519');
  const key=pair.publicKey.export({format:'pem',type:'spki'}).toString();
  const sig=sign(null,Buffer.from(name+'\n'+hash),pair.privateKey);
  verifyUpdate(key,name,hash,sig);
  assert.throws(()=>verifyUpdate(key,'new.exe',hash,sig));
  assert.throws(()=>verifyUpdate(key,name,'b'.repeat(64),sig));
  assert.throws(()=>verifyUpdate(key,name,hash,Buffer.alloc(64)));
});
