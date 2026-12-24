import { Mesh, PlaneGeometry, ShaderMaterial, TorusGeometry, DoubleSide } from 'three';

// A soft moving studio backdrop with a fine paper grain.
export function fabric(){
  const plane=new Mesh(new PlaneGeometry(2,2),new ShaderMaterial({
    uniforms:{time:{value:0},travel:{value:0},aspect:{value:1}},
    depthTest:false,depthWrite:false,
    vertexShader:`varying vec2 st;
    void main(){st=uv;gl_Position=vec4(position.xy,.999,1.);}`,
    fragmentShader:`varying vec2 st;
    uniform float time,travel,aspect;
    void main(){
      vec2 p=(st-.5)*vec2(aspect,1.);
      float fold=p.y-.3*p.x+.09*sin(time*.4+p.x*3.+travel);
      float grain=fract(52.982*fract(dot(gl_FragCoord.xy,vec2(.06711,.00584))));
      float v=.965+.025*sin(fold*6.)-.098*exp(-12.*pow(abs(fold+.47),2.))+.012*grain;
      gl_FragColor=vec4(v,v,v+.005,1.);
    }`
  }));
  plane.frustumCulled=false;
  plane.renderOrder=-10;
  return plane;
}

// Parametric folded loop. Compute the reflection from the deformed surface.
export function wave(){
  const loop=new Mesh(new TorusGeometry(.3,.1,96,240), new ShaderMaterial({
    uniforms:{time:{value:0},strength:{value:1}},transparent:true,side:DoubleSide,
    vertexShader:`uniform float time;
    varying vec3 normalV;
    varying vec2 coord;
    void main(){
      coord=uv;
      float u=uv.x*6.2831853, v=uv.y*6.2831853;
      float a=u*3.+time*.48;
      float r=.285+.046*sin(a)+(.105+.038*cos(a))*cos(v);
      vec3 p=vec3(r*cos(u),r*sin(u),.133*cos(a)+.092*sin(v));
      float dr=.138*cos(a)-.114*sin(a)*cos(v);
      vec3 du=vec3(dr*cos(u)-r*sin(u),dr*sin(u)+r*cos(u),-.399*sin(a));
      float radius=-(.105+.038*cos(a))*sin(v);
      vec3 dv=vec3(radius*cos(u),radius*sin(u),.092*cos(v));
      normalV=normalMatrix*normalize(cross(du,dv));
      gl_Position=projectionMatrix*modelViewMatrix*vec4(p,1.);
    }`,
    fragmentShader:`varying vec3 normalV;
    varying vec2 coord;
    uniform float strength;
    void main(){
      vec3 n=normalize(normalV);
      vec3 r=reflect(vec3(0.,0.,-1.),n);
      float h=dot(r,normalize(vec3(-.36,.84,.33)));
      float c=.16+.72*smoothstep(-.75,.12,h)-.65*smoothstep(.16,.22,h)+.76*smoothstep(.23,.9,h);
      c+=.42*exp(-42.*abs(h+.36))+.22*pow(abs(r.x),9.)+.16*pow(1.-abs(n.z),3.);
      float line=coord.y*96.+coord.x*6.;
      c+=.032*sin(line*6.2831853)*(1.-smoothstep(.12,.5,fwidth(line)));
      gl_FragColor=vec4(vec3(c)+vec3(0.,.003,.012),strength);
    }`
  }));
  loop.frustumCulled=false;
  return loop;
}
