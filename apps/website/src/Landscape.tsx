import {useEffect,useRef} from 'react';

// Draw in logical pixels. The same horizon anchors the character and the ledge.
export function Landscape(){
  const ref=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const canvas=ref.current!;
    const ctx=canvas.getContext('2d')!;
    const reduce=matchMedia('(prefers-reduced-motion: reduce)');
    let frame=0,last=0;
    function size(){
      canvas.width=Math.ceil(innerWidth/Math.max(2,Math.round(innerWidth/440)));
      canvas.height=Math.round(canvas.width*innerHeight/innerWidth);
      paint(0);
    }
    function paint(time:number){
      const w=canvas.width,h=canvas.height;
      const narrow=innerWidth<=800;
      const scroll=scrollY/innerHeight;
      const t=reduce.matches?0:time/1000;
      const x=Math.floor(w*(narrow?.5:.743)),y=Math.floor(h*(narrow?(innerHeight<=760?.89:.81):.706));
      const r=Math.round(narrow?Math.min(w*.32,h*.152):Math.min(w*.178,h*.249));
      let seed=115;
      function rnd(){seed=(seed*16807)%2147483647;return seed/2147483647}
      const sky=ctx.createLinearGradient(0,0,0,h);
      sky.addColorStop(0,'#10112c');sky.addColorStop(.41,'#323977');sky.addColorStop(.68,'#8584c9');sky.addColorStop(.82,'#edbec3');sky.addColorStop(1,'#17183b');
      ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
      const glow=ctx.createRadialGradient(x,y-r,0,x,y-r,2*r);
      glow.addColorStop(0,'#fffdddb3');glow.addColorStop(.48,'#f6b99255');glow.addColorStop(1,'#e6a3c100');
      ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
      for(let i=0;i<w*.78;i++){
        const px=Math.floor(rnd()*w),py=Math.floor(rnd()*h*.69);
        ctx.fillStyle='rgba(249,248,231,'+(.42+.31*Math.sin(t*1.3+i))+')';
        ctx.fillRect(px,py,1,1);
        if(i%23===0){ctx.fillRect(px-1,py,3,1);ctx.fillRect(px,py-1,1,3)}
      }
      const cy=y-r+Math.round(Math.sin(t*.34)*2+Math.min(scroll,2)*r*.16);
      for(let d=-r;d<=r;d++){
        const half=Math.floor(Math.sqrt(r*r-d*d));
        ctx.fillStyle=d<r*.28?'#fff5d3':d<r*.65?'#ffdeb3':'#f5bd9e';
        ctx.fillRect(x-half,cy+d,2*half,1);
      }
      for(let i=0;i<19;i++){
        const px=Math.floor((rnd()*(w+90)+t*(1+i%2))%(w+90))-65;
        const py=Math.floor((.26+rnd()*.49)*h);
        ctx.fillStyle=py>h*.55?'#ecc1cc96':'#9a9cdb33';
        for(let k=0;k<6;k++)ctx.fillRect(px+Math.floor(rnd()*39),py+Math.floor(rnd()*5),Math.floor(rnd()*34+6),1+Math.floor(rnd()*2));
      }
      function pine(a:number,b:number,height:number){
        ctx.fillRect(a,b-height,1,height);
        for(let j=1;j<height*.86;j++){
          const width=Math.floor(j*.25*(.65+.36*Math.cos(j*1.32)));
          ctx.fillRect(a-width,b-height+j,2*width+1,1);
        }
      }
      for(let layer=0;layer<4;layer++){
        const col=['#6665a1','#444684','#2b3064','#1b2048'][layer];
        for(let i=0;i<w;i++){
          const u=(i+scroll*layer*7)/w;
          const v=Math.sin(u*16+layer*4)*.05+Math.cos(u*36+layer)*.022+Math.sin(u*93+layer)*.009;
          const b=Math.floor(((narrow?.84:.73)+layer*.063+v)*h+rnd()*2);
          ctx.fillStyle=col;ctx.fillRect(i,b,1,h);
          if(layer>0 && rnd()<.3)pine(i,b,Math.floor(rnd()*layer*6+2));
        }
      }
      for(let i=0;i<w;i++){
        const dist=Math.abs(i-x)/w;
        const edge=narrow?.32:.133;
        const b=y+Math.floor(Math.max(0,dist-edge)*h*1.4/4)*4;
        if(i<x-w*edge && !narrow){
          const overhang=Math.floor((x-w*edge-i)/3);
          if(overhang<9){
            ctx.fillStyle='#10132e';
            ctx.fillRect(i,y+3+overhang*overhang,1,h);
          }
          continue;
        }
        ctx.fillStyle='#10132e';ctx.fillRect(i,b,1,h);
        ctx.fillStyle='#373865';ctx.fillRect(i,b,1,3+Math.floor(rnd()*3));
        ctx.fillStyle='#a8bd7c';ctx.fillRect(i,b,1,1+Math.floor(rnd()*2));
        if(rnd()<.29){ctx.fillStyle='#dcef9d';ctx.fillRect(i,b-Math.floor(rnd()*4),1,3)}
        if(i%4===0){ctx.fillStyle='#22254c';ctx.fillRect(i,b+7+Math.floor(rnd()*12),3,2)}
      }
      ctx.fillStyle='#10132e';
      for(let i=0;i<12;i++)pine(w-1-Math.floor(rnd()*w*.095),y+Math.floor(h*.09),Math.floor((.09+rnd()*.25)*h));
      const shade=ctx.createLinearGradient(0,0,narrow?0:w*.7,narrow?h*.7:0);
      shade.addColorStop(0,'#0d0f2ed9');shade.addColorStop(.48,'#10123291');shade.addColorStop(1,'#14163800');
      ctx.fillStyle=shade;ctx.fillRect(0,0,w,h);
    }
    function render(time:number){
      frame=0;
      if(document.hidden)return;
      if(time-last>=31||reduce.matches){paint(time);last=time}
      if(!reduce.matches)frame=requestAnimationFrame(render);
    }
    function resume(){cancelAnimationFrame(frame);frame=requestAnimationFrame(render)}
    size();resume();
    window.addEventListener('resize',size);
    document.addEventListener('visibilitychange',resume);
    reduce.addEventListener('change',resume);
    return ()=>{cancelAnimationFrame(frame);window.removeEventListener('resize',size);document.removeEventListener('visibilitychange',resume);reduce.removeEventListener('change',resume)};
  },[]);
  return <canvas ref={ref} className="landscape" aria-hidden="true"/>;
}
