import {
  CanvasTexture, ExtrudeGeometry, Group, Mesh, MeshBasicMaterial,
  MeshStandardMaterial, PlaneGeometry, Shape, SRGBColorSpace,
} from 'three';
import { RoundedBoxGeometry } from 'three/examples/jsm/geometries/RoundedBoxGeometry.js';

const ivory = '#f6f3e9', citron = '#dcf64c';

// Bevel the perimeter independently of the corner radius.
function plate(width:number, height:number, radius:number, depth:number, color:string, bevel=.045) {
  const x = width/2 - bevel, y = height/2 - bevel, r = radius - bevel;
  const path = new Shape();
  path.moveTo(x-r,y);
  path.lineTo(-x+r,y);
  path.quadraticCurveTo(-x,y,-x,y-r);
  path.lineTo(-x,-y+r);
  path.quadraticCurveTo(-x,-y,-x+r,-y);
  path.lineTo(x-r,-y);
  path.quadraticCurveTo(x,-y,x,-y+r);
  path.lineTo(x,y-r);
  path.quadraticCurveTo(x,y,x-r,y);
  const geo = new ExtrudeGeometry(path, {
    depth: depth - 2*bevel, bevelSize: bevel, bevelThickness: bevel,
    bevelSegments: 6, curveSegments: 14,
  });
  geo.center();
  return new Mesh(geo, new MeshStandardMaterial({ color, roughness:.29, metalness:.14 }));
}

function legend(color:string) {
  const canvas = document.createElement('canvas');
  canvas.width = 512;
  canvas.height = 256;
  const ctx = canvas.getContext('2d')!;
  ctx.fillStyle = color;
  ctx.font = '600 205px Arial, sans-serif';
  ctx.textAlign = 'center';
  ctx.fillText('Alt',256,199);
  const map = new CanvasTexture(canvas);
  map.colorSpace = SRGBColorSpace;
  map.anisotropy = 4;
  return new Mesh(new PlaneGeometry(1.28,.64), new MeshBasicMaterial({ map, transparent:true, depthWrite:false }));
}

export function keycap(dark:boolean) {
  const group = new Group();
  const face = plate(2.05,1.89,.28,.61,dark ? '#272b5d' : '#efece3',.115);
  face.material.roughness = dark ? .57 : .51;
  // The skirt widens towards the switch housing.
  const pos = face.geometry.getAttribute('position');
  for(let i=0;i<pos.count;i++){
    const k = 1 - .23 * pos.getZ(i);
    pos.setXY(i,pos.getX(i)*k,pos.getY(i)*k);
  }
  face.geometry.computeVertexNormals();
  const rim = plate(2.16,1.99,.29,.13,dark ? '#9399cd':'#b8bace');
  const base = plate(2.08,1.92,.27,.23,'#101332');
  const glow = plate(1.93,1.77,.24,.08,citron,.023);
  glow.material.emissive.set('#92ad19');
  const text = legend(dark ? citron : '#14162d');
  text.position.z = .309;
  rim.position.z = -.317;
  glow.position.z = -.408;
  base.position.z = -.55;
  group.add(face,rim,base,glow,text);
  return group;
}

export function emblem() {
  const group = new Group();
  const back = plate(3.25,3.25,.78,.46,'#3c426c',.11);
  const trim = plate(3.22,3.22,.77,.14,'#969ec9',.045);
  const face = plate(3.19,3.19,.76,.21,'#15193e',.09);
  face.material.roughness = .46;
  trim.position.z = .17;
  face.position.z = .29;
  group.add(back,trim,face);
  for (const sign of [1,-1]) {
    const elbow = new Shape();
    elbow.moveTo(-1.11,.27);
    elbow.lineTo(-1.11,1.03);
    elbow.lineTo(-.19,1.03);
    elbow.lineTo(-.19,.82);
    elbow.lineTo(-.9,.82);
    elbow.lineTo(-.9,.27);
    elbow.closePath();
    const corner = new Mesh(new ExtrudeGeometry(elbow,{
      depth:.13, bevelSize:.045, bevelThickness:.045, bevelSegments:5
    }),new MeshStandardMaterial({color:ivory, roughness:.24, metalness:.16}));
    corner.rotation.z = sign === 1 ? 0 : Math.PI;
    corner.position.z = .443;
    group.add(corner);
  }
  const core = new Mesh(new RoundedBoxGeometry(.76,.76,.34,5,.09),
    new MeshStandardMaterial({color:citron, emissive:'#789400', roughness:.18}));
  core.position.z = .56;
  group.add(core);
  return group;
}
