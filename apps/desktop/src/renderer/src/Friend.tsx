import {GlassButton} from '../../../../visuals/controls/glass-button';
import {useEffect,useRef,useState} from 'react';
import {PixelSprite, type Pose} from './PixelSprite';

export function Friend(){
  const [pose,setPose]=useState<Pose>('idle');
  const [listening,setListening]=useState(false);
  const start=useRef<number|null>(null);
  useEffect(()=>window.cortex.onListening(setListening),[]);
  function finish(mode:'cancel'|'end'){
    start.current=null;
    setPose('idle');
    window.cortex.gesture(mode);
  }
  return <GlassButton className="pet" aria-label="Talk to your companion" pull={false}
    onPointerEnter={()=>setPose('wave')}
    onPointerLeave={()=>{if(start.current===null)setPose('idle')}}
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
  ><PixelSprite pose={listening?'listen':pose}/></GlassButton>
}
