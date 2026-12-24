import {GlassButton} from '../../../../visuals/controls/glass-button';

export function Friend(){
  return <GlassButton className="pet" aria-label="Talk to your companion" pull={false}
    onPointerDown={e=>{
      if(e.button!==0)return;
      e.currentTarget.setPointerCapture(e.pointerId);
      window.cortex.gesture('start');
    }}
    onPointerMove={e=>{if(e.buttons===1)window.cortex.gesture('move')}}
    onPointerUp={e=>{if(e.button===0)window.cortex.gesture('end')}}
    onPointerCancel={()=>window.cortex.gesture('cancel')}
    onKeyDown={e=>{if(!e.repeat&&(e.key==='Enter'||e.key===' '))window.cortex.gesture('open')}}
  ><i className="sprite" aria-hidden="true"/></GlassButton>
}
