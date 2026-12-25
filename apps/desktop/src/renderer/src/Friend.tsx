import {actionRequest,needsChatModel} from '../../commands';
import type {Status} from './Companion';
import {VoiceStrings} from './VoiceStrings';
import {GlassSelect} from '../../../../visuals/controls/glass-select';
import {GlassButton} from '../../../../visuals/controls/glass-button';
import {useEffect,useRef,useState} from 'react';
import {PixelSprite, type Pose} from './PixelSprite';

export function Friend(){
  const [pose,setPose]=useState<Pose>('idle');
  const [motion,animate]=useState('');
  const [listening,setListening]=useState(false);
  const [side,setSide]=useState<string|null>(null);
  useEffect(()=>{
    const media=matchMedia('(prefers-reduced-motion: reduce)');
    const update=()=>window.cortex.gesture(media.matches?'reduce':'animate');
    update();
    media.addEventListener('change',update);
    return ()=>media.removeEventListener('change',update);
  },[]);
  useEffect(()=>window.cortex.onFriend((channel,value)=>{
    if(channel==='session')setSide(value);
    else if(value==='flip'||value==='fall'||value==='recover'||value==='dizzy'){
      animate(value);
      setPose(value==='recover'||value==='dizzy'?'blink':'cheer');
    }else {animate('');setPose(value as Pose)}
  }),[]);
  const start=useRef<number|null>(null);
  useEffect(()=>window.cortex.onListening(setListening),[]);
  function finish(mode:'cancel'|'end'){
    start.current=null;
    setPose('idle');
    window.cortex.gesture(mode);
  }
  return <div className={'companion '+(side?'speaking':'')} style={{'--offset':(Number(side)||0)+'px'} as React.CSSProperties}>
    {side&&<Caption/>}
    <div className="actor" data-motion={motion}>
    <PixelSprite pose={listening?'listen':pose}/>
    {motion==='dizzy'&&<div className="dizzy-stars" aria-hidden="true"><i/><i/><i/></div>}
    <GlassButton className="pet" aria-label="Talk to your companion" pull={false}
    onPointerEnter={()=>{window.cortex.gesture("still");if(!motion)setPose("wave")}}
    onPointerLeave={()=>{if(!motion&&start.current===null)setPose('idle')}}
    onPointerDown={e=>{
      if(e.button!==0)return;
      start.current=e.screenX;
      e.currentTarget.setPointerCapture(e.pointerId);
      window.cortex.gesture('start');
    }}
    onPointerMove={e=>{
      if(e.buttons!==1||start.current===null)return;
      if(e.screenX!==start.current)setPose(e.screenX>start.current?'right':'left');
      start.current=e.screenX;
      window.cortex.gesture('move');
    }}
    onPointerUp={e=>{if(e.button===0)finish('end')}}
    onPointerCancel={()=>finish('cancel')}
    onKeyDown={e=>{if(!e.repeat&&(e.key==='Enter'||e.key===' '))window.cortex.gesture('open')}}
  ><span className="sr-only">Talk to Pixel</span></GlassButton>
    </div>
  </div>
}

function Caption(){
  const [level,meter]=useState(0);
  const [text,edit]=useState('');
  const [note,report]=useState('Listening…');
  const [result,answer]=useState('');
  const [folders,list]=useState<{id:string;name:string}[]>([]);
  const [folder,choose]=useState<string|null>(null);
  const [waiting,setWaiting]=useState(false);
  const input=useRef<HTMLFormElement>(null);
  const speech=useRef<Promise<string>|null>(null);
  const cancelled=useRef(false);
  const typed=useRef(false);
  const sending=useRef(false);
  const [capturing,setCapturing]=useState(false);
  const submitSpeech=useRef(send);
  submitSpeech.current=send;
  function start(){
    if(speech.current||sending.current||cancelled.current)return;
    typed.current=false;
    setCapturing(true);
    report('Listening…');
    meter(0);
    input.current?.querySelector('textarea')?.focus();
    speech.current=window.cortex.dictate().then(words=>{
      if(!typed.current && !cancelled.current){
        edit(words);
        if(!words.trim())report('No speech heard · Try again');
        else if(document.hasFocus())void submitSpeech.current(words);
        else report('Paused · Enter to send');
      }
      return words;
    }).catch(error=>{
      if(!typed.current)report(String(error).includes('Microphone unavailable')?'Check Windows microphone access':'Try Win + H or type below');
      return '';
    }).finally(()=>{speech.current=null;setCapturing(false)});
  }

  useEffect(()=>{
    cancelled.current=false;
    const off=window.cortex.onLevel(value=>{
      if(typed.current)return;
      meter(value);
      if(value===-1)report('Transcribing on this PC…');
    });
    const close=(e:KeyboardEvent)=>{if(e.key==='Escape')window.cortex.dismiss()};
    window.addEventListener('keydown',close);
    void window.cortex.listWorkspaces().then(items=>{
      list(items);
    });
    if(document.hasFocus())start();else window.addEventListener('focus',start,{once:true});
    return ()=>{off();cancelled.current=true;window.removeEventListener('keydown',close);window.removeEventListener('focus',start)};
  },[]);
  async function send(spoken?:string){
    if(sending.current)return;
    if(spoken===undefined&&speech.current&&!typed.current){
      await window.cortex.finishVoice().catch(()=>undefined);
      return;
    }
    sending.current=true;
    setWaiting(true);
    try{
      const phrase=(spoken??text).trim();
      if(!phrase||cancelled.current)return;
      if(phrase.length>2000){report('Shorten your request to 2,000 characters.');return}
      report('Working…');
      const status=needsChatModel(phrase)?await window.cortex.ollamaStatus().catch(()=>null) as Status|null:null;
      if(cancelled.current)return;
      const model=status?.models.includes(status.defaultModel)?status.defaultModel:status?.models[0]??'';
      const reply=await window.cortex.quickAsk({text:phrase,workspace:folder,model});
      answer(reply);
      report('');
      if(!actionRequest(phrase)||/^(?:Created|Updated|Renamed|Showing|Restored|Opened|Launch requested|Paint launch|Drawing|Cat strokes|Face strokes|Buttons|Pressed)\b/.test(reply))edit('');
      requestAnimationFrame(()=>input.current?.querySelector('textarea')?.focus());
    }catch{report('Check the model and folder, then retry.')}
    finally{sending.current=false;setWaiting(false)}
  }
  return <form className="caption" ref={input} onSubmit={e=>{e.preventDefault();void send()}}>
    <div className="caption-line">
      <span className="caption-signal" aria-hidden="true"><i/><i/><i/><i/><i/></span>
      <output key={note||result} role="status" tabIndex={result&&!note?0:-1}>{note||result}</output>
      {note==='Listening…'&&<VoiceStrings live level={level}/>}
      {!waiting&&!capturing&&!text&&<GlassButton size="sm" type="button" className="listen-again" pull={false}
        onClick={()=>start()} aria-label="Listen again" title="Listen again">
        <svg aria-hidden="true" viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round">
          <rect x="9" y="2" width="6" height="13" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v4m-4 0h8"/>
        </svg>
      </GlassButton>}
      {text&&!waiting&&<kbd aria-hidden="true">↵</kbd>}
    </div>
    <textarea rows={2} onKeyDown={e=>{
        if(e.key==='Enter'&&!e.shiftKey&&!e.nativeEvent.isComposing){e.preventDefault();if(!e.repeat)void send()}
      }} aria-label="Request for Pixel" placeholder="Speak or type…" maxLength={2000}
      value={text} readOnly={waiting} onChange={e=>{
        if(!typed.current&&speech.current)void window.cortex.stopVoice();
        typed.current=true;edit(e.target.value);report('Enter to send · Esc to close');
      }}/>
    {folders.length>1&&<GlassSelect label="Folder" placeholder="Automatic location" value={folder}
      options={folders.map(f=>({label:f.name,value:f.id}))} onValueChange={choose}/>}
  </form>
}
