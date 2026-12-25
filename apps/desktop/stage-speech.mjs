import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {mkdirSync,existsSync,readFileSync,writeFileSync} from 'node:fs';
import {resolve,join} from 'node:path';
import {Readable} from 'node:stream';

// The same pinned inputs are used for local and CI builds.
const cache=resolve('../../release');
const speech=join(cache,'speech');
const model='ggml-small.en-q5_1.bin';
const binaries=['whisper-cli.exe','whisper.dll','SDL2.dll','ggml.dll','ggml-base.dll','ggml-cpu.dll'];
async function verified(path,url,hash,limit){
  if(!existsSync(path)){
    const response=await fetch(url,{signal:AbortSignal.timeout(240000)});
    if(!response.ok||!response.body)throw Error('Speech download failed '+response.status);
    const chunks=[];
    let total=0;
    for await(const chunk of Readable.fromWeb(response.body)){
      if((total+=chunk.length)>limit)throw Error('Oversized speech asset');
      chunks.push(chunk);
    }
    const data=Buffer.concat(chunks);
    if(createHash('sha256').update(data).digest('hex')!==hash)throw Error('Unexpected speech download');
    writeFileSync(path,data,{flag:'wx'});
  }
  if(createHash('sha256').update(readFileSync(path)).digest('hex')!==hash)throw Error('Unexpected speech asset '+path);
}

export async function stageSpeech(target){
  mkdirSync(speech,{recursive:true});
  const archive=join(cache,'whisper.zip');
  await verified(archive,'https://github.com/ggml-org/whisper.cpp/releases/download/v1.8.2/whisper-bin-x64.zip',
    'b1514ebc099765e39fa37eb780b92a140a94c86bb0b3b3d98226b38825979732',10000000);
  await verified(join(speech,model),'https://huggingface.co/ggerganov/whisper.cpp/resolve/main/'+model,
    'bfdff4894dcb76bbf647d56263ea2a96645423f1669176f4844a1bf8e478ad30',250000000);
  mkdirSync(target,{recursive:true});
  execFileSync('tar.exe',['-xf',archive,'-C',target,'--strip-components','1',...binaries.map(name=>'Release/'+name)]);
  for(const name of binaries)if(!existsSync(join(target,name)))throw Error('Missing speech binary '+name);
  writeFileSync(join(target,model),readFileSync(join(speech,model)));
  for(const name of ['model-license.txt','whisper-license.txt'])
    writeFileSync(join(target,name),readFileSync(join('speech-licenses',name)));
}
