'use client';

// ============================================================
// The film's lens. The scene is drawn to the screen exactly as before; this
// takes that picture and gives it glow, a soft frame edge, hot air, colour
// and grain. Because the scene itself is not rendered differently, no
// material has to be compiled again when the lens comes on or off.
// ============================================================

import React, { useEffect, useMemo } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import {
  FramebufferTexture,
  LinearFilter,
  Mesh,
  OrthographicCamera,
  PlaneGeometry,
  RGBAFormat,
  Scene,
  ShaderMaterial,
  Vector2,
  Vector3,
  WebGLRenderTarget,
} from 'three';
import { useSimulationStore } from '@/store/simulationStore';
import { cinematicLook } from './cinematicLook';

const VERT = /* glsl */ `
  varying vec2 vUv;
  void main() { vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;

// Bright parts only, averaged down
const BRIGHT = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D uTex;
  uniform vec2 uPx;
  vec3 s(vec2 o) { return texture2D(uTex, vUv + o * uPx).rgb; }
  void main() {
    vec3 c = (s(vec2(-1.0, -1.0)) + s(vec2(1.0, -1.0)) + s(vec2(-1.0, 1.0)) + s(vec2(1.0, 1.0))) * 0.25;
    c *= c;                                             // roughly linear
    float l = max(c.r, max(c.g, c.b));
    gl_FragColor = vec4(c, smoothstep(0.42, 0.95, l));  // rgb blurred frame, a = what glows
  }
`;

const BLUR = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D uTex;
  uniform vec2 uStep;
  void main() {
    vec4 a = vec4(0.0);
    float w[5];
    w[0] = 0.2270; w[1] = 0.1946; w[2] = 0.1216; w[3] = 0.0541; w[4] = 0.0162;
    for (int i = -4; i <= 4; i++) {
      float k = w[i < 0 ? -i : i];
      a += texture2D(uTex, vUv + uStep * float(i)) * k;
    }
    gl_FragColor = a;
  }
`;

const COMPOSITE = /* glsl */ `
  varying vec2 vUv;
  uniform sampler2D uTex;
  uniform sampler2D uSoft;
  uniform sampler2D uWide;
  uniform vec3 uShadows;
  uniform vec3 uLights;
  uniform vec4 uGrade;   // contrast, saturation, bloom, edge blur
  uniform vec4 uFrame;   // vignette, grain, heat, time
  uniform float uAspect;
  uniform float uLift;

  float hash(vec2 p) {
    vec3 q = fract(vec3(p.xyx) * 0.1031);
    q += dot(q, q.yzx + 33.33);
    return fract((q.x + q.y) * q.z);
  }

  void main() {
    float t = uFrame.w;
    vec2 c = vUv - 0.5;
    float r2 = dot(c * vec2(uAspect / 1.78, 1.0), c * vec2(uAspect / 1.78, 1.0));
    vec2 uv = vUv;

    // hot air rises over whatever glows
    vec4 wide0 = texture2D(uWide, vUv - vec2(0.0, 0.045));
    float hot = uFrame.z * smoothstep(0.03, 0.4, wide0.a);
    uv += hot * vec2(
      sin(vUv.y * 95.0 - t * 7.0) + sin(vUv.y * 53.0 + vUv.x * 31.0 - t * 4.6),
      sin(vUv.x * 71.0 + vUv.y * 40.0 - t * 5.3)) * vec2(0.00085, 0.00055);

    vec3 col = texture2D(uTex, uv).rgb;
    vec4 soft = texture2D(uSoft, uv);
    vec4 wide = texture2D(uWide, uv);

    // the lens is sharpest in the middle
    float edge = smoothstep(0.10, 0.42, r2) * uGrade.w;
    col = mix(col, sqrt(max(soft.rgb, 0.0)), edge);

    // glow: added to light, not to paint
    vec3 glow = soft.rgb * soft.a * 0.55 + wide.rgb * wide.a * 0.95;
    col = 1.0 - (1.0 - col) * (1.0 - clamp(glow * uGrade.z, 0.0, 1.0));

    // an eye adapts to the shade under the trees, a screen does not
    float l0 = dot(col, vec3(0.2126, 0.7152, 0.0722));
    float open = uLift * (1.0 - smoothstep(0.0, 0.6, l0));
    col *= mix(1.0, pow(max(l0, 0.004), -0.36) * 0.94, open);

    // colour script
    float l = dot(col, vec3(0.2126, 0.7152, 0.0722));
    col *= mix(uShadows, uLights, smoothstep(0.08, 0.72, l));
    col = mix(vec3(dot(col, vec3(0.2126, 0.7152, 0.0722))), col, uGrade.y);
    col = (col - 0.42) * uGrade.x + 0.42;

    col *= 1.0 - uFrame.x * smoothstep(0.08, 0.5, r2);
    float g = hash(gl_FragCoord.xy + fract(t * 24.0) * vec2(311.0, 173.0)) - 0.5;
    col += g * uFrame.y * (1.0 - 0.6 * l);
    gl_FragColor = vec4(clamp(col, 0.0, 1.0), 1.0);
  }
`;

const raw = (fragmentShader: string, uniforms: ShaderMaterial['uniforms']) =>
  new ShaderMaterial({ vertexShader: VERT, fragmentShader, uniforms, depthTest: false, depthWrite: false, toneMapped: false });

export const CinemaLens: React.FC = () => {
  const gl = useThree((s) => s.gl);
  const simple = useSimulationStore((s) => s.qualityPreset === 'low');

  const kit = useMemo(() => {
    const target = () => {
      const rt = new WebGLRenderTarget(2, 2, { depthBuffer: false, magFilter: LinearFilter, minFilter: LinearFilter, format: RGBAFormat });
      rt.texture.generateMipmaps = false;
      return rt;
    };
    const bright = raw(BRIGHT, { uTex: { value: null }, uPx: { value: new Vector2() } });
    const blur = raw(BLUR, { uTex: { value: null }, uStep: { value: new Vector2() } });
    const composite = raw(COMPOSITE, {
      uTex: { value: null }, uSoft: { value: null }, uWide: { value: null },
      uShadows: { value: new Vector3(1, 1, 1) }, uLights: { value: new Vector3(1, 1, 1) },
      uGrade: { value: [1, 1, 0, 0] }, uFrame: { value: [0, 0, 0, 0] }, uAspect: { value: 1.78 }, uLift: { value: 0 },
    });
    const scene = new Scene();
    const quad = new Mesh(new PlaneGeometry(2, 2), composite);
    quad.frustumCulled = false;
    scene.add(quad);
    return {
      scene, quad, camera: new OrthographicCamera(-1, 1, 1, -1, 0, 1), bright, blur, composite,
      a: target(), b: target(), c: target(), d: target(),
      frame: null as FramebufferTexture | null, size: new Vector2(), at: new Vector2(),
    };
  }, []);

  useEffect(
    () => () => {
      for (const rt of [kit.a, kit.b, kit.c, kit.d]) rt.dispose();
      for (const m of [kit.bright, kit.blur, kit.composite]) m.dispose();
      kit.quad.geometry.dispose();
      kit.frame?.dispose();
      kit.frame = null;
      kit.size.set(0, 0);
    },
    [kit]
  );

  // Priority 1: this component draws the frame itself
  useFrame(({ scene, camera, clock }) => {
    gl.render(scene, camera);
    if (simple || !cinematicLook.active) return;
    const { look } = cinematicLook;

    gl.getDrawingBufferSize(kit.at);
    const { x: w, y: h } = kit.at;
    if (w < 2 || h < 2) return;
    if (!kit.frame || kit.size.x !== w || kit.size.y !== h) {
      kit.frame?.dispose();
      kit.frame = new FramebufferTexture(w, h);
      kit.frame.minFilter = LinearFilter;
      kit.frame.magFilter = LinearFilter;
      kit.size.set(w, h);
      const q = [Math.max(1, w >> 2), Math.max(1, h >> 2)] as const;
      const e = [Math.max(1, w >> 4), Math.max(1, h >> 4)] as const;
      kit.a.setSize(...q);
      kit.b.setSize(...q);
      kit.c.setSize(...e);
      kit.d.setSize(...e);
    }
    gl.copyFramebufferToTexture(kit.frame);

    const auto = gl.shadowMap.autoUpdate;
    gl.shadowMap.autoUpdate = false;
    const pass = (m: ShaderMaterial, to: WebGLRenderTarget | null) => {
      kit.quad.material = m;
      gl.setRenderTarget(to);
      gl.render(kit.scene, kit.camera);
    };
    const blurInto = (from: WebGLRenderTarget, to: WebGLRenderTarget, dx: number, dy: number) => {
      kit.blur.uniforms.uTex.value = from.texture;
      kit.blur.uniforms.uStep.value.set(dx / from.width, dy / from.height);
      pass(kit.blur, to);
    };
    kit.bright.uniforms.uTex.value = kit.frame;
    kit.bright.uniforms.uPx.value.set(1 / w, 1 / h);
    pass(kit.bright, kit.a);
    blurInto(kit.a, kit.b, 1, 0);
    blurInto(kit.b, kit.a, 0, 1);
    blurInto(kit.a, kit.c, 2, 0);
    blurInto(kit.c, kit.d, 0, 1.4);
    blurInto(kit.d, kit.c, 1.4, 0);

    const u = kit.composite.uniforms;
    u.uTex.value = kit.frame;
    u.uSoft.value = kit.a.texture;
    u.uWide.value = kit.c.texture;
    u.uShadows.value.set(...look.shadows);
    u.uLights.value.set(...look.lights);
    u.uGrade.value = [look.contrast, look.saturation, look.bloom, look.edgeBlur];
    u.uFrame.value = [look.vignette, look.grain, look.heat, clock.elapsedTime % 1000];
    u.uLift.value = look.lift;
    u.uAspect.value = w / h;
    pass(kit.composite, null);
    gl.shadowMap.autoUpdate = auto;
  }, 1);

  return null;
};
