import {VoiceStrings} from './VoiceStrings';
import {PixelSprite} from './PixelSprite';
import { useEffect, useRef, useState } from 'react';
import { GlassButton } from '../../../../visuals/controls/glass-button';
import { GlassSelect } from '../../../../visuals/controls/glass-select';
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

export function Quick(){
  const [text,setText]=useState('');
  const [message,report]=useState('');
  const [status,setStatus]=useState<Status>();
  const [listening,listen]=useState(false);
  const [waiting,wait]=useState(false);
  const [level,meter]=useState(0);
  const [workspace,choose]=useState<string|null>(null);
  const [folders,setFolders]=useState<{id:string;name:string}[]>([]);
  const active=useRef(false);
  const cancelled=useRef(false);
  const target=useRef<string|null>(null);
  const ai=useRef<Status|undefined>(undefined);
  async function run(phrase:string){
    if(!phrase.trim())return;
    wait(true);report('');
    const state=ai.current;
    const model=state?.models.includes(state.defaultModel)?state.defaultModel:state?.models[0]??'';
    try { report(await window.cortex.quickAsk({text:phrase,workspace:target.current,model})); }
    catch {report('Could not finish. Check the model, microphone or workspace. Existing files are protected.')}
    finally{wait(false)}
  }
  async function record(){
    if(active.current){cancelled.current=true;await window.cortex.stopVoice();return}
    active.current=true;cancelled.current=false;
    listen(true);report('');setText('');
    try{
      const voice=(await window.cortex.dictate()).trim();
      if(cancelled.current)return;
      setText(voice);
      if(!voice)report('No speech heard. Type below or try again.');
      else if(ai.current && !ai.current.connection) await run(voice);
      else report('Review the transcript and press Send.');
    }catch{if(!cancelled.current)report('Speech unavailable. Type your request or check Windows speech settings.')}
    finally{active.current=false;listen(false)}
  }
  useEffect(()=>{
    const close=(e:KeyboardEvent)=>{if(e.key==='Escape')window.cortex.dismiss()};
    const start=()=>{if(!active.current)void record()};
    const off=window.cortex.onLevel(meter);
    window.addEventListener('keydown',close);
    void window.cortex.listWorkspaces().then(items=>{
      setFolders(items);if(items.length===1){target.current=items[0].id;choose(items[0].id)}
    });
    void window.cortex.ollamaStatus().then(data=>{ai.current=data as Status;setStatus(ai.current)}).catch(()=>report('Local backend unavailable.'));
    if(document.hasFocus())start();else window.addEventListener('focus',start,{once:true});
    return ()=>{off();window.removeEventListener('keydown',close);window.removeEventListener('focus',start)};
  },[]);
  return <section className="quick">
    <header><PixelSprite pose={waiting?'turn':listening?'listen':'idle'}/><strong>{waiting?'Working…':listening?'Listening…':'Pixel'}</strong>
      <VoiceStrings level={level} live={listening&&!waiting}/>
      <GlassButton size="sm" onClick={()=>window.cortex.dismiss()}>Close</GlassButton></header>
    <form onSubmit={e=>{e.preventDefault();void run(text)}}>
      <GlassInput className="w-full" aria-label="Quick request" value={text} onValueChange={setText} maxLength={2000} placeholder="What can I help with?" disabled={waiting}/>
      <GlassButton type="button" disabled={waiting} onClick={()=>void record()}>{listening?'Stop':'Mic'}</GlassButton>
      <GlassButton type="submit" disabled={!text.trim()||waiting||listening}>Send</GlassButton>
    </form>
    <div className="dest"><small>{status?.connection?.origin ?? 'On this PC'}</small>
      {folders.length>0 && <GlassSelect label="Folder" placeholder="Choose folder" value={workspace} options={folders.map(f=>({value:f.id,label:f.name}))} onValueChange={id=>{target.current=id;choose(id)}}/>}
    </div>
    <output role="status">{message}</output>
  </section>
}
