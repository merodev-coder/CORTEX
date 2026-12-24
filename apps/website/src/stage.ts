import {
  DirectionalLight, Group, HemisphereLight, LineSegments, Mesh, MeshBasicMaterial,
  OrthographicCamera, Scene, WebGLRenderer,
} from 'three';
import { fabric, wave } from './atmosphere';
import { emblem, keycap } from './objects';

export function mountStage(canvas: HTMLCanvasElement) {
  const renderer = new WebGLRenderer({canvas, antialias:true, alpha:false});
  const scene = new Scene();
  const camera = new OrthographicCamera(-1,1,1,-1,1,8000);
  camera.position.z = 4000;
  const cloth = fabric(), signal = wave(), logo = emblem();
  const keys = new Group();
  const lightKey = keycap(false), darkKey = keycap(true);
  keys.add(lightKey,darkKey);
  const key = new DirectionalLight(0xfff8ed,1.75);
  key.position.set(-5,6,5);
  const rim = new DirectionalLight(0xaabaff,3.9);
  rim.position.set(4,2,-2);
  const fill = new HemisphereLight(0xe2e6ff,0x7378bb,1.38);
  scene.add(cloth,signal,keys,logo,key,rim,fill);
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  const anchors = ['.voice','.keys','.seal'].map(selector => document.querySelector<HTMLElement>(selector)!);
  let width=0, height=0, scroll=0;
  let centers: { x:number; y:number; size:number }[] = [];
  let frame=0, time=0, last=0, pointerX=0, pointerY=0, tiltX=0, tiltY=0;

  function measure(){
    width = canvas.clientWidth;
    height = canvas.clientHeight;
    if (!width || !height) return;
    // Bound the pixel workload on high density and ultrawide displays.
    renderer.setPixelRatio(Math.min(devicePixelRatio, 1.75, Math.sqrt(3200000/(width*height))));
    renderer.setSize(width,height,false);
    camera.left = -width/2;
    camera.right = width/2;
    camera.top = height/2;
    camera.bottom = -height/2;
    camera.updateProjectionMatrix();
    cloth.material.uniforms.aspect.value = width/height;
    centers = anchors.map(anchor => {
      const box = anchor.getBoundingClientRect();
      return { x: box.left+box.width/2-width/2, y: box.top+scrollY+box.height/2, size: Math.min(box.width,box.height*1.32) };
    });
    const voice = anchors[0].getBoundingClientRect();
    signal.scale.setScalar(Math.min(voice.width,voice.height*1.12));
    keys.scale.setScalar(centers[1].size / 5.55);
    logo.scale.setScalar(centers[2].size / 5.88);
    updateScroll();
  }

  function render(now:number) {
    frame=0;
    if (document.hidden || !centers.length) return;
    const dt = Math.min(.05,(now-last)/1000);
    last=now;
    time = reduced.matches ? 0 : time+dt;
    tiltX = reduced.matches ? 0 : tiltX + (pointerX-tiltX)*(1-Math.exp(-6*dt));
    tiltY = reduced.matches ? 0 : tiltY + (pointerY-tiltY)*(1-Math.exp(-6*dt));
    cloth.material.uniforms.time.value = time;
    cloth.material.uniforms.travel.value = reduced.matches ? 0 : scroll/height;
    signal.material.uniforms.time.value = time;
    const place = (group: Group | typeof signal, index:number) => {
      const center = centers[index];
      const y = height/2 + scroll - center.y;
      const offset = reduced.matches ? 0 : y/height;
      group.visible = Math.abs(y) < height*.5 + center.size*.66;
      group.position.set(center.x,y,0);
      return offset;
    };
    const v = place(signal,0);
    signal.rotation.set(-.28+tiltY*.21+v,.28+tiltX*.23,-.32+.14*Math.sin(time*.3));
    signal.material.uniforms.strength.value = Math.max(0,1-v*1.7);
    signal.visible = signal.visible && v<.59;
    const k = place(keys,1);
    keys.rotation.set(-.45+tiltY*.12+k*.76,-.31+tiltX*.18+.09*Math.sin(time*.64),.16+k*.45);
    const beat = (time % 4.5);
    const press = (at:number) => reduced.matches ? 0 : Math.exp(-((beat-at)**2)*92);
    lightKey.position.set(-1.25,.17,.12+.065*Math.sin(time*1.4)-.24*press(1.1));
    darkKey.position.set(1.25,-.16,-.06+.06*Math.cos(time*1.4)-.24*press(1.45));
    darkKey.rotation.z = -.095;
    const p = place(logo,2);
    logo.rotation.set(-.22+tiltY*.15+p*.62,.42+tiltX*.21+.16*Math.sin(time*.72)+p*1.45,-.11+.05*Math.cos(time*.65));
    logo.position.y += reduced.matches ? 0 : Math.sin(time*1.2)*10;
    renderer.render(scene,camera);
    if (!reduced.matches) frame = requestAnimationFrame(render);
  }

  function schedule() {
    if (!frame && !document.hidden) frame = requestAnimationFrame(render);
  }
  function updateScroll() { scroll=scrollY; schedule(); }
  function point(event:PointerEvent) {
    pointerX = event.clientX/width-.5;
    pointerY = event.clientY/height-.5;
  }
  function hide() { canvas.classList.remove('ready'); }
  function show() { measure(); canvas.classList.add('ready'); }
  const resize = new ResizeObserver(measure);
  resize.observe(canvas);
  anchors.forEach(anchor => resize.observe(anchor.parentElement!));
  document.addEventListener('visibilitychange',schedule);
  window.addEventListener('scroll',updateScroll,{passive:true});
  window.addEventListener('pointermove',point,{passive:true});
  reduced.addEventListener('change',schedule);
  canvas.addEventListener('webglcontextlost',hide);
  canvas.addEventListener('webglcontextrestored',show);
  show();
  return () => {
    cancelAnimationFrame(frame);
    resize.disconnect();
    window.removeEventListener('scroll',updateScroll);
    window.removeEventListener('pointermove',point);
    document.removeEventListener('visibilitychange',schedule);
    reduced.removeEventListener('change',schedule);
    canvas.removeEventListener('webglcontextlost',hide);
    canvas.removeEventListener('webglcontextrestored',show);
    scene.traverse(node => {
      if (node instanceof Mesh || node instanceof LineSegments) {
        if (node.material instanceof MeshBasicMaterial) node.material.map?.dispose();
        node.material.dispose();
        node.geometry.dispose();
      }
    });
    renderer.dispose();
  };
}
