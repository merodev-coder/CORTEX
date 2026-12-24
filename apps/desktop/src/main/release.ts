import { verify } from 'node:crypto';
import { z } from 'zod';

const version = /^(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})\.(0|[1-9]\d{0,7})$/;
const release = z.object({
  tag_name: z.string(), draft: z.boolean(), prerelease: z.boolean(),
  assets: z.array(z.object({name:z.string(),state:z.string(),size:z.number().int(),digest:z.string().nullable().optional()}))
});

export function selectUpdate(current:string, input:unknown) {
  const data=release.parse(input);
  if(data.draft || data.prerelease) return null;
  const next=data.tag_name.slice(1);
  if(!data.tag_name.startsWith('v') || !version.test(next) || !version.test(current)) throw Error('Invalid version');
  const installed=current.split('.').map(Number);
  const difference=next.split('.').map((v,i)=>Number(v)-installed[i]).find(n=>n!==0);
  if(!difference || difference<0)return null;
  const name='Pixel-Setup-'+next+'-x64.exe';
  const asset=data.assets.find(a=>a.name===name && a.state==='uploaded');
  if(!asset || asset.size<=0 || asset.size>512*1024*1024 ||
    !asset.digest || !/^sha256:[0-9a-f]{64}$/.test(asset.digest) ||
    !data.assets.some(a=>a.name===name+'.sig' && a.state==='uploaded' && a.size===64))
    throw Error('Incomplete Windows release');
  return {version:next,name,size:asset.size,hash:asset.digest.slice(7)};
}

export function verifyUpdate(key:string, name:string, hash:string, signature:Buffer) {
  if(!verify(null,Buffer.from(name+'\n'+hash),key,signature))throw Error('Invalid update signature');
}
