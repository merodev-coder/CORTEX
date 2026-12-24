import {useEffect,useRef} from 'react';

export function VoiceStrings({level,live}:{level:number;live:boolean}){
  const canvas=useRef<HTMLCanvasElement>(null);
  const volume=useRef(0);
  volume.current=live?level:0;
  useEffect(()=>{
    const el=canvas.current!;
    const ctx=el.getContext('2d')!;
    const reduce=matchMedia('(prefers-reduced-motion: reduce)');
    let frame=0,amp=0;
    const draw=(now:number)=>{
      const t=reduce.matches?0:now/1000;
      const w=el.width,h=el.height;
      amp+=(volume.current-amp)*.21;
      ctx.clearRect(0,0,w,h);
      const pulse=live?.24+Math.min(.72,amp*.023):.25;
      const colors=['#ffffff','#c8c8cd','#ebebf0','#aaaab4'];
      for(let i=0;i<24;i++){
        const phase=i/24*Math.PI*2;
        ctx.strokeStyle=colors[i%4];
        ctx.globalAlpha=i%6===0?.98:.42;
        ctx.lineWidth=i%6===0?2.8:1.3;
        ctx.beginPath();
        for(let k=0;k<=146;k++){
          const u=k/146;
          const taper=Math.sin(u*Math.PI)**1.25;
          const y=Math.sin(u*12+phase+t*2.5)*.61+Math.sin(u*23-phase+t*3)*.31+.08*Math.sin(u*31+phase+t*4);
          ctx.lineTo(w*u,h*(.5+taper*y*pulse*.5));
        }
        ctx.stroke();
      }
      if(!reduce.matches)frame=requestAnimationFrame(draw);
    };
    function reset(){cancelAnimationFrame(frame);draw(performance.now())}
    reset();reduce.addEventListener('change',reset);
    return ()=>{cancelAnimationFrame(frame);reduce.removeEventListener('change',reset)};
  },[live]);
  return <canvas className="strings" aria-hidden="true" ref={canvas} width={1050} height={210}/>;
}
