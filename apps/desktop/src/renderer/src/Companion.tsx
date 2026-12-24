import {useState} from 'react';
import { GlassButton } from '../../../../visuals/controls/glass-button';

import { GlassInput } from '../../../../visuals/controls/glass-input';


export type Status = { connection?: {origin:string;alias:string;model:string}; models:string[]; defaultModel:string };

export function ProviderSettings({current,changed}:{current?:Status['connection'];changed:()=>Promise<void>}) {
  const [url,setUrl]=useState('');
  const [key,setKey]=useState('');
  const [model,setModel]=useState('');
  const [note,setNote]=useState('');
  const [busy,setBusy]=useState(false);
  async function connect(local:boolean){
    setBusy(true);
    try{
      const result=await window.cortex.configure(local ? null : {url:url.trim(),key:key.trim(),model:model.trim(),consent:true});
      if(result.cancelled){setNote('Connection unchanged.');return}
      setKey('');
      await changed();
      setNote(local?'Local mode selected.':'API selected for this session. Send a message to check the connection.');
    }catch{setNote('Check the URL and model. Use HTTPS or a local loopback address without a query string.')}
    finally{setBusy(false)}
  }
  return <section className="provider">
    <h1>{current?'API selected':'Model'}</h1>
    <p>{current ? current.origin+' · '+current.model : 'Use Ollama offline or connect an OpenAI-compatible chat API without installing Ollama.'}</p>
    {current && <GlassButton disabled={busy} onClick={()=>void connect(true)}>Disconnect and use Ollama</GlassButton>}
    <GlassInput className="w-full" aria-label="API URL" type="url" placeholder="https://provider.example/v1" value={url} onValueChange={setUrl}/>
    <GlassInput className="w-full" aria-label="Model ID" placeholder="Model ID" value={model} onValueChange={setModel}/>
    <GlassInput className="w-full" type="password" aria-label="API key" autoComplete="off" placeholder="API key if required" value={key} onValueChange={setKey}/>
    <p>Connecting sends prompts, conversation context and attached text to this provider. Charges may apply. The key stays in memory until disconnect or exit.</p>
    <GlassButton material="tinted" className="accent" disabled={busy||!url.trim()||!model.trim()} onClick={()=>void connect(false)}>Connect API</GlassButton>
    <p role="status">{note}</p>
  </section>
}
