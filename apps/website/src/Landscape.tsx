import {useEffect,useRef} from 'react';

// Draw in logical pixels. The same horizon anchors the character and the ledge.
export function Landscape(){
  const ref=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const canvas=ref.current!;
    const ctx=canvas.getContext('2d')!;
    const reduce=matchMedia('(prefers-reduced-motion: reduce)');
    const actor=canvas.parentElement!.querySelector<HTMLElement>('.character')!;
    const mailbox=canvas.parentElement!.querySelector<HTMLElement>('.mail-target')!;
    let frame=0;
    let stops:number[]=[];
    let previous=scrollY;
    function size(){
      canvas.width=Math.ceil(innerWidth/Math.max(2,Math.round(innerWidth/440)));
      canvas.height=Math.round(canvas.width*innerHeight/innerWidth);
      stops=Array.from(canvas.parentElement!.querySelectorAll<HTMLElement>('main > section'),scene=>scene.offsetTop);
      paint(0);
    }
    function paint(time:number){
      const w=canvas.width,h=canvas.height;
      const short=innerWidth<=900 && innerHeight<=570 && innerWidth>innerHeight;
      const narrow=innerWidth<=800 || short;
      const section=Math.max(0,Math.min(stops.length-2,stops.filter(y=>scrollY>=y).length-1));
      if(scrollY!==previous)actor.dataset.direction=scrollY>previous?'forward':'back';
      previous=scrollY;
      const distance=Math.max(1,stops[section+1]-stops[section]);
      const progress=Math.max(0,Math.min(stops.length-1,section+(scrollY-stops[section])/distance));
      const segment=Math.min(stops.length-2,Math.floor(progress));
      const u=progress-segment;
      const step=reduce.matches?Math.round(u):u;
      const scroll=segment+step;
      const crossing=4*step*(1-step);
      const zoom=reduce.matches?1:1-.055*scroll-.16*crossing;
      const t=reduce.matches?0:time/1000;
      const base=narrow?(short?.72:.79):.706;
      const heights=[base,base-(narrow?.024:.09),base+.023,base-(narrow?.02:.055),base+.012,base+.035];
      const gap=w*(narrow?.94:.535)*zoom;
      const anchor=short?.84:narrow?.5+.09*Math.sin(scroll*Math.PI):.743-.032*Math.sin(scroll*Math.PI*.63)-.083*Math.sin(2*Math.PI*scroll);
      const center=w*anchor;
      const ground=h*(heights[segment]*(1-step)+heights[segment+1]*step);
      const summit=(index:number)=>Math.round(ground+(heights[index]*h-ground)*zoom);
      const inset=.195;
      const deck=(index:number,amount:number)=>{
        const mix=Math.max(0,Math.min(1,(amount-inset)/(1-2*inset)));
        const sag=Math.min(gap*.047,h*.047)*4*mix*(1-mix);
        return Math.round(summit(index)*(1-mix)+summit(index+1)*mix+sag);
      };
      actor.style.left=100*anchor+'%';
      actor.style.top=100*deck(segment,step)/h+'%';
      actor.style.setProperty('--scale',String(zoom));
      actor.style.setProperty('--label',String(Math.max(0,1-2*crossing)));
      actor.style.setProperty('--stride',(Math.floor(scroll*16)%4)*100/3+'%');
      actor.toggleAttribute('data-walking',crossing>.008);
      mailbox.hidden=Math.abs(scroll-2)>.015;
      const x=Math.floor(w*((narrow?.5:.743)-scroll*.045));
      const y=Math.floor(h*(base-(narrow?.015:.036)*scroll));
      const r=Math.round((narrow?Math.min(w*.32,h*.152):Math.min(w*.178,h*.249))*zoom);
      let seed=115;
      function rnd(){seed=(seed*16807)%2147483647;return seed/2147483647}
      const sky=ctx.createLinearGradient(0,0,0,h);
      sky.addColorStop(0,'#10112c');sky.addColorStop(.41,'#323977');sky.addColorStop(.68,'#8584c9');sky.addColorStop(.82,'#edbec3');sky.addColorStop(1,'#17183b');
      ctx.fillStyle=sky;ctx.fillRect(0,0,w,h);
      const glow=ctx.createRadialGradient(x,y-r,0,x,y-r,2*r);
      glow.addColorStop(0,'#fffdddb3');glow.addColorStop(.48,'#f6b99255');glow.addColorStop(1,'#e6a3c100');
      ctx.fillStyle=glow;ctx.fillRect(0,0,w,h);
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
      heights.forEach((_,index)=>{
        seed=3245+index*101;
        const cx=Math.round(center+(index-scroll)*gap);
        const top=summit(index);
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
          const dir=index%2&&index!==5?-1:1;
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
        if(index>=2&&index<=4){
          const dir=index===3?1:-1;
          const a=cx+dir*Math.floor(half*.69);
          const tile=(x:number,y:number,width:number,height:number,color:string)=>
            box(a+x*unit,top-y*unit,width*unit,height*unit,color);
          const gold='#ffce74',ink='#16183b',wood='#885459';
          if(index===2){
            // The clickable target shares this canvas projection.
            mailbox.style.left=100*a/w+'%';
            mailbox.style.top=100*(top-11*unit)/h+'%';
            mailbox.style.setProperty('--mail-size',Math.max(44,unit*16*innerWidth/w)+'px');
            tile(-1,11,2,12,wood);
            tile(-5,16,10,6,ink);tile(-4,17,8,1,ink);
            tile(-4,15,5,4,'#63689c');tile(-3,14,3,1,gold);
            tile(2,21,1,8,'#f6f3e9');
            // Anchor the hoist to the pole and let the free edge ripple.
            const length=5*unit;
            const phase=Math.floor(t*12)*.42;
            for(let j=0;j<length;j++){
              const u=j/(length-1);
              const wave=reduce.matches?0:Math.round(1.25*unit*u*Math.sin(phase-u*4));
              const flagY=top-21*unit+wave;
              box(a+3*unit+j,flagY,1,3*unit,'#e93649');
              box(a+3*unit+j,flagY,1,1,'#ff896a');
              box(a+3*unit+j,flagY+3*unit-1,1,1,'#a91f3e');
            }
          }else if(index===3){
            // A wooden trail junction.
            tile(-1,21,2,22,wood);
            for(let j=0;j<3;j++){
              const y=20-j*6,d=j===1?-1:1;
              tile(-6,y,12,4,'#bd805f');
              tile(d===1?6:-7,y-1,1,2,'#bd805f');
              tile(-4,y-1,6+j,1,gold);tile(-5,y-4,10,1,ink);
            }
          }else{
            // Two orbiting lights over a small observatory.
            tile(-6,8,12,9,ink);
            for(let j=0;j<6;j++)tile(-6+j,9+j,12-j*2,1,'#838cc1');
            tile(-3,6,2,3,gold);tile(1,6,2,3,gold);
            for(const d of [-1,1])tile(Math.round(d*5*Math.cos(t)),20+Math.round(d*3*Math.sin(t)),2,2,d===1?'#dcf64c':'#fff');
          }
        }
        if(index===5){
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
      // Planks, suspension ropes and posts use the same curve as Pixel's feet.
      for(let i=0;i<heights.length-1;i++){
        const start=center+(i-scroll)*gap;
        const left=Math.round(start+inset*gap),right=Math.round(start+(1-inset)*gap);
        if(right<0||left>w)continue;
        const rail=Math.max(5,Math.round(gap*.053));
        const spacing=Math.max(6,Math.round((right-left)/7));
        const plank=Math.max(3,Math.round(spacing/4));
        for(let a=left;a<=right;a++){
          const y=deck(i,(a-start)/gap),j=a-left;
          const rope=y-rail+Math.round(1.5*Math.sin(Math.PI*(j%spacing)/spacing));
          box(a,rope,1,2,'#312142');
          box(a,rope,1,1,'#e3ad74');
          if(j%spacing===0||a===right){
            box(a-1,rope-2,3,y-rope+5,'#251b3a');
            box(a-1,rope-1,1,y-rope+2,'#a86653');
            box(a-1,rope-3,3,2,'#ffe19c');
          }
          box(a,y,1,5,'#211932');
          if(j%plank!==0){
            box(a,y,1,3,'#a05c47');
            box(a,y,1,1,'#ffcd8e');
          }
        }
      }
      const stacked=narrow && !short;
      const shade=ctx.createLinearGradient(0,0,stacked?0:w*.75,stacked?h*.7:0);
      shade.addColorStop(0,'#0d0f2ed9');shade.addColorStop(.55,'#101232b8');if(short)shade.addColorStop(.78,'#101232a8');
      shade.addColorStop(1,'#14163800');
      ctx.fillStyle=shade;ctx.fillRect(0,0,w,h);
      if(!narrow){
        const shadow=ctx.createLinearGradient(w*.26,0,w*.62,0);
        shadow.addColorStop(0,'#0f102d90');shadow.addColorStop(.57,'#10123296');shadow.addColorStop(1,'#10123200');
        ctx.globalAlpha=Math.min(scroll,1);
        ctx.fillStyle=shadow;ctx.fillRect(0,0,w,h);ctx.globalAlpha=1;
      }
      // Draw stars after shading so they stay bright above the hills.
      seed=901;
      const limit=Math.min(h*.48,cy+r*.82);
      for(let i=0;i<w*.92;i++){
        const a=Math.floor((rnd()*w+scroll*w*.018)%w);
        const b=Math.floor(rnd()*limit);
        if((a-x)**2+(b-cy)**2<(r+2)**2)continue;
        const pulse=.5+.5*Math.sin(t*(1.2+i%4*.41)+i*3.7);
        const bright=i%14===0;
        ctx.globalAlpha=bright?.5+.5*pulse:.17+.58*pulse;
        ctx.fillStyle=i%5?'#f6f3e9':'#abbaff';
        ctx.fillRect(a,b,1,1);
        if(bright){
          const ray=pulse>.85?2:1;
          ctx.globalAlpha*=.64;
          ctx.fillRect(a-ray,b,ray*2+1,1);ctx.fillRect(a,b-ray,1,ray*2+1);
        }
      }
      const meteor=(t+3)%8;
      if(meteor<1.35&&!reduce.matches){
        for(let i=0;i<26;i++){
          ctx.globalAlpha=(1-i/26)*Math.sin(meteor/1.35*Math.PI);
          box(w*.92-meteor*w*.26+i,h*.08+meteor*w*.096-i*.37,1,1,'#fff6dd');
        }
      }
      ctx.globalAlpha=1;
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
