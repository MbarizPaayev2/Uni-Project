'use client';

// The change between two slides: a fire front runs across the canvas, the old
// slide burns away in front of it and the new one lies behind it. The page
// clips the new slide exactly where the front is, so the seam is always hidden
// under the charred strip drawn here.

import React, { useEffect, useRef } from 'react';

const VERT = 'attribute vec2 p;varying vec2 u;void main(){u=p*.5+.5;gl_Position=vec4(p,0.,1.);}';
const FRAG = `precision highp float;varying vec2 u;uniform float f;uniform float t;uniform float s;
float h(vec2 p){return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453);}
float n(vec2 p){vec2 i=floor(p),q=fract(p);q=q*q*(3.-2.*q);
 return mix(mix(h(i),h(i+vec2(1.,0.)),q.x),mix(h(i+vec2(0.,1.)),h(i+vec2(1.,1.)),q.x),q.y);}
float fb(vec2 p){float a=.5,r=0.;for(int i=0;i<5;i++){r+=a*n(p);p=p*2.03+7.1;a*=.5;}return r;}
void main(){
 float x=s>0.?u.x:1.-u.x;vec2 q=vec2(x*1.78,u.y);
 float a=fb(q*3.4+vec2(0.,-t*.35)),b=fb(q*9.+vec2(t*.2,-t*.9));
 float d=x-f;                                   // >0: still the old slide
 float lead=.085+(a-.47)*.20+(b-.47)*.05;       // ragged front edge
 float tail=-.075+(fb(q*3.1+21.)-.47)*.16+(b-.47)*.05;
 float in1=smoothstep(.004,-.004,d-lead)*smoothstep(-.004,.004,d-tail);
 float e1=d-lead,e2=tail-d;
 float edge=exp(-max(-e1,0.)*62.)+.75*exp(-max(-e2,0.)*85.);
 vec3 hot=mix(vec3(1.,.20,.01),vec3(1.,.86,.42),clamp(edge*1.25-.35,0.,1.));
 float vein=1.-abs(2.*fb(q*13.+vec2(t*.3,-t*.5))-1.);
 float coal=pow(vein,9.)*smoothstep(.30,.62,b);
 vec3 ch=vec3(.018,.012,.010)+vec3(1.,.27,.03)*coal*1.1;
 vec3 c=mix(ch,hot,clamp(edge*1.2,0.,1.));
 float lick=fb(vec2(q.x*5.-t*1.6,q.y*4.5-t*2.6));
 float g1=exp(-max(e1,0.)*(9.+16.*(1.-lick)))*step(0.,e1),g2=exp(-max(e2,0.)*30.)*step(0.,e2);
 float gl=(g1*smoothstep(.22,.75,lick)*1.25+g2*.45);
 vec3 glow=vec3(1.,.36,.05)*gl+vec3(.5,.42,.16)*pow(g1,3.);
 // sparks thrown ahead of the front
 vec2 sp=vec2(q.x*26.-t*16.,q.y*26.-t*7.);float k=h(floor(sp));float sd=length(fract(sp)-.5);
 float sk=step(.965,k)*smoothstep(.22,.0,sd)*smoothstep(.42,.0,e1)*step(0.,e1);
 glow+=vec3(1.,.66,.25)*sk;
 gl_FragColor=vec4(c*in1+glow*(1.-in1),in1);   // premultiplied: glow is added light
}`;

/** Width of the strip on both sides of the seam, in parts of the slide. */
export const BURN_MARGIN = 0.32;

export interface BurnHandle {
  draw: (front: number, time: number, dir: number) => void;
  clear: () => void;
}

const Burn: React.FC<{ handle: React.MutableRefObject<BurnHandle | null> }> = ({ handle }) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    const gl = canvas?.getContext('webgl', { premultipliedAlpha: true, alpha: true, antialias: false });
    if (!gl) return;
    const make = (type: number, src: string) => {
      const sh = gl.createShader(type)!;
      gl.shaderSource(sh, src);
      gl.compileShader(sh);
      return sh;
    };
    const pr = gl.createProgram()!;
    gl.attachShader(pr, make(gl.VERTEX_SHADER, VERT));
    gl.attachShader(pr, make(gl.FRAGMENT_SHADER, FRAG));
    gl.linkProgram(pr);
    if (!gl.getProgramParameter(pr, gl.LINK_STATUS)) return;
    gl.useProgram(pr);
    gl.bindBuffer(gl.ARRAY_BUFFER, gl.createBuffer());
    gl.bufferData(gl.ARRAY_BUFFER, new Float32Array([-1, -1, 3, -1, -1, 3]), gl.STATIC_DRAW);
    const loc = gl.getAttribLocation(pr, 'p');
    gl.enableVertexAttribArray(loc);
    gl.vertexAttribPointer(loc, 2, gl.FLOAT, false, 0, 0);
    const [f, t, s] = ['f', 't', 's'].map((k) => gl.getUniformLocation(pr, k));
    const clear = () => {
      gl.clearColor(0, 0, 0, 0);
      gl.clear(gl.COLOR_BUFFER_BIT);
    };
    const draw = (front: number, time: number, dir: number) => {
      gl.uniform1f(f, front);
      gl.uniform1f(t, time);
      gl.uniform1f(s, dir);
      clear();
      gl.drawArrays(gl.TRIANGLES, 0, 3);
    };
    draw(-1, 0, 1); // compile now, not on the first slide change
    clear();
    handle.current = { draw, clear };
    return () => {
      handle.current = null;
    };
  }, [handle]);
  return <canvas ref={ref} width={1120} height={630} className="pointer-events-none absolute inset-0 z-20 h-full w-full" aria-hidden />;
};

export default Burn;
