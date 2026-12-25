type Area={x:number;y:number;width:number;height:number};
export type Flight={x:number;y:number;vx:number;vy:number;bounced:boolean};
const gravity=1900;
export const floor=(area:Area)=>area.y+area.height-112;
export const clamp=(n:number,lo:number,hi:number)=>Math.min(hi,Math.max(lo,n));

export function advance(body:Flight,area:Area,seconds:number){
  const dt=clamp(seconds,0,0.05);
  body.x+=body.vx*dt;
  body.y+=body.vy*dt+gravity*dt*dt/2;
  body.vy+=gravity*dt;
  const right=area.x+area.width-92;
  if(body.x<area.x || body.x>right){
    body.x=clamp(body.x,area.x,right);
    body.vx*=-0.52;
  }
  if(body.y<area.y){
    body.y=area.y;
    body.vy=Math.abs(body.vy)*0.3;
  }
  if(body.y<floor(area))return false;
  body.y=floor(area);
  if(!body.bounced && body.vy>200){
    body.bounced=true;
    body.vy=-Math.min(320,body.vy*0.24);
    body.vx*=0.42;
    return false;
  }
  body.vx=body.vy=0;
  return true;
}
