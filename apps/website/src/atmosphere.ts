import { AdditiveBlending, BufferGeometry, Float32BufferAttribute, LineSegments, Mesh, PlaneGeometry, ShaderMaterial } from 'three';

// Sample the folds on the mesh. Only the fine diagonal weave runs per pixel.
export function fabric() {
  const material = new ShaderMaterial({
    uniforms: { time: { value: 0 }, travel: { value: 0 }, aspect: { value: 1 } },
    depthWrite: false, depthTest: false,
    vertexShader: `
      uniform float time, travel, aspect;
      varying vec2 thread;
      varying float light;
      void main(){
        float x = uv.x * aspect;
        float t = time * .35;
        float y = uv.y - .36*x + travel*.14;
        y += .048*sin(4.*x + t + uv.y*3.) + .035*cos(7.*uv.y + t*.73);
        float fold = 19.*y + 1.3*sin(7.*y + x + t*.6) + .5*sin(x*3.-t);
        float ridge = .5+.5*cos(fold);
        float ripple = .5+.5*cos(fold*2.+x*.6+.4*sin(t));
        float sheen = pow(ridge,6.) * (.42+.29*sin(x*3.+t+fold*.2)) + .14*pow(ripple,7.);
        light = (.09 + .15*ridge + sheen)*(.3+.7*smoothstep(.08,.96,uv.x));
        thread = vec2(x,y + .007*sin(fold));
        gl_Position=vec4(position.xy, .999, 1.);
      }`,
    fragmentShader: `
      varying float light;
      varying vec2 thread;
      void main(){
        vec2 woven = thread*vec2(1130.,1640.);
        float warp = sin(woven.x + woven.y*.42);
        float weft = cos(woven.y - woven.x*.26);
        float fiber = fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
        float grain = .83 + .18*warp*weft + .12*sin(woven.x-woven.y*.77) + .20*(fiber-.5);
        gl_FragColor = vec4(vec3(.019,.024,.068)+vec3(.34,.4,.66)*light*grain,1.);
      }`
  });
  const cloth = new Mesh(new PlaneGeometry(2, 2, 88, 128), material);
  cloth.frustumCulled = false;
  cloth.renderOrder = -10;
  return cloth;
}

export function wave() {
  const geometry = new BufferGeometry();
  const coords = [];
  const indices = [];
  const samples = 200;
  for (let i=0; i<84; i++) {
    for (let j=0; j<=samples; j++) {
      const k = coords.length / 3;
      coords.push(j / samples, i / 84, 0);
      if (j) indices.push(k-1,k);
    }
  }
  geometry.setAttribute('position', new Float32BufferAttribute(coords,3));
  geometry.setIndex(indices);
  const material = new ShaderMaterial({
    uniforms: { time: {value: 0}, strength: {value: 1} },
    transparent: true, depthWrite: false, blending: AdditiveBlending,
    vertexShader: `
      uniform float time;
      varying float power;
      void main(){
        float u = position.x;
        float a = position.y * 6.2831853;
        float t = time * .86;
        float phase = u*8. - t + a + .55*sin(a+u*5.+t*.65);
        float envelope = smoothstep(.01,.45,u) * (.77+.17*cos(u*9.-t*.5));
        float y = envelope * (.79*sin(phase)+.22*cos(14.*u+a-t*1.15));
        y += .16*sin(u*9.+t*.75) + .09*sin(5.*u+t*.44+a);
        power = smoothstep(.02,.29,u) * (.34+.17*cos(phase)) * (.85+.15*cos(a*29.));
        gl_Position = projectionMatrix * modelViewMatrix * vec4(u-.5,y*.47,0.,1.);
      }`,
    fragmentShader: `
      varying float power;
      uniform float strength;
      void main() {
        gl_FragColor=vec4(.83,.95,.15,power*strength);
      }`
  });
  const lines = new LineSegments(geometry,material);
  lines.frustumCulled = false;
  return lines;
}
