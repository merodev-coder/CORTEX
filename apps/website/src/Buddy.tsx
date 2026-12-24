import {useEffect,useRef} from 'react';
import sheet from '../../visuals/pixel/pixel.json';

type Clip=typeof sheet.animations.idle;
function frameAt(clip:Clip,ms:number){
  let elapsed=ms%clip.ms.reduce((a,b)=>a+b,0);
  for(let i=0;i<clip.frames.length;i++){
    if(elapsed<clip.ms[i])return clip.frames[i];
    elapsed-=clip.ms[i];
  }
  return clip.frames[0];
}

export function Buddy({listening}:{listening:boolean}){
  const ref=useRef<HTMLSpanElement>(null);
  useEffect(()=>{
    const sprite=ref.current!;
    const actor=sprite.closest<HTMLElement>('.character')!;
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    const clips=sheet.animations;
    const start=performance.now();
    let timer=0;
    function draw(){
      clearTimeout(timer);
      if(document.hidden)return;
      const time=(performance.now()-start)%13600;
      const frame=reduced.matches?(listening?24:16):
        listening?frameAt(clips.listen,time):
        actor.matches(':hover')||time<1500?frameAt(clips.greet,time):
        time<5400?frameAt(clips.idle,time-1500):
        time<6600?frameAt(clips.turn,time-5400):
        time<10400?frameAt(clips.idle,time-6600):
        time<10960?frameAt(clips.up,time-10400):
        time<11520?frameAt(clips.down,time-10960):16;
      sprite.style.setProperty('--idle-x',(frame%4)*100/3+'%');
      sprite.style.setProperty('--idle-y',Math.floor(frame/4)*100/7+'%');
      if(!reduced.matches)timer=window.setTimeout(draw,45);
    }
    draw();
    reduced.addEventListener('change',draw);
    document.addEventListener('visibilitychange',draw);
    return ()=>{clearTimeout(timer);reduced.removeEventListener('change',draw);document.removeEventListener('visibilitychange',draw)};
  },[listening]);
  return <span ref={ref} className="buddy-art" aria-hidden="true"/>;
}
