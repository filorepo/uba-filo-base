/* Orb shader adapted from React Bits (David Haz):
 * https://reactbits.dev/backgrounds/orb
 * https://github.com/DavidHDev/react-bits/blob/main/src/content/Backgrounds/Orb/Orb.jsx
 * The viewer uses its own small WebGL2 lifecycle instead of React.
 */
(() => {
  'use strict';
  const FOCAL=3.2;
  const VERTEX=`#version 300 es
in vec2 aPosition;
void main() {
  gl_Position = vec4(aPosition, 0.0, 1.0);
}`;
  const FRAGMENT=`#version 300 es
precision highp float;
uniform vec2 uResolution;
uniform float uTime;
uniform float uRotation;
uniform vec2 uReach;
uniform float uNear;
uniform float uAwake;
uniform vec3 uBackground;
uniform vec3 uColor1;
uniform vec3 uColor2;
uniform vec3 uColor3;
uniform float uScale;
uniform float uWobble;
uniform float uGlow;
uniform float uBleed;
uniform float uHighlight;
uniform float uSwirl;
uniform float uOrbit;
uniform vec2 uEcho;
uniform float uReveal;
uniform float uOpacity;
uniform float uTrail;
uniform vec2 uTilt;
out vec4 outColor;

vec3 hash33(vec3 p3) {
  p3 = fract(p3 * vec3(0.1031, 0.11369, 0.13787));
  p3 += dot(p3, p3.yxz + 19.19);
  return -1.0 + 2.0 * fract(vec3(p3.x + p3.y, p3.x + p3.z, p3.y + p3.z) * p3.zyx);
}

float snoise3(vec3 p) {
  const float K1 = 0.333333333;
  const float K2 = 0.166666667;
  vec3 i = floor(p + (p.x + p.y + p.z) * K1);
  vec3 d0 = p - (i - (i.x + i.y + i.z) * K2);
  vec3 e = step(vec3(0.0), d0 - d0.yzx);
  vec3 i1 = e * (1.0 - e.zxy);
  vec3 i2 = 1.0 - e.zxy * (1.0 - e);
  vec3 d1 = d0 - (i1 - K2);
  vec3 d2 = d0 - (i2 - K1);
  vec3 d3 = d0 - 0.5;
  vec4 h = max(0.6 - vec4(dot(d0, d0), dot(d1, d1), dot(d2, d2), dot(d3, d3)), 0.0);
  vec4 n = h * h * h * h * vec4(dot(d0, hash33(i)), dot(d1, hash33(i + i1)), dot(d2, hash33(i + i2)), dot(d3, hash33(i + 1.0)));
  return dot(vec4(31.316), n);
}

float light1(float intensity, float attenuation, float dist) {
  return intensity / (1.0 + dist * attenuation);
}

float light2(float intensity, float attenuation, float dist) {
  return intensity / (1.0 + dist * dist * attenuation);
}

vec4 draw(vec2 uv) {
  float rawLen = length(uv);
  vec2 dir = rawLen > 0.0001 ? uv / rawLen : vec2(1.0, 0.0);
  float reachAmount = length(uReach);
  vec2 reachDir = reachAmount > 0.00001 ? uReach / reachAmount : vec2(1.0, 0.0);
  float facing = exp((dot(dir, reachDir) - 1.0) * 3.2);
  float len = max(rawLen - reachAmount * facing * smoothstep(0.25, 0.65, rawLen), 0.0);
  uv = dir * len;
  float ang = atan(dir.y, dir.x);
  float invLen = len > 0.0 ? 1.0 / len : 0.0;
  float near = facing * uNear;
  float bgLuminance = dot(uBackground, vec3(0.299, 0.587, 0.114));

  float n0 = snoise3(vec3(uv * 0.65, uTime * 0.5)) * 0.5 + 0.5;
  float r0 = mix(0.8 - 0.04 * uWobble, 0.8 + 0.04 * uWobble, n0);
  float d0 = distance(uv, (r0 * invLen) * uv);
  float v0 = light1(1.0, 10.0 / uGlow, d0);
  v0 *= smoothstep(r0 * 1.05, r0, len);
  float reach = max(uBleed, 0.04);
  float innerFade = smoothstep(r0 * (1.0 - 0.2 * reach), r0 * (1.0 - 0.05 * reach), len);
  v0 *= mix(innerFade, 1.0, bgLuminance * 0.7 * min(uBleed, 1.0));
  float body = smoothstep(0.8 - 0.2 * reach, 0.8, len);
  float cl = cos(ang + uSwirl) * 0.5 + 0.5;

  vec2 pos = vec2(cos(uOrbit), sin(uOrbit)) * r0;
  float d = distance(uv, pos);
  vec2 head = vec2(cos(uOrbit), sin(uOrbit));
  float lag = atan(head.x * dir.y - head.y * dir.x, dot(dir, head));
  float trail = uTrail > 0.0 ? smoothstep(0.0, 0.35, lag) * exp(-max(lag, 0.0) * 2.6 / uTrail) : 0.0;
  float v1 = (light2(1.5, 5.0, d) + trail * 0.6) * uHighlight;
  v1 *= light1(1.0, 50.0, d0);
  float band = v0 * smoothstep(1.0, mix(0.6, 1.0, n0 * 0.5), len) * body;
  float heat = pow(clamp(band / 0.82, 0.0, 1.0), 3.0);
  float bloom = light2(1.0, 160.0 / uGlow, max(len - r0, 0.0)) * smoothstep(0.4, 0.0, len - r0) * step(r0, len);

  float v2 = smoothstep(1.0, mix(0.6, 1.0, n0 * 0.5), len);
  float v3 = body;

  vec3 colBase = mix(uColor1, uColor2, cl);
  float fadeAmount = mix(1.0, 0.1, bgLuminance);

  float echoD = abs(len - r0 - uEcho.x);
  float echo = light1(1.0, 60.0, echoD) * smoothstep(0.12, 0.0, echoD) * uEcho.y;

  vec3 darkCol = mix(uColor3, colBase, v0);
  darkCol = (darkCol + v1) * v2 * v3 * (1.0 + uAwake + near * 0.35) + mix(colBase, vec3(1.0), 0.25) * heat * (0.28 + near * 0.3);
  darkCol = clamp(darkCol + colBase * (bloom * 0.1 + echo), 0.0, 1.0);

  vec3 lightCol = (colBase + v1) * mix(1.0, v2 * v3, fadeAmount);
  lightCol = mix(uBackground, lightCol, clamp(v0 + echo, 0.0, 1.0));
  lightCol = mix(lightCol, colBase, clamp(v0, 0.0, 1.0) * clamp(near * 0.4 + uAwake, 0.0, 0.6));
  lightCol = clamp(mix(lightCol, vec3(1.0), clamp(v1 * 0.35, 0.0, 0.6)), 0.0, 1.0);

  vec3 finalCol = mix(darkCol, lightCol, bgLuminance);
  float alpha = max(max(finalCol.r, finalCol.g), finalCol.b);
  return vec4(finalCol / (alpha + 1e-5), alpha);
}

vec2 toPlane(vec2 p, out float hit) {
  float cx = cos(uTilt.x);
  float sx = sin(uTilt.x);
  float cy = cos(uTilt.y);
  float sy = sin(uTilt.y);
  vec3 ex = vec3(cy, 0.0, -sy);
  vec3 ey = vec3(sy * sx, cx, cy * sx);
  vec3 normal = vec3(sy * cx, -sx, cy * cx);
  vec3 origin = vec3(0.0, 0.0, ${FOCAL.toFixed(1)});
  vec3 ray = vec3(p, -${FOCAL.toFixed(1)});
  float denom = dot(normal, ray);
  float t = -dot(normal, origin) / (abs(denom) > 0.00001 ? denom : -0.00001);
  hit = t > 0.0 ? 1.0 : 0.0;
  vec3 q = origin + ray * t;
  return vec2(dot(q, ex), dot(q, ey));
}

void main() {
  vec2 uv = (gl_FragCoord.xy - uResolution * 0.5) / min(uResolution.x, uResolution.y) * 2.0;
  uv *= uScale;
  float hit = 1.0;
  if (abs(uTilt.x) + abs(uTilt.y) > 0.0001) uv = toPlane(uv, hit);

  float s = sin(uRotation);
  float c = cos(uRotation);
  uv = vec2(c * uv.x - s * uv.y, s * uv.x + c * uv.y);

  vec4 col = draw(uv);
  float dither = (fract(sin(dot(gl_FragCoord.xy, vec2(12.9898, 78.233))) * 43758.5453) - 0.5) / 255.0;
  float alpha = clamp(col.a * hit * uReveal * uOpacity + dither, 0.0, 1.0);
  outColor = vec4(col.rgb * alpha, alpha);
}`;

  const colors=[[.612,.263,.996],[.298,.761,.914],[.063,.078,.6]];
  let contexts=0;
  function shader(gl,type,source){const value=gl.createShader(type);gl.shaderSource(value,source);gl.compileShader(value);if(!gl.getShaderParameter(value,gl.COMPILE_STATUS)){gl.deleteShader(value);return null;}return value;}
  function mount(host){
    if(host.dataset.orbMounted||contexts>=12)return;
    host.dataset.orbMounted='1';
    const canvas=document.createElement('canvas');canvas.className='orb-canvas';canvas.setAttribute('aria-hidden','true');host.append(canvas);
    const gl=canvas.getContext('webgl2',{alpha:true,premultipliedAlpha:true,antialias:false,depth:false,stencil:false});
    if(!gl){canvas.remove();return;}
    const vert=shader(gl,gl.VERTEX_SHADER,VERTEX),frag=shader(gl,gl.FRAGMENT_SHADER,FRAGMENT);
    if(!vert||!frag){canvas.remove();return;}
    const program=gl.createProgram();gl.attachShader(program,vert);gl.attachShader(program,frag);gl.bindAttribLocation(program,0,'aPosition');gl.linkProgram(program);
    gl.deleteShader(vert);gl.deleteShader(frag);
    if(!gl.getProgramParameter(program,gl.LINK_STATUS)){canvas.remove();return;}
    contexts++;host.classList.add('has-webgl');
    const vertexBuffer=gl.createBuffer(),vao=gl.createVertexArray();
    gl.bindVertexArray(vao);gl.bindBuffer(gl.ARRAY_BUFFER,vertexBuffer);
    gl.bufferData(gl.ARRAY_BUFFER,new Float32Array([-1,-1,3,-1,-1,3]),gl.STATIC_DRAW);
    gl.enableVertexAttribArray(0);gl.vertexAttribPointer(0,2,gl.FLOAT,false,0,0);
    const u={};for(let i=0;i<gl.getProgramParameter(program,gl.ACTIVE_UNIFORMS);i++){const info=gl.getActiveUniform(program,i);u[info.name]=gl.getUniformLocation(program,info.name);}
    const reduced=matchMedia('(prefers-reduced-motion: reduce)');
    const headerToggle=host.closest('#philosopher-toggle');
    const headerIdle=()=>headerToggle?.getAttribute('aria-pressed')==='false';
    let frame=0,last=0,time=0,orbit=0,swirl=0,pulse=0,hover=0,visible=true,disposed=false;
    let pointerX=0,pointerY=0,inside=false;
    function draw(){
      if(disposed||!host.isConnected)return;
      const ratio=Math.min(window.devicePixelRatio||1,2),width=Math.max(1,Math.round(host.clientWidth*ratio)),height=Math.max(1,Math.round(host.clientHeight*ratio));
      if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
      gl.viewport(0,0,width,height);gl.useProgram(program);gl.bindVertexArray(vao);
      const set1=(name,value)=>{if(u[name]!=null)gl.uniform1f(u[name],value);};
      const set2=(name,x,y)=>{if(u[name]!=null)gl.uniform2f(u[name],x,y);};
      const set3=(name,value)=>{if(u[name]!=null)gl.uniform3fv(u[name],value);};
      const px=pointerX/Math.max(1,host.clientWidth)*2-1,py=1-pointerY/Math.max(1,host.clientHeight)*2;
      set2('uResolution',width,height);set1('uTime',time);set1('uRotation',hover*.15);
      set2('uReach',inside?px*.075*hover:0,inside?py*.075*hover:0);
      set1('uNear',hover);set1('uAwake',hover*.18);
      set3('uBackground',[0,0,0]);set3('uColor1',colors[0]);set3('uColor2',colors[1]);set3('uColor3',colors[2]);
      set1('uScale',1/(1+pulse));set1('uWobble',1);set1('uGlow',1);set1('uBleed',1);set1('uHighlight',1);
      set2('uEcho',0,0);set1('uSwirl',swirl);set1('uOrbit',orbit);set1('uReveal',1);set1('uOpacity',1);set1('uTrail',1);set2('uTilt',0,0);
      gl.drawArrays(gl.TRIANGLES,0,3);
    }
    function tick(now){
      frame=0;if(!host.isConnected){dispose();return;}if(!visible||document.hidden||headerIdle())return;
      const dt=last?Math.min(.05,(now-last)/1000):1/60;last=now;
      if(!reduced.matches){time+=dt;swirl+=dt*2;orbit-=dt;pulse*=Math.exp(-dt*5);}
      hover+=(inside?1-hover:-hover)*(1-Math.exp(-dt/.16));draw();
      if(!reduced.matches)frame=requestAnimationFrame(tick);
    }
    function wake(){if(!frame&&visible&&!document.hidden&&!headerIdle())frame=requestAnimationFrame(tick);}
    function move(e){const r=host.getBoundingClientRect();pointerX=e.clientX-r.left;pointerY=e.clientY-r.top;inside=true;wake();}
    function leave(){inside=false;wake();}
    function down(){if(!reduced.matches){pulse=.08;wake();}}
    const resize=new ResizeObserver(()=>{draw();wake();});resize.observe(host);
    const intersection=new IntersectionObserver(entries=>{visible=entries.some(entry=>entry.isIntersecting);if(visible){last=0;wake();}else{cancelAnimationFrame(frame);frame=0;}});intersection.observe(host);
    const stateObserver=headerToggle?new MutationObserver(()=>{last=0;if(headerIdle()){cancelAnimationFrame(frame);frame=0;}else wake()}):null;
    stateObserver?.observe(headerToggle,{attributes:true,attributeFilter:['aria-pressed']});
    function visibility(){last=0;wake();}
    function motion(){last=0;draw();wake();}
    function dispose(){if(disposed)return;disposed=true;contexts--;cancelAnimationFrame(frame);resize.disconnect();intersection.disconnect();stateObserver?.disconnect();host.removeEventListener('pointermove',move);host.removeEventListener('pointerleave',leave);host.removeEventListener('pointerdown',down);document.removeEventListener('visibilitychange',visibility);reduced.removeEventListener('change',motion);gl.deleteBuffer(vertexBuffer);gl.deleteVertexArray(vao);gl.deleteProgram(program);gl.getExtension('WEBGL_lose_context')?.loseContext();host._disposeOrb=null;}
    host._disposeOrb=dispose;
    host.addEventListener('pointermove',move,{passive:true});host.addEventListener('pointerleave',leave,{passive:true});host.addEventListener('pointerdown',down,{passive:true});document.addEventListener('visibilitychange',visibility);reduced.addEventListener('change',motion);
    draw();wake();
  }
  window.ViewerOrb={mount};
  document.addEventListener('DOMContentLoaded',()=>document.querySelectorAll('.orb-visual').forEach(mount));
})();
