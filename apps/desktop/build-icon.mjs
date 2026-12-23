import { mkdirSync, writeFileSync } from 'node:fs';

// Windows ICO with a 32-bit DIB and transparency mask per size.
const sizes = [16, 24, 32, 48, 64, 128, 256];
const index = Buffer.alloc(6+16*sizes.length);
index.writeUInt16LE(1,2);
index.writeUInt16LE(sizes.length,4);
let offset = index.length;
const frames = sizes.map((size,i)=>{
  const pixels = size*size*4;
  const maskStride = Math.ceil(size/32)*4;
  const frame = Buffer.alloc(40+pixels+size*maskStride);
  frame.writeUInt32LE(40);
  frame.writeUInt32LE(size,4);
  frame.writeUInt32LE(size*2,8);
  frame.writeUInt16LE(1,12);
  frame.writeUInt16LE(32,14);
  frame.writeUInt32LE(pixels,20);
  for (let row=0;row<size;row++) for(let col=0;col<size;col++){
    const x = (col+.5)*64/size, y = 64-(row+.5)*64/size;
    if (Math.hypot(Math.max(0,Math.abs(x-32)-17),Math.max(0,Math.abs(y-32)-17))>15) {
      frame[40+pixels+row*maskStride+(col>>3)] |= 128>>(col%8);
      continue;
    }
    const corner = (a,b)=>a>=8 && a<30 && b>=11 && b<30 && (a<14 || b<17);
    const color = corner(x,y)||corner(64-x,64-y) ? 0xfff6f3e9 :
      Math.max(Math.abs(x-32),Math.abs(y-32))<7 ? 0xffdcf64c : 0xff16183b;
    frame.writeUInt32LE(color,40+4*(row*size+col));
  }
  const pos=6+i*16;
  index[pos]=index[pos+1]=size%256;
  index.writeUInt16LE(1,pos+4);
  index.writeUInt16LE(32,pos+6);
  index.writeUInt32LE(frame.length,pos+8);
  index.writeUInt32LE(offset,pos+12);
  offset+=frame.length;
  return frame;
});
mkdirSync('out/native',{recursive:true});
writeFileSync('out/native/cortex.ico',Buffer.concat([index,...frames]));
