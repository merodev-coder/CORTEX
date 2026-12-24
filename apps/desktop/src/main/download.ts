import {createReadStream} from 'node:fs';
import {open,rm} from 'node:fs/promises';
import {createHash} from 'node:crypto';

export async function digest(path:string){
  const hash=createHash('sha256');
  for await(const chunk of createReadStream(path))hash.update(chunk);
  return hash.digest('hex');
}

// A slow connection is fine. Abort only if no data arrives for a full minute.
export async function downloadInstaller(url:string,path:string,size:number,expected:string,
  progress:(percent:number)=>void,request=fetch){
  const file=await open(path,'wx');
  let offset=0;
  try{
    try{
      for(let attempt=0;attempt<3 && offset<size;attempt++){
        const abort=new AbortController();
        const idle=setTimeout(()=>abort.abort(),60000);
        try{
          const response=await request(url,{signal:abort.signal,headers:{
            'User-Agent':'Pixel-Windows-Updater',...(offset?{Range:'bytes='+offset+'-'}:{})
          }});
          if(!response.url.startsWith('https://')||!response.body)throw Error('Invalid download');
          if(response.status===200)offset=0;
          else if(response.status!==206 || response.headers.get('content-range')!=='bytes '+offset+'-'+(size-1)+'/'+size)
            throw Error('Unexpected download response');
          const stream=response.body.getReader();
          let last=-1;
          while(true){
            const {done,value}=await stream.read();
            if(done)break;
            idle.refresh();
            if(offset+value.length>size)throw Error('Invalid download length');
            let i=0;
            while(i<value.length){
              const {bytesWritten}=await file.write(value,i,value.length-i,offset);
              if(!bytesWritten)throw Error('Could not save update');
              i+=bytesWritten;offset+=bytesWritten;
            }
            const percent=Math.floor(offset*100/size);
            if(percent!==last){progress(percent);last=percent}
          }
        }catch(error){
          if(attempt===2 || (error as NodeJS.ErrnoException).code==='ENOSPC')throw error;
        }finally{clearTimeout(idle);abort.abort()}
      }
    }finally{await file.close()}
    if(offset!==size || await digest(path)!==expected)throw Error('Installer verification failed');
  }catch(error){
    await rm(path,{force:true}).catch(()=>undefined);
    throw error;
  }
}
