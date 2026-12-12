// ============================================================
// Billowing puffs: instanced camera-facing discs that are shaded as lumpy
// spheres. Overlapped in depth order they read as one dense cauliflower
// column (wildfire smoke) or as a mass of falling, atomised water.
// ============================================================

import {
  DataTexture,
  DynamicDrawUsage,
  InstancedBufferAttribute,
  InstancedBufferGeometry,
  LinearFilter,
  LinearMipmapLinearFilter,
  Mesh,
  PlaneGeometry,
  RGBAFormat,
  RepeatWrapping,
  ShaderMaterial,
  Vector3,
  type Camera,
} from 'three';

let billowTex: DataTexture | null = null;

/** Tileable cauliflower relief: RG = slope, B = height. */
export function getBillowTexture(): DataTexture {
  if (billowTex) return billowTex;
  const N = 256;
  const h = new Float32Array(N * N);
  const layers: Array<[cells: number, gain: number]> = [
    [5, 0.56],
    [11, 0.28],
    [23, 0.16],
  ];
  const hash = (x: number, y: number, s: number) => {
    let n = Math.imul(x + s * 101, 374761393) + Math.imul(y + s * 57, 668265263);
    n = Math.imul(n ^ (n >>> 13), 1274126177);
    return ((n ^ (n >>> 16)) >>> 0) / 4294967295;
  };
  layers.forEach(([cells, gain], l) => {
    const px = new Float32Array(cells * cells);
    const py = new Float32Array(cells * cells);
    for (let i = 0; i < cells * cells; i++) {
      px[i] = hash(i % cells, (i / cells) | 0, l * 2 + 1);
      py[i] = hash(i % cells, (i / cells) | 0, l * 2 + 2);
    }
    for (let y = 0; y < N; y++) {
      for (let x = 0; x < N; x++) {
        const u = (x / N) * cells;
        const v = (y / N) * cells;
        const cx = Math.floor(u);
        const cy = Math.floor(v);
        let best = 9;
        for (let j = -1; j <= 1; j++) {
          for (let i = -1; i <= 1; i++) {
            const gx = (cx + i + cells) % cells;
            const gy = (cy + j + cells) % cells;
            const k = gy * cells + gx;
            const dx = cx + i + px[k] - u;
            const dy = cy + j + py[k] - v;
            best = Math.min(best, dx * dx + dy * dy);
          }
        }
        // round domes meeting in creases
        h[y * N + x] += gain * Math.sqrt(Math.max(0, 1 - best * 0.95));
      }
    }
  });
  const data = new Uint8Array(N * N * 4);
  for (let y = 0; y < N; y++) {
    for (let x = 0; x < N; x++) {
      const i = y * N + x;
      const sx = h[y * N + ((x + 1) % N)] - h[y * N + ((x + N - 1) % N)];
      const sy = h[((y + 1) % N) * N + x] - h[((y + N - 1) % N) * N + x];
      data[i * 4] = Math.max(0, Math.min(255, 127.5 + sx * 640));
      data[i * 4 + 1] = Math.max(0, Math.min(255, 127.5 + sy * 640));
      data[i * 4 + 2] = Math.max(0, Math.min(255, h[i] * 255));
      data[i * 4 + 3] = 255;
    }
  }
  billowTex = new DataTexture(data, N, N, RGBAFormat);
  billowTex.wrapS = billowTex.wrapT = RepeatWrapping;
  billowTex.magFilter = LinearFilter;
  billowTex.minFilter = LinearMipmapLinearFilter;
  billowTex.generateMipmaps = true;
  billowTex.needsUpdate = true;
  return billowTex;
}

const PUFF_VERT = /* glsl */ `
  attribute vec4 aPosSize;   // centre, radius
  attribute vec4 aLook;      // albedo, heat, opacity, seed
  attribute vec2 aShape;     // roll, vertical stretch
  attribute vec3 aOut;       // which way is out of the whole mass, 0 = unknown
  uniform float uNearFade;
  varying vec2 vP;
  varying vec4 vLook;
  varying vec3 vRight;
  varying vec3 vUp;
  varying vec3 vBack;
  varying float vDist;
  varying float vSize;
  varying vec3 vOut;
  varying vec2 vPlane;
  varying float vStretch;
  void main() {
    vOut = aOut;
    vStretch = aShape.y;
    vP = position.xy * 2.0;
    vLook = aLook;
    vSize = aPosSize.w;
    vRight = vec3(viewMatrix[0][0], viewMatrix[1][0], viewMatrix[2][0]);
    vUp = vec3(viewMatrix[0][1], viewMatrix[1][1], viewMatrix[2][1]);
    vBack = vec3(viewMatrix[0][2], viewMatrix[1][2], viewMatrix[2][2]);
    float c = cos(aShape.x);
    float s = sin(aShape.x);
    vec2 q = vP * vec2(1.0, aShape.y);
    // one relief runs across all puffs, so they fuse instead of reading as balls
    vPlane = vec2(dot(aPosSize.xyz, vRight), dot(aPosSize.xyz, vUp)) * 0.9;
    q = vec2(c * q.x - s * q.y, s * q.x + c * q.y);
    // the relief turns with the disc, its lighting must not
    vRight = vRight * c + vUp * s;
    vUp = cross(vBack, vRight);
    vPlane = vec2(c * vPlane.x + s * vPlane.y, c * vPlane.y - s * vPlane.x);
    vec4 mv = viewMatrix * vec4(aPosSize.xyz, 1.0);
    vDist = -mv.z;
    vLook.z *= smoothstep(uNearFade * 0.35, uNearFade, vDist);
    mv.xy += q * aPosSize.w;
    vPlane += q * aPosSize.w;
    gl_Position = projectionMatrix * mv;
  }
`;

const PUFF_FRAG = /* glsl */ `
  uniform sampler2D uBillow;
  uniform float uTime;
  uniform vec3 uSunDir;
  uniform vec3 uSun;
  uniform vec3 uSky;
  uniform vec3 uGround;
  uniform vec3 uHaze;
  uniform float uHazeDensity;
  uniform float uRelief;
  uniform float uDetail;
  uniform float uEdge;
  uniform vec3 uRim;
  varying vec2 vP;
  varying vec4 vLook;
  varying vec3 vRight;
  varying vec3 vUp;
  varying vec3 vBack;
  varying float vDist;
  varying float vSize;
  varying vec3 vOut;
  varying vec2 vPlane;
  varying float vStretch;
  uniform float uScale;
  uniform float uStreak;

  void main() {
    if (dot(vP, vP) > 1.0 || vLook.z < 0.004) discard;
    vec2 shared_ = vPlane / uScale;
    // push the outline about so that no puff is round
    vec2 w = texture2D(uBillow, vP * 0.13 + vLook.w * vec2(5.1, 8.3)).rg - 0.5;
    vec2 w2 = texture2D(uBillow, vP * 0.31 + vLook.w * vec2(3.3, 1.9)).rg - 0.5;
    vec2 p = vP * 1.1 + w * 0.8 + w2 * 0.35;
    float r2 = dot(p, p);
    if (r2 > 1.0) discard;
    float z = sqrt(1.0 - r2);
    float seed = vLook.w;
    // wrap the relief round the sphere, let it boil outwards slowly
    vec2 wrap = p / (0.62 + z * 0.75);
    vec2 uvA = wrap * 0.17 * uDetail + vec2(seed * 7.13, seed * 3.71) + vec2(0.011, -0.017) * uTime;
    vec2 uvB = wrap * 0.46 * uDetail + vec2(seed * 2.37, seed * 9.17) - vec2(0.013, 0.021) * uTime;
    vec3 a = texture2D(uBillow, uvA).rgb;
    vec3 b = texture2D(uBillow, uvB).rgb;
    vec3 c = texture2D(uBillow, shared_ * 0.23 + vec2(0.004, -0.02) * uTime).rgb;
    vec3 d = texture2D(uBillow, shared_ * 0.71 + vec2(0.31, 0.17) - vec2(0.006, 0.03) * uTime).rgb;
    float lump = a.b * 0.34 + b.b * 0.16 + c.b * 0.3 + d.b * 0.2;

    float edge = 1.0 - sqrt(r2) - (0.78 - lump) * uEdge;
    float alpha = smoothstep(0.0, 0.42, edge) * vLook.z;
    if (uStreak > 0.0) {
      // torn into threads along the fall
      float th = texture2D(uBillow, vec2(vP.x * vSize * 0.11 + vLook.w, vP.y * vStretch * vSize * 0.012 + vLook.w * 3.0)).b;
      float fine = texture2D(uBillow, vec2(vP.x * vSize * 0.31 + vLook.w * 2.0, vP.y * vStretch * vSize * 0.03)).b;
      float torn = clamp((vStretch - 1.2) * 0.7, 0.0, 1.0) * uStreak;
      alpha *= mix(1.0, smoothstep(0.52, 0.86, th * 0.6 + fine * 0.4), torn);
    }
    if (alpha < 0.004) discard;

    vec2 slope = (a.rg - 0.5) * 1.1 + (b.rg - 0.5) * 0.7 + (c.rg - 0.5) * 1.3 + (d.rg - 0.5) * 1.0;
    float own = mix(0.62, 0.24, min(1.0, length(vOut)));
    vec3 n = normalize(vRight * (p.x * own - slope.x * uRelief) + vUp * (p.y * own - slope.y * uRelief) + vBack * (z * 0.45 + 0.2) + vOut * 0.62);

    float crease = smoothstep(0.42, 0.88, lump);
    float sun = clamp(dot(n, uSunDir) * 0.72 + 0.28, 0.0, 1.0);
    float up = n.y * 0.5 + 0.5;
    vec3 light = uSun * sun * mix(0.12, 1.0, crease) + mix(uGround, uSky, up) * mix(0.28, 1.0, crease);
    vec3 col = vec3(vLook.x) * light;

    // the burning sky shines through the thin outline
    col += uRim * pow(1.0 - z, 2.2) * 0.45 * (0.35 + 0.65 * vLook.x);

    // lit from inside and below by the fire
    float heat = vLook.y;
    float glow = heat * (0.30 + 0.70 * (1.0 - up)) * mix(1.0, 0.18, crease);
    col += vec3(1.0, 0.30, 0.055) * glow * 1.5 + vec3(1.0, 0.62, 0.2) * pow(glow, 3.0) * 1.4;

    float f = 1.0 - exp(-vDist * uHazeDensity);
    gl_FragColor = vec4(mix(col, uHaze, f), alpha);
  }
`;

export interface PuffLook {
  sun: [number, number, number];
  sky: [number, number, number];
  ground: [number, number, number];
  /** Strength of the lumps, 0..1. */
  relief: number;
  /** Lumps per puff. */
  detail: number;
  /** How ragged the outline is. */
  edge: number;
  nearFade: number;
  /** Metres per tile of the relief all puffs share. */
  scale: number;
  /** 1 = stretched puffs are torn into threads (water). */
  streak?: number;
  /** Light from behind at the outline. */
  rim?: [number, number, number];
}

const STRIDE = 13;

export class PuffField {
  readonly mesh: Mesh;
  readonly material: ShaderMaterial;
  private readonly raw: Float32Array;
  private readonly order: number[] = [];
  private readonly depth: Float32Array;
  private readonly aPos: InstancedBufferAttribute;
  private readonly aLook: InstancedBufferAttribute;
  private readonly aShape: InstancedBufferAttribute;
  private readonly aOut: InstancedBufferAttribute;
  private readonly geo: InstancedBufferGeometry;
  private readonly fwd = new Vector3();
  private n = 0;

  constructor(readonly capacity: number, look: PuffLook) {
    this.raw = new Float32Array(capacity * STRIDE);
    this.depth = new Float32Array(capacity);
    const quad = new PlaneGeometry(1, 1);
    this.geo = new InstancedBufferGeometry();
    this.geo.index = quad.index;
    this.geo.setAttribute('position', quad.getAttribute('position'));
    this.aPos = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(DynamicDrawUsage) as InstancedBufferAttribute;
    this.aLook = new InstancedBufferAttribute(new Float32Array(capacity * 4), 4).setUsage(DynamicDrawUsage) as InstancedBufferAttribute;
    this.aShape = new InstancedBufferAttribute(new Float32Array(capacity * 2), 2).setUsage(DynamicDrawUsage) as InstancedBufferAttribute;
    this.aOut = new InstancedBufferAttribute(new Float32Array(capacity * 3), 3).setUsage(DynamicDrawUsage) as InstancedBufferAttribute;
    this.geo.setAttribute('aOut', this.aOut);
    this.geo.setAttribute('aPosSize', this.aPos);
    this.geo.setAttribute('aLook', this.aLook);
    this.geo.setAttribute('aShape', this.aShape);
    this.geo.instanceCount = 0;
    this.material = new ShaderMaterial({
      vertexShader: PUFF_VERT,
      fragmentShader: PUFF_FRAG,
      transparent: true,
      depthWrite: false,
      uniforms: {
        uBillow: { value: getBillowTexture() },
        uTime: { value: 0 },
        uSunDir: { value: new Vector3(220, 145, -140).normalize() },
        uSun: { value: new Vector3(...look.sun) },
        uSky: { value: new Vector3(...look.sky) },
        uGround: { value: new Vector3(...look.ground) },
        uHaze: { value: new Vector3(0.16, 0.15, 0.13) },
        uHazeDensity: { value: 0.00042 },
        uRelief: { value: look.relief },
        uDetail: { value: look.detail },
        uEdge: { value: look.edge },
        uScale: { value: look.scale },
        uStreak: { value: look.streak ?? 0 },
        uRim: { value: new Vector3(...(look.rim ?? [0, 0, 0])) },
        uNearFade: { value: look.nearFade },
      },
    });
    this.mesh = new Mesh(this.geo, this.material);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  begin(): void {
    this.n = 0;
  }

  /** albedo 0 black .. 1 white, heat = fire glow, stretch = height / width */
  add(
    x: number, y: number, z: number, radius: number,
    albedo: number, heat: number, opacity: number, seed: number, roll = 0, stretch = 1,
    outX = 0, outY = 0, outZ = 0
  ): void {
    if (this.n >= this.capacity || opacity < 0.01) return;
    const o = this.n++ * STRIDE;
    const r = this.raw;
    r[o] = x; r[o + 1] = y; r[o + 2] = z; r[o + 3] = radius;
    r[o + 4] = albedo; r[o + 5] = heat; r[o + 6] = opacity; r[o + 7] = seed;
    r[o + 8] = roll; r[o + 9] = stretch;
    r[o + 10] = outX; r[o + 11] = outY; r[o + 12] = outZ;
  }

  /** Far puffs first, then upload. */
  commit(camera: Camera, time: number): void {
    const { n, raw, depth, order } = this;
    this.mesh.visible = n > 0;
    this.geo.instanceCount = n;
    if (n === 0) return;
    camera.getWorldDirection(this.fwd);
    const { x, y, z } = this.fwd;
    order.length = n;
    for (let i = 0; i < n; i++) {
      const o = i * STRIDE;
      depth[i] = raw[o] * x + raw[o + 1] * y + raw[o + 2] * z;
      order[i] = i;
    }
    order.sort((a, b) => depth[b] - depth[a]);
    const p = this.aPos.array as Float32Array;
    const l = this.aLook.array as Float32Array;
    const s = this.aShape.array as Float32Array;
    const q = this.aOut.array as Float32Array;
    for (let i = 0; i < n; i++) {
      const o = order[i] * STRIDE;
      for (let k = 0; k < 4; k++) {
        p[i * 4 + k] = raw[o + k];
        l[i * 4 + k] = raw[o + 4 + k];
      }
      for (let k = 0; k < 3; k++) q[i * 3 + k] = raw[o + 10 + k];
      s[i * 2] = raw[o + 8];
      s[i * 2 + 1] = raw[o + 9];
    }
    this.aPos.needsUpdate = true;
    this.aLook.needsUpdate = true;
    this.aShape.needsUpdate = true;
    this.aOut.needsUpdate = true;
    this.material.uniforms.uTime.value = time;
  }

  dispose(): void {
    this.geo.dispose();
    this.material.dispose();
  }
}
