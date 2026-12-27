/**
 * The stone doorway at the top of the guide window: a small ray-traced scene in which
 * one of Threshold's own barrier profiles really hangs in the arch. The light beyond it
 * gets through exactly as far as the leaf is open and its material allows.
 *
 * Plain WebGL 1 without libraries. If WebGL is missing or the shader fails, mountGate()
 * returns a gate without a picture and the controls keep working.
 */

/** Barrier profiles shown in the arch; the number is the shader's material. */
export const GATE_BARRIERS = Object.freeze({
  "door": 0,
  "reinforced-door": 1,
  "gate": 2,
  "glass-door": 3,
  "frosted-glass-door": 4,
  "force-field": 5
});

export const MAX_ANGLE = 105;

/** The Threshold state for a leaf standing at an angle (degrees). */
export function stateForAngle(angle) {
  if (angle <= 3) return "closed";
  return angle >= 80 ? "open" : "ajar";
}

const VERTEX = "attribute vec2 a;void main(){gl_Position=vec4(a,0.,1.);}";

const FRAGMENT = `
precision highp float;
uniform vec2 uRes; uniform float uTime, uAngle, uField, uLamp, uCenter; uniform int uMat;
const float HW=.8, SPR=1.5, T=.42, ZD=.05;
const vec3 WARM=vec3(1.,.47,.15);

float h1(vec2 p){p=fract(p*vec2(123.34,456.21));p+=dot(p,p+45.32);return fract(p.x*p.y);}
float vn(vec2 p){vec2 i=floor(p),f=fract(p);f=f*f*(3.-2.*f);
  return mix(mix(h1(i),h1(i+vec2(1,0)),f.x),mix(h1(i+vec2(0,1)),h1(i+vec2(1,1)),f.x),f.y);}
float fbm(vec2 p){float s=0.,a=.5;for(int i=0;i<4;i++){s+=a*vn(p);p=p*2.03+17.1;a*=.5;}return s;}

// Signed distance to the arch's outline, negative inside the opening.
float arch(vec2 p){return p.y>SPR?length(p-vec2(0,SPR))-HW:abs(p.x)-HW;}

// Masonry: x = height, y = tone of the block.
vec2 stone(vec2 p){
  float d=arch(p); vec2 c,sz,id;
  if(d<.34&&p.y>SPR){float a=atan(p.x,p.y-SPR)/3.14159*9.; id=vec2(floor(a+.5),91.); c=vec2((fract(a+.5)-.5)*.34,d-.17); sz=vec2(.17);}
  else if(d<.34){float r=floor(p.y/.3); id=vec2(sign(p.x)*7.,r); c=vec2(d-.17,(fract(p.y/.3)-.5)*.3); sz=vec2(.17,.15);}
  else{float r=floor(p.y/.36); float w=.62+.16*h1(vec2(r,3.)); float x=p.x/w+h1(vec2(r,9.)); id=vec2(floor(x),r);
    c=vec2((fract(x)-.5)*w,(fract(p.y/.36)-.5)*.36); sz=vec2(w*.5,.18);}
  vec2 e=sz-abs(c); float edge=min(e.x,e.y)+(fbm(p*11.)-.5)*.03;
  float h=smoothstep(.002,.04,edge);
  h=h*(.8+.2*h1(id))+.24*fbm(p*3.2+id*3.)*h+.022*vn(p*31.);
  return vec2(h,.62+.5*h1(id+4.));
}

// What the leaf lets through at a point of it (x from the hinge).
vec3 leafT(vec2 q){
  float d=arch(vec2(q.x-HW,q.y));
  if(d>-.004||q.y<.006) return vec3(1);
  if(uMat==5) return mix(vec3(1),vec3(.45,.85,1.),uField);
  if(uMat<2) return vec3(0);
  if(d>-.075||q.y<.1) return vec3(0);
  if(uMat==2){
    float b=abs(fract(q.x/.178)-.5)*.178; if(b>.066) return vec3(0);
    float r=min(abs(q.y-.62),abs(q.y-1.42)); return vec3(step(.035,r));
  }
  float m=min(abs(q.x-HW),min(abs(q.y-.75),abs(q.y-1.5)));
  if(m<.022) return vec3(0);
  return uMat==3?vec3(.72,.86,.88):vec3(.6,.64,.62);
}

vec3 lampPos(){return vec3(-.02,1.78,2.7);}

// How much lamplight reaches p, a point on the viewer's side of the wall.
vec3 lit(vec3 p,vec3 j){
  vec3 l=lampPos()+j*vec3(.09,.12,.05), d=l-p;
  if(p.z<0.){vec3 a=p+d*(-p.z/d.z); if(arch(a.xy)>0.||a.y<0.) return vec3(0);}
  vec3 b=p+d*((T-p.z)/d.z); if(p.z<T&&arch(b.xy)>0.) return vec3(0);
  float s=sin(uAngle),c=cos(uAngle); vec3 n=vec3(s,0,c), h=vec3(-HW,0,ZD);
  float dn=dot(d,n), t=dot(h-p,n)/dn; vec3 tr=vec3(1);
  if(t>0.&&t<1.){vec3 q=p+d*t-h; float x=dot(q,vec3(c,0,-s)); if(x>0.&&x<2.*HW) tr=leafT(vec2(x,q.y));}
  return tr/(1.+.42*dot(d,d));
}

// A hooded traveller waiting on the other side.
float smin(float a,float b,float k){float h=clamp(.5+.5*(b-a)/k,0.,1.);return mix(b,a,h)-k*h*(1.-h);}
float figure(vec2 p){
  p-=vec2(.36,0.);
  vec2 q=p-vec2(-.02,1.50); q.x+=q.y*.35; float hood=length(q*vec2(1.15,.86))-.135;
  float neck=max(abs(p.x)-.10,abs(p.y-1.34)-.08);
  float w=mix(.25,.36,smoothstep(.9,.0,p.y))+.012*sin(p.y*17.)+.02*sin(p.y*6.+1.);
  float body=length(max(abs(vec2(p.x,p.y-.55))-vec2(w-.16,.55),0.))-.17;
  float hem=.02*sin(p.x*31.)+.01*sin(p.x*70.);
  float staff=length(max(abs(p-vec2(-.42+.05*p.y,.86))-vec2(.008,.86),0.))-.012;
  return min(max(smin(smin(hood,neck,.09),body,.10),.03+hem-p.y),staff);
}

vec3 beyond(vec3 ro,vec3 rd){
  float hx=1.25, ty=2.7, zE=5.2;
  float tx=((rd.x>0.?hx:-hx)-ro.x)/rd.x, tyy=((rd.y>0.?ty:0.)-ro.y)/rd.y, tz=(zE-ro.z)/rd.z;
  float t=min(tx,min(tyy,tz)); vec3 p=ro+rd*t; vec2 uv; vec3 n;
  if(t==tz){uv=p.xy*1.3;n=vec3(0,0,-1);}else if(t==tx){uv=p.zy;n=vec3(-sign(rd.x),0,0);}else{uv=p.xz*1.4;n=vec3(0,-sign(rd.y),0);}
  vec3 L=lampPos()-p; float r2=dot(L,L);
  float k=max(dot(n,L)/sqrt(r2),0.)*1.15/(.5+r2);
  vec2 st=stone(uv+vec2(3.,.1)+ (t==tx?vec2(9.,0.):vec2(0)));
  vec3 col=WARM*k*(.16+.62*st.x*st.y);
  float gl=length(cross(lampPos()-ro,rd));
  col+=WARM*(.012/(gl*gl+.012))*.5+vec3(1.,.85,.6)*smoothstep(.085,.03,gl)*2.2;
  col+=WARM*.10*fbm(p.xy*1.5+vec2(uTime*.05,0.));
  float tf=(1.55-ro.z)/rd.z; vec2 f=(ro+rd*tf).xy; float fd=figure(f);
  float rl=figure(f+vec2(-.03,.02))-fd; vec3 cloak=vec3(.022,.014,.013)*(.7+.9*fbm(f*vec2(14.,2.5)))+WARM*.42*smoothstep(.045,0.,-fd)*smoothstep(.0,.03,rl);
  col=mix(col,cloak,smoothstep(.008,-.008,fd));
  return col;
}

vec3 cool(vec3 n){return vec3(.185,.205,.245)*(.22+.95*max(dot(n,normalize(vec3(-.55,.7,-.6))),0.));}

vec3 leafColor(vec2 q,vec3 n,vec3 rd,vec3 spill){
  float g; vec3 base; float spec=0.; vec2 e=vec2(.006,0); vec3 nn=n;
  float d=-arch(vec2(q.x-HW,q.y));
  if(uMat==0){
    float pl=q.x/.2; float id=floor(pl); float gr=fbm(vec2(q.x*26.+id*7.,q.y*1.7+id*3.));
    base=mix(vec3(.17,.085,.04),vec3(.46,.26,.13),gr)*(.75+.4*h1(vec2(id,2.)));
    base*=smoothstep(0.,.07,min(fract(pl),1.-fract(pl)))*.75+.25;
    float s=min(abs(q.y-.42),abs(q.y-1.32));
    if(s<.062&&q.x<1.42-.5*s){ base=vec3(.105,.095,.085)*(1.+.7*fbm(q*22.)); spec=.25; base*=.65+.5*smoothstep(.062,.045,s);
      vec2 b=vec2(fract(q.x/.24)-.5,0.)*.24; b.y=s; float r=length(b); base+=.13*smoothstep(.026,.012,r);}
    float ring=abs(length(q-vec2(1.34,.86))-.062); if(ring<.013){base=vec3(.30,.24,.15);spec=.8;}
    if(length((q-vec2(1.34,.93))*vec2(1.,1.4))<.03) base=vec3(.2,.17,.12);
  }else if(uMat==1){
    base=vec3(.30,.33,.36)*(.7+.45*fbm(vec2(q.x*3.,q.y*46.))); spec=.7;
    base=mix(base,vec3(.32,.16,.08),.65*smoothstep(.56,.75,fbm(q*5.+2.)));
    float pn=abs(fract(q.y/.5)-.5)*.5; base*=.55+.45*smoothstep(0.,.02,pn);
    vec2 b=vec2(d-.05,(fract(q.y/.166)-.5)*.166); base+=.22*smoothstep(.022,.008,length(b)); base*=.6+.4*smoothstep(.0,.012,abs(d-.1));
    float w=length(q-vec2(.86,1.)); float an=atan(q.y-1.,q.x-.86);
    if(abs(w-.17)<.02||(w<.17&&abs(fract(an/2.0944)-.5)>.46)||w<.04){base=vec3(.55,.36,.12);spec=1.;}
  }else if(uMat==2){ base=vec3(.13,.13,.145)*(.7+.7*fbm(q*24.)); spec=.6; float b=(fract(q.x/.178)-.5); base*=1.25-1.1*abs(b+.45*sign(b)); }
  else { base=vec3(.20,.18,.16)*(.8+.4*fbm(vec2(q.x*30.,q.y*3.))); spec=.4; }
  vec3 key=cool(nn)*2.1; vec3 r=reflect(rd,nn);
  return base*(key+spill)+spec*.16*pow(max(dot(r,normalize(vec3(-.5,.8,-.5))),0.),14.)*vec3(.6,.75,1.);
}

void main(){
  vec2 uv=(gl_FragCoord.xy-vec2(uRes.x*uCenter,uRes.y*.5))/uRes.y;
  vec3 ro=vec3(-1.35,1.5,-4.7); vec3 rd=normalize(vec3(uv.x*3.02+1.35,1.03+uv.y*3.02-1.5,4.7));
  float noise=h1(gl_FragCoord.xy+.5);
  float flick=uLamp*(.93+.07*vn(vec2(uTime*3.1,1.))+.04*vn(vec2(uTime*9.,5.)));
  float opened=sin(min(uAngle,1.5708)); vec3 pass=uMat==0||uMat==1?vec3(opened):max(vec3(opened),uMat==5?vec3(1):vec3(.6));
  vec3 bounce=WARM*pass*flick;

  // What stands behind the leaf along this ray.
  vec3 col; float tEnd; float tw=-ro.z/rd.z; vec3 pw=ro+rd*tw; float tf=-ro.y/rd.y;
  if(rd.y<0.&&tf<tw){
    vec3 p=ro+rd*tf; vec2 g=p.xz*vec2(1.5,2.1)+vec2(.3,.7); g.x+=.5*mod(floor(g.y),2.); vec2 e=min(fract(g),1.-fract(g));
    float j=smoothstep(.0,.07,min(e.x,e.y)+(fbm(p.xz*9.)-.5)*.05); float tone=.6+.55*h1(floor(g));
    vec3 alb=vec3(.42,.38,.35)*tone*(.35+.65*j)*(.6+.8*fbm(p.xz*7.));
    vec3 l=vec3(0); for(int i=0;i<8;i++){float a=(float(i)+noise)*2.399; l+=lit(p+vec3(0,.004,0),vec3(cos(a),sin(a*1.7),sin(a)));}
    l/=8.; vec3 L=normalize(lampPos()-p); float wet=pow(max(dot(reflect(rd,vec3(0,1,0)),L),0.),18.)*smoothstep(.35,.62,fbm(p.xz*2.2+4.));
    col=alb*(cool(vec3(0,1,0))+WARM*l*flick*(6.5*max(L.y,0.)+.7))+WARM*l*wet*2.2*flick;
    col*=mix(.45,1.,smoothstep(0.,.3,-p.z)+.6*opened); tEnd=tf;
  }else if(arch(pw.xy)>0.){
    vec2 q=pw.xy; float e=.007; vec2 s=stone(q); float hx=stone(q+vec2(e,0)).x,hy=stone(q+vec2(0,e)).x;
    vec3 n=normalize(vec3(-(hx-s.x)*1.7,-(hy-s.x)*1.7,-e*1.4));
    float soot=.72+.5*fbm(q*1.6+8.); vec3 alb=vec3(.42,.39,.37)*s.y*(.34+.6*s.x)*soot;
    float dd=max(arch(q),0.); float ao=mix(.55,1.,smoothstep(0.,.5,q.y));
    vec3 toDoor=normalize(vec3(-q.x,.5-q.y,-.55));
    col=alb*(cool(n)*1.55*ao+bounce*(.62*max(dot(n,toDoor),0.)+.1)*exp(-dd*1.5)*1.3);
    tEnd=tw;
  }else{
    float tb=(T-ro.z)/rd.z; vec3 pb=ro+rd*tb;
    if(arch(pb.xy)<0.&&pb.y>0.){col=beyond(pb,rd)*flick;tEnd=tb;}
    else{
      float t=(-ro.y)/rd.y; vec3 n=vec3(0,1,0);
      if(rd.y>0.||t>tb||t<tw){t=((rd.x>0.?HW:-HW)-ro.x)/rd.x;n=vec3(-sign(rd.x),0,0);
        if(ro.y+rd.y*t>SPR||t<tw){vec2 o=ro.xy-vec2(0,SPR);float A=dot(rd.xy,rd.xy),B=dot(o,rd.xy),C=dot(o,o)-HW*HW;t=(-B+sqrt(max(B*B-A*C,0.)))/A;n=vec3(-(o+rd.xy*t)/HW,0);}}
      vec3 p=ro+rd*t; vec2 q=vec2(p.z*1.7+2.,n.y>.5?p.x:p.y); vec2 s=stone(q+vec2(4.,0.));
      vec3 L=lampPos()-p; vec3 li=lit(p,vec3(0));
      col=vec3(.46,.42,.39)*s.y*(.35+.65*s.x)*(cool(n)*.7+WARM*flick*li*max(dot(n,normalize(L)),0.)*7.5); tEnd=t;
    }
  }

  // The leaf itself.
  float s=sin(uAngle),c=cos(uAngle); vec3 dx=vec3(c,0,-s),dn=vec3(-s,0,-c),h=vec3(-HW,0,ZD);
  vec3 lo=vec3(dot(ro-h,dx),ro.y,dot(ro-h,dn)), ld=vec3(dot(rd,dx),rd.y,dot(rd,dn));
  float th=uMat==5?.002:.075; vec3 bmin=vec3(0.,.006,-th),bmax=vec3(2.*HW,SPR+HW,0.);
  vec3 a0=(bmin-lo)/ld,a1=(bmax-lo)/ld,mn=min(a0,a1),mx=max(a0,a1); float t0=max(mn.x,max(mn.y,mn.z)),t1=min(mx.x,min(mx.y,mx.z));
  float tl=-1.;
  if(t0<t1&&t0>0.&&t0<tEnd+.02){
    vec3 q=lo+ld*t0; vec3 n=t0==mn.z?dn*-sign(ld.z):dx*-sign(ld.x);
    float ad=arch(vec2(q.x-HW,q.y)); bool hit=ad<-.004;
    if(!hit){vec3 q1=lo+ld*t1; if(arch(vec2(q1.x-HW,q1.y))<-.004){hit=true;t0=mix(t0,t1,.5);q=q1;n=normalize(vec3(-(q1.x-HW),-(q1.y-SPR),0)*-1.);}}
    if(hit){
      vec3 wp=ro+rd*t0; float back=step(0.,dot(n,vec3(0,0,1)));
      bool edge=t0!=mn.z; vec3 L=lampPos()-wp; vec3 spill=WARM*flick*(max(dot(n,normalize(L)),0.)*7./(1.+dot(L,L))*smoothstep(.03,.4,uAngle)*(edge?.35:1.)+pass*.10*(1.-back*.5));
      vec3 tr=leafT(q.xy);
      if(uMat==5){
        vec2 hq=q.xy*9.; hq.x*=1.1547; hq.y+=mod(floor(hq.x),2.)*.5; hq=abs(fract(hq)-.5); float hex=abs(max(hq.x*1.5+hq.y,hq.y*2.)-1.);
        float w=.5+.5*sin(q.y*7.-uTime*2.2+fbm(q.xy*3.)*5.); float rim=exp(ad*9.);
        vec3 f=vec3(.12,.62,1.)*(smoothstep(.16,.0,hex)*(.10+.34*w)+rim*.9+.05);
        col=mix(col,col*vec3(.5,.85,1.)+f,uField);
      }else if(edge||max(tr.x,tr.y)<.01){ col=leafColor(q.xy,n,rd,spill); tEnd=t0; tl=t0; }
      else if(uMat==4){
        vec3 gp=wp; vec2 lp=(lampPos().xy-gp.xy)*vec2(1.,1.); float gl=exp(-dot(lp,lp)*1.1);
        float sh=smoothstep(-.10,.16,figure(gp.xy+vec2(.05,0.))); float fr=.85+.3*fbm(q.xy*38.);
        float seen=step(wp.z,.4)*mix(1.,.55,opened);
        col=(WARM*vec3(1.,1.12,1.35)*(.10+.62*gl)*(.35+.65*sh)*fr*seen)*flick+vec3(.05,.07,.085)*fr;
      }else if(uMat==3){
        float gz=pow(1.-abs(dot(rd,n)),3.); float st=smoothstep(.06,.0,abs(fract((q.x+q.y*.6)*.9)-.5)-.07)*.05;
        col=col*tr+vec3(.35,.5,.62)*(gz*.35+st);
      }
    }
  }

  // Lamplight hanging in the dusty air on this side.
  vec3 fog=vec3(0); float far=min(tEnd,tw); float near=2.1; float dt=(far-near)/16.;
  for(int i=0;i<16;i++){vec3 p=ro+rd*(near+(float(i)+noise)*dt); if(p.y<0.) continue;
    vec3 l=lit(p,(vec3(fract(noise*7.+float(i)*.618),fract(noise*13.+float(i)*.382),.5)-.5)*5.); fog+=l*(.55+.9*vn(p.xy*2.2+vec2(uTime*.12,p.z*2.-uTime*.05)));}
  col+=fog*dt*WARM*flick*.30;
  if(uMat==5) col+=vec3(.05,.25,.42)*uField*exp(-max(arch(pw.xy),0.)*2.6)*.22;

  vec2 v=gl_FragCoord.xy/uRes; col*=.62+.38*smoothstep(0.,.35,v.x)*smoothstep(0.,.2,1.-v.x)*1.+.12*(1.-v.y);
  col=col*1.22; col=(col*(2.51*col+.03))/(col*(2.43*col+.59)+.14); col=pow(clamp(col,0.,1.),vec3(1./2.05));
  gl_FragColor=vec4(col+(noise-.5)*.012,1);
}`;

function createRenderer(canvas) {
  const gl = canvas.getContext("webgl", { alpha: false, antialias: false, depth: false, powerPreference: "low-power" });
  if (!gl) return null;
  const program = gl.createProgram();
  for (const [type, source] of [[gl.VERTEX_SHADER, VERTEX], [gl.FRAGMENT_SHADER, FRAGMENT]]) {
    const shader = gl.createShader(type);
    gl.shaderSource(shader, source);
    gl.compileShader(shader);
    gl.attachShader(program, shader);
  }
  gl.linkProgram(program);
  if (!gl.getProgramParameter(program, gl.LINK_STATUS)) {
    const reason = gl.getAttachedShaders(program).map(s => gl.getShaderInfoLog(s)).join("\n") || gl.getProgramInfoLog(program);
    gl.getExtension("WEBGL_lose_context")?.loseContext();
    throw new Error(reason);
  }
  gl.useProgram(program);
  gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
  gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
  gl.enableVertexAttribArray(0);
  gl.bindAttribLocation(program, 0, "a");
  gl.vertexAttribPointer(gl.getAttribLocation(program, "a"), 2, gl.FLOAT, false, 0, 0);
  const at = name => gl.getUniformLocation(program, name);
  const u = { res: at("uRes"), time: at("uTime"), angle: at("uAngle"), field: at("uField"), lamp: at("uLamp"), mat: at("uMat"), center: at("uCenter") };
  return {
    draw({ time, angle, material, lamp }) {
      const ratio = Math.min(window.devicePixelRatio || 1, 1.5);
      const w = Math.max(1, Math.round(canvas.clientWidth * ratio));
      const h = Math.max(1, Math.round(canvas.clientHeight * ratio));
      if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
      gl.viewport(0, 0, w, h);
      gl.uniform2f(u.res, w, h);
      gl.uniform1f(u.time, time);
      // A force field has no hinge: it stays in the arch and fades instead.
      gl.uniform1f(u.angle, material === 5 ? 0 : angle * Math.PI / 180);
      gl.uniform1f(u.field, 1 - Math.min(angle / 80, 1));
      gl.uniform1f(u.lamp, lamp);
      gl.uniform1i(u.mat, material);
      gl.uniform1f(u.center, w / h > 2 ? 0.72 : 0.62);
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    },
    destroy: () => gl.getExtension("WEBGL_lose_context")?.loseContext()
  };
}

/**
 * Bring the doorway to life.
 * @param {HTMLCanvasElement} canvas
 * @param {object} options
 * @param {boolean} options.reduced           no idle animation, moves happen at once
 * @param {(angle:number)=>void} options.onMove  called whenever the leaf moves
 */
export function mountGate(canvas, { reduced = false, onMove = () => {}, onError = () => {} } = {}) {
  let renderer = null;
  try {
    renderer = createRenderer(canvas);
  } catch (err) {
    onError(err);
  }
  if (!renderer) canvas.classList.add("thr-gate-plain");

  let angle = 0, target = 0, material = 0, nextMaterial = null, afterSwap = 0, lamp = reduced ? 1 : 0, lampTarget = 1;
  let frame = 0, last = 0, visible = true, dead = false, waiting = [];

  const settled = () => Math.abs(target - angle) < 0.15 && nextMaterial === null && Math.abs(lampTarget - lamp) < 0.01;

  function step(dt) {
    const before = angle;
    if (nextMaterial !== null && angle < 1) {
      material = nextMaterial;
      nextMaterial = null;
      target = afterSwap;
    }
    if (reduced) { angle = target; lamp = lampTarget; }
    else {
      angle += (target - angle) * (1 - Math.exp(-dt * 7));
      if (Math.abs(target - angle) < 0.15) angle = target;
      lamp += (lampTarget - lamp) * (1 - Math.exp(-dt * 5));
    }
    if (before !== angle) onMove(angle);
  }

  function loop(now) {
    frame = 0;
    if (dead) return;
    // 30 frames a second are plenty for lamplight; a moving leaf gets every frame.
    if (settled() && now - last < 32) return schedule();
    const dt = Math.min((now - last) / 1000, 0.05);
    last = now;
    step(dt);
    if (reduced && nextMaterial !== null) step(dt);
    if (visible) renderer?.draw({ time: reduced ? 0 : now / 1000, angle, material, lamp });
    if (settled()) { waiting.forEach(done => done()); waiting = []; }
    if (!settled() || (visible && !reduced && renderer)) schedule();
  }
  function schedule() { if (!frame && !dead) frame = requestAnimationFrame(loop); }

  const setAngle = value => { target = Math.min(MAX_ANGLE, Math.max(0, value)); if (nextMaterial !== null) afterSwap = target, target = 0; schedule(); };

  // Drag swings the leaf, a plain click opens or shuts it, Alt + wheel works as on the map.
  let drag = null;
  const goal = () => nextMaterial !== null ? afterSwap : target;
  const toggle = () => setAngle(goal() > 40 ? 0 : 92);
  canvas.addEventListener("pointerdown", event => {
    if (event.button !== 0) return;
    drag = { x: event.clientX, from: goal(), moved: false };
    canvas.setPointerCapture(event.pointerId);
  });
  canvas.addEventListener("pointermove", event => {
    if (!drag) return;
    const dx = event.clientX - drag.x;
    if (Math.abs(dx) > 4) drag.moved = true;
    if (drag.moved) setAngle(drag.from - dx * 0.55);
  });
  canvas.addEventListener("pointerup", () => { if (drag && !drag.moved) toggle(); drag = null; });
  canvas.addEventListener("pointercancel", () => { drag = null; });
  canvas.addEventListener("wheel", event => {
    if (!event.altKey) return;
    event.preventDefault();
    event.stopPropagation();
    setAngle(goal() - Math.sign(event.deltaY || event.deltaX) * 10);
  }, { passive: false });
  canvas.addEventListener("keydown", event => {
    const move = { ArrowRight: 10, ArrowUp: 10, ArrowLeft: -10, ArrowDown: -10 }[event.key];
    if (move) setAngle(goal() + move);
    else if (event.key === "Enter" || event.key === " ") toggle();
    else return;
    // Otherwise Foundry would move the selected token or pause the game.
    event.preventDefault();
    event.stopPropagation();
  });

  const seen = new IntersectionObserver(entries => { visible = entries.at(-1).isIntersecting; if (visible) schedule(); });
  seen.observe(canvas);
  const resized = new ResizeObserver(() => schedule());
  resized.observe(canvas);
  schedule();

  return {
    get angle() { return goal(); },
    setAngle,
    /** Hang another barrier: the old one shuts first, then the new one opens as far. */
    setBarrier(id) {
      const next = GATE_BARRIERS[id] ?? 0;
      if (next === (nextMaterial ?? material)) return;
      afterSwap = goal();
      nextMaterial = next;
      target = 0;
      schedule();
    },
    /** Shut the leaf and put the lamp out; resolves when it is done (or after a second). */
    shut() {
      if (reduced || !renderer) return Promise.resolve();
      nextMaterial = null;
      target = 0;
      lampTarget = 0;
      schedule();
      return Promise.race([new Promise(done => waiting.push(done)), new Promise(done => setTimeout(done, 900))]);
    },
    destroy() {
      dead = true;
      cancelAnimationFrame(frame);
      seen.disconnect();
      resized.disconnect();
      renderer?.destroy();
    }
  };
}
