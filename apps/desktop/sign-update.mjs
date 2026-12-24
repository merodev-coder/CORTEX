import { generateKeyPairSync, createHash, createPublicKey, sign } from 'node:crypto';
import { readFileSync, mkdirSync, writeFileSync } from 'node:fs';
import { basename, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const desktop = fileURLToPath(new URL('.',import.meta.url));
const keys = resolve(desktop,'../../.pixel-keys');
const secret = resolve(keys,'update.pem');
const publicFile = resolve(desktop,'src/main/update-key.json');
const path = process.argv[2];

if(path === '--init'){
  const { publicKey, privateKey } = generateKeyPairSync('ed25519');
  mkdirSync(keys,{recursive:true,mode:0o700});
  writeFileSync(secret,privateKey.export({type:'pkcs8',format:'pem'}),{flag:'wx',mode:0o600});
  writeFileSync(publicFile,JSON.stringify({key:publicKey.export({type:'spki',format:'pem'})})+'\n',{flag:'wx'});
} else {
  const name = basename(path);
  if(!/^Pixel-Setup-\d+\.\d+\.\d+-x64\.exe$/.test(name))throw Error('Expected a versioned Pixel installer');
  const privateKey=readFileSync(secret);
  if(createPublicKey(privateKey).export({type:'spki',format:'pem'})!==JSON.parse(readFileSync(publicFile,'utf8')).key)
    throw Error('Signing key does not match the installed update verifier');
  const hash=createHash('sha256').update(readFileSync(path)).digest('hex');
  if(hash!==process.argv[3])throw Error('Pass the verified Windows build SHA-256 as the second argument');
  writeFileSync(path+'.sig',sign(null,Buffer.from(name+'\n'+hash),privateKey));
}
