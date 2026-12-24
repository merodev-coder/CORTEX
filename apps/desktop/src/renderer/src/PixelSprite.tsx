import { useEffect, useRef } from 'react';
import sheet from '../../../../visuals/pixel/pixel.json';

export type Pose = keyof typeof sheet.animations;

export function PixelSprite({pose='idle'}:{pose?:Pose}) {
  const ref=useRef<HTMLElement>(null);
  useEffect(()=>{
    const sprite=ref.current!;
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    let timer=0, step=0, index=0;
    const sequence:Pose[]=pose==='idle'?['greet','idle','idle','turn','idle']:[pose];
    function draw(){
      clearTimeout(timer);
      if(document.hidden)return;
      const clip=sheet.animations[sequence[step]];
      const frame=reduced.matches?(pose==='listen'?24:16):clip.frames[index];
      sprite.style.backgroundPosition=(frame%4)*100/3+'% '+Math.floor(frame/4)*100/7+'%';
      if(reduced.matches)return;
      timer=window.setTimeout(draw,clip.ms[index]);
      index=(index+1)%clip.frames.length;
      if(!index)step=(step+1)%sequence.length;
    }
    draw();
    reduced.addEventListener('change',draw);
    document.addEventListener('visibilitychange',draw);
    return ()=>{
      clearTimeout(timer);
      reduced.removeEventListener('change',draw);
      document.removeEventListener('visibilitychange',draw);
    };
  },[pose]);
  return <i className="sprite animated-pixel" ref={ref} aria-hidden="true"/>;
}
