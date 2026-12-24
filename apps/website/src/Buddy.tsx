import {useEffect,useRef} from 'react';

// One cell per pixel. The wider canvas leaves room for a raised hand.
const pose = [
  "........#....#.",
  ".#.#####.####..",
  "..#bbbbbbbbbb#.",
  ".#bbhhhhhhhhb#.",
  ".#bbbhhhhhhbbb#",
  ".#bbsbbhhhhhhb#",
  ".#bbsSSbbbbbbb#",
  ".#bbsSSSSSSS##.",
  ".#SsS##ppppp##.",
  ".##ss##ppppp##.",
  "..#sSSpppppp#..",
  "...#########...",
  "..#rrrdddd#....",
  ".##rRRRRRR##...",
  ".#p#ddddd#p#...",
  ".###ddddd###...",
  "...#nn#nn#.....",
  "...##..###....."
];
const colors:Record<string,string> = {
  b:'#483637',h:'#634c49',s:'#a05e44',S:'#e0976f',p:'#f8cba6',
  '#':'#181517',r:'#691e35',R:'#b73847',d:'#292333',n:'#323442'
};

export function Buddy(){
  const canvas=useRef<HTMLCanvasElement>(null);
  useEffect(()=>{
    const el=canvas.current!;
    const ctx=el.getContext('2d')!;
    const actor=el.closest<HTMLElement>('.character')!;
    const reduce=matchMedia('(prefers-reduced-motion: reduce)');
    let timer=0,previous='';
    function draw(){
      clearTimeout(timer);
      if(document.hidden)return;
      const tick=reduce.matches?0:Math.floor(performance.now()/100)%104;
      const flying=actor.hasAttribute('data-flying');
      const wave=!flying && (tick>=20&&tick<32 || !reduce.matches&&actor.matches(':hover'));
      const front=!flying && (wave||tick===47||tick===75);
      const left=flying?actor.dataset.direction==='back':tick>47&&tick<75;
      const blink=!flying && (tick===13||tick===14||tick===59||tick===93);
      const raised=wave && tick%6<3;
      const key=[front,left,blink,wave,raised,flying].join();
      if(key!==previous){
        previous=key;
        const rows=pose.slice();
        if(front){
          rows[7]='.#bsSSSSSSSSb#.';
          rows[8]='.#bSp##ppp##p#.';
          rows[9]='.#bSp##ppp##p#.';
          rows[10]='..#spppppppp#..';
        }else if(blink)rows[8]='.#SsSSSpppppSS.';
        if(flying){
          rows[16]='..##nn#nn##....';
          rows[17]='..##....###....';
        }
        ctx.clearRect(0,0,19,18);
        ctx.save();
        if(left){ctx.translate(19,0);ctx.scale(-1,1)}
        function pixel(x:number,y:number,c:string){
          ctx.fillStyle=colors[c];ctx.fillRect(x+2,y,1,1);
        }
        rows.forEach((row,y)=>[...row].forEach((c,x)=>{
          if(c!=='.'&&!(wave&&x>=10&&y>=13&&y<16))pixel(x,y,c);
        }));
        if(wave){
          const arm=raised?['..##.','.#pp#','.#pp#','##rr#','#rr#.','###..']:['...##','..#pp','###pp','#rr##','###..'];
          arm.forEach((row,y)=>[...row].forEach((c,x)=>{
            if(c!=='.')pixel(10+x,(raised?9:10)+y,c);
          }));
        }
        ctx.restore();
      }
      if(!reduce.matches)timer=window.setTimeout(draw,80);
    }
    draw();
    reduce.addEventListener('change',draw);
    document.addEventListener('visibilitychange',draw);
    return ()=>{clearTimeout(timer);reduce.removeEventListener('change',draw);document.removeEventListener('visibilitychange',draw)};
  },[]);
  return <canvas className="buddy-art" ref={canvas} width="19" height="18" aria-hidden="true"/>;
}
