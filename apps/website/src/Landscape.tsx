import {useEffect,useRef} from 'react';

// Draw in logical pixels. The same horizon anchors the character and the ledge.
export function Landscape(){
  const ref=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const canvas=ref.current!;
    const ctx=canvas.getContext('2d')!;
    const reduce=matchMedia('(prefers-reduced-motion: reduce)');
    const actor=canvas.parentElement!.querySelector<HTMLElement>('.character')!;
    let frame=0;
    let stops=[0,1,2];
    const smooth=(value:number)=>{
      const a=Math.min(1,Math.max(0,value));
      return a*a*(3-2*a);
    };
    function size(){
      canvas.width=Math.ceil(innerWidth/Math.max(2,Math.round(innerWidth/440)));
      canvas.height=Math.round(canvas.width*innerHeight/innerWidth);
      const middle=canvas.parentElement!.querySelector<HTMLElement>('#shortcuts')!;
      stops=[0,middle.offsetTop,document.documentElement.scrollHeight-innerHeight];
      paint(0);
    }
    function paint(time:number){
      const w=canvas.width,h=canvas.height;
      const narrow=innerWidth<=800;
      const section=scrollY<stops[1]?0:1;
      const distance=Math.max(1,stops[section+1]-stops[section]);
      const progress=Math.max(0,Math.min(2,section+(scrollY-stops[section])/distance));
      const segment=Math.min(1,Math.floor(progress));
      const u=progress-segment;
      const step=reduce.matches?Math.round(u):smooth((u-.12)/.76);
      const scroll=segment+step;
      const flight=4*step*(1-step);
      const zoom=reduce.matches?1:1-.13*scroll-.21*flight;
      const short=narrow&&innerHeight<=570;
      const t=reduce.matches?0:time/1000;
      const base=narrow?(innerHeight<=760?.89:.81):.706;
      const heights=[base,base-(narrow?.024:.09),base+.035];
      const gap=w*(narrow?.94:.535)*zoom;
      const anchor=short?.84:narrow?.5+.09*Math.sin(scroll*Math.PI):.743-.042*Math.sin(scroll*Math.PI*.63)+.103*Math.sin(scroll*Math.PI);
      const center=w*anchor;
      const ground=h*(heights[segment]*(1-step)+heights[segment+1]*step);
      const lift=flight*h*(narrow?.087:.205);
      actor.style.left=100*anchor+'%';
      actor.style.top=100*(ground-lift)/h+'%';
      actor.style.setProperty('--scale',String(zoom));
      actor.style.setProperty('--label',String(Math.max(0,1-2*flight)));
      actor.style.setProperty('--tilt',String((step-.5)*24)+'deg');
      actor.toggleAttribute('data-flying',flight>.06);
      const x=Math.floor(w*((narrow?.5:.743)-scroll*(.12)));
      const y=Math.floor(h*(base-(narrow?.04:.095)*scroll));
      const r=Math.round((narrow?Math.min(w*.32,h*.152):Math.min(w*.178,h*.249))*zoom);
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
          const u=(i/w-.5)/zoom+.5+scroll*(.044+layer*.054);
          const v=Math.sin(u*16+layer*4)*.05+Math.cos(u*36+layer)*.022+Math.sin(u*93+layer)*.009;
          const b=Math.floor(((narrow?.84:.73)+layer*.063+v*zoom)*h+rnd()*2);
          ctx.fillStyle=col;ctx.fillRect(i,b,1,h);
          if(layer>0 && rnd()<.3)pine(i,b,Math.floor((rnd()*layer*6+2)*zoom));
        }
      }
      const box=(a:number,b:number,d:number,e:number,c:string)=>{
        ctx.fillStyle=c;ctx.fillRect(Math.round(a),Math.round(b),Math.ceil(d),Math.ceil(e));
      };
      // Each landmark lives in the same world as its hill. The camera follows
      // the jump, so reversing the scroll retraces the same path.
      heights.forEach((height,index)=>{
        seed=3245+index*101;
        const cx=Math.round(center+(index-scroll)*gap);
        const top=Math.round(ground+(height*h-ground)*zoom);
        const half=Math.round(gap*.29);
        if(cx+gap<0||cx-gap>w)return;
        for(let i=-half*2;i<=half*2;i++){
          const f=Math.max(0,Math.abs(i)/half-.7);
          const b=top+Math.floor(f*f*h*.57/3)*3;
          if(b>=h)continue;
          const a=cx+i;
          box(a,b,1,h,'#10132e');
          box(a,b,1,4+rnd()*6,'#31335f');
          box(a,b,1,2+rnd()*2,'#6c786b');
          box(a,b,1,1+rnd(),'#bbd78a');
          if(rnd()<.21)box(a,b-Math.floor(rnd()*4),1,3,'#e2f9a4');
          if(i%4===0)box(a,b+9+Math.floor(rnd()*24),3,2,'#21244c');
          if(Math.abs(i)>half*.5&&rnd()<.1)box(a,b-4,2,2,index===1?'#ffc988':'#f4b5cd');
        }
        const unit=Math.max(1,Math.round(half/29));
        ctx.fillStyle='#10132e';
        for(let k=0;k<4;k++){
          const dir=index===1?-1:1;
          pine(cx+dir*Math.round(half*(.76+k*.095)),top+Math.floor(h*.09),Math.round((.18+.047*k)*h*zoom));
        }
        if(index===1){
          // A radio tower for the voice shortcut.
          const pole=cx+Math.floor(half*.65);
          const tip=top-22*unit;
          box(pole,tip,unit,23*unit,'#181937');
          for(let j=0;j<8;j++){
            box(pole-j,tip+unit*11+j*unit*1.5,1,2*unit,'#181937');
            box(pole+j,tip+unit*11+j*unit*1.5,1,2*unit,'#181937');
          }
          box(pole-unit,tip-unit,3*unit,3*unit,'#dcf64c');
          for(let k=1;k<=3;k++){
            ctx.globalAlpha=.58+.4*Math.sin(t*3-k);
            for(let j=-3;j<=3;j++){
              const d=Math.round(Math.cos(j*.22)*k*4*unit);
              for(const dir of [-1,1])box(pole+dir*d,tip+j*k*unit*.82,unit,unit*k,'#f6f3e9');
            }
          }
          ctx.globalAlpha=1;
        }
        if(index===2){
          // Warm cabin windows mark the local-first stop.
          const a=cx-Math.floor(half*.91),b=top-10*unit;
          box(a,b,13*unit,11*unit,'#282044');
          box(a+9*unit,b-7*unit,2*unit,7*unit,'#1b1b39');
          for(let j=0;j<8;j++)box(a+(j-1)*unit,b-j*unit,(15-2*j)*unit,unit,'#131632');
          box(a+2*unit,b+3*unit,4*unit,4*unit,'#ffcc7b');
          box(a+8*unit,b+2*unit,3*unit,8*unit,'#a46758');
          for(let j=0;j<4;j++){
            const drift=(t*3+j*4)%16;
            box(a+(9+Math.sin(drift*.45)*2)*unit,b-(9+drift)*unit,3*unit,2*unit,'#ede4f04f');
          }
        }
      });
      const shade=ctx.createLinearGradient(0,0,narrow?0:w*.7,narrow?h*.7:0);
      shade.addColorStop(0,'#0d0f2ed9');shade.addColorStop(.55,'#101232b8');shade.addColorStop(1,'#14163800');
      ctx.fillStyle=shade;ctx.fillRect(0,0,w,h);
      if(!narrow){
        const shadow=ctx.createLinearGradient(w*.26,0,w*.62,0);
        shadow.addColorStop(0,'#0f102d90');shadow.addColorStop(.57,'#10123296');shadow.addColorStop(1,'#10123200');
        ctx.globalAlpha=Math.min(scroll,1);
        ctx.fillStyle=shadow;ctx.fillRect(0,0,w,h);ctx.globalAlpha=1;
      }
    }
    function render(time:number){
      frame=0;
      if(document.hidden)return;
      paint(time);
      if(!reduce.matches)frame=requestAnimationFrame(render);
    }
    function resume(){cancelAnimationFrame(frame);frame=requestAnimationFrame(render)}
    function scrollStatic(){if(reduce.matches)resume()}
    window.addEventListener('scroll',scrollStatic,{passive:true});
    size();resume();
    window.addEventListener('resize',size);
    document.addEventListener('visibilitychange',resume);
    reduce.addEventListener('change',resume);
    return ()=>{window.removeEventListener("scroll",scrollStatic);cancelAnimationFrame(frame);window.removeEventListener('resize',size);document.removeEventListener('visibilitychange',resume);reduce.removeEventListener('change',resume)};
  },[]);
  return <canvas ref={ref} className="landscape" aria-hidden="true"/>;
}
