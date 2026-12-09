'use client';

// Vertical forest cross-section for Section C: realistic conifers (spruce +
// Scots pine) with layered branch tiers, ladder-fuel stubs, undergrowth,
// leaf litter, soil horizons and branching root systems. The selected
// stratum is highlighted and shows how that fire type actually burns.

import React, { useId, useMemo } from 'react';

export type StratumId = 'ground' | 'surface' | 'crown';

const W = 640;
const GROUND_Y = 157; // soil surface (between the surface and ground bands)

function mulberry32(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const f1 = (n: number) => n.toFixed(1);

/** Irregular blob outline (shrubs, pine foliage clumps). */
function blobPath(cx: number, cy: number, rx: number, ry: number, rnd: () => number, n = 16, jag = 0.22): string {
  const pts: string[] = [];
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2;
    const r = 1 - jag / 2 + rnd() * jag;
    pts.push(`${f1(cx + Math.cos(a) * rx * r)},${f1(cy + Math.sin(a) * ry * r)}`);
  }
  return `M${pts.join(' L')} Z`;
}

/** One drooping spruce branch tier: apex at the trunk, jagged needle fringe below. */
function tierPath(cx: number, y: number, w0: number, h: number, rnd: () => number): string {
  const wl = w0 * (0.85 + rnd() * 0.3);
  const wr = w0 * (0.85 + rnd() * 0.3);
  const w = (wl + wr) / 2;
  cx += (wr - wl) / 2;
  const pts: string[] = [`${f1(cx)},${f1(y)}`];
  // right upper edge droops down to the tip
  pts.push(`${f1(cx + w * 0.55)},${f1(y + h * 0.42)}`);
  pts.push(`${f1(cx + w)},${f1(y + h * (0.86 + rnd() * 0.1))}`);
  // jagged lower fringe, right -> left
  const steps = Math.max(6, Math.round((w * 2) / 4.5));
  for (let i = 1; i < steps; i++) {
    const x = cx + w - (i / steps) * w * 2;
    const edge = Math.abs(x - cx) / w; // 0 at trunk, 1 at tip
    const base = 0.62 + edge * 0.22;
    const tooth = i % 2 === 0 ? 0.08 + rnd() * 0.22 : -0.04 + rnd() * 0.1;
    pts.push(`${f1(x)},${f1(y + h * (base + tooth))}`);
  }
  pts.push(`${f1(cx - w)},${f1(y + h * (0.86 + rnd() * 0.1))}`);
  pts.push(`${f1(cx - w * 0.55)},${f1(y + h * 0.42)}`);
  return `M${pts.join(' L')} Z`;
}

/** Teardrop flame tongue standing on (x, base). */
function flamePath(x: number, base: number, w: number, h: number, lean: number): string {
  const tx = x + lean;
  return (
    `M${f1(x - w / 2)},${f1(base)} ` +
    `C${f1(x - w / 2)},${f1(base - h * 0.45)} ${f1(tx - w * 0.18)},${f1(base - h * 0.62)} ${f1(tx)},${f1(base - h)} ` +
    `C${f1(tx + w * 0.12)},${f1(base - h * 0.58)} ${f1(x + w / 2)},${f1(base - h * 0.42)} ${f1(x + w / 2)},${f1(base)} Z`
  );
}

interface Root {
  d: string;
  w: number;
}

function buildRoots(x: number, rnd: () => number, spread: number): Root[] {
  const out: Root[] = [];
  const grow = (sx: number, sy: number, ang: number, len: number, w: number, depth: number) => {
    const ex = sx + Math.cos(ang) * len;
    const ey = Math.min(219, sy + Math.sin(ang) * len);
    const mx = (sx + ex) / 2 + (rnd() - 0.5) * len * 0.35;
    const my = (sy + ey) / 2 + (rnd() - 0.5) * len * 0.2;
    out.push({ d: `M${f1(sx)},${f1(sy)} Q${f1(mx)},${f1(my)} ${f1(ex)},${f1(ey)}`, w });
    if (depth <= 0 || w < 0.5) return;
    const kids = depth > 1 ? 2 : 1 + Math.round(rnd());
    for (let k = 0; k < kids; k++) {
      const na = ang + (rnd() - 0.5) * 0.9 + (k === 0 ? -0.15 : 0.2);
      grow(ex, ey, Math.max(0.12, Math.min(Math.PI - 0.12, na)), len * (0.55 + rnd() * 0.2), w * 0.6, depth - 1);
    }
  };
  // lateral roots spreading just under the surface + a short tap root
  const mains = [Math.PI - 0.22, Math.PI - 0.55, 0.55, 0.22, Math.PI / 2 + (rnd() - 0.5) * 0.3];
  for (const a of mains) grow(x, GROUND_Y + 1, a, (a === mains[4] ? 20 : 26) * spread, 2.6, 3);
  return out;
}

interface TreeSpec {
  x: number;
  kind: 'spruce' | 'pine';
  scale: number;
  seed: number;
}

const TREES: TreeSpec[] = [
  { x: 300, kind: 'spruce', scale: 0.96, seed: 11 },
  { x: 392, kind: 'pine', scale: 1.0, seed: 23 },
  { x: 488, kind: 'spruce', scale: 1.06, seed: 37 },
  { x: 584, kind: 'pine', scale: 0.94, seed: 41 },
];

interface Props {
  selected: StratumId;
  label: string;
}

export const ForestStratumDiagram: React.FC<Props> = ({ selected, label }) => {
  const uid = useId().replace(/:/g, '');
  const id = (n: string) => `${uid}-${n}`;
  const crown = selected === 'crown';
  const surface = selected === 'surface';
  const ground = selected === 'ground';

  const scene = useMemo(() => {
    const trees = TREES.map((t) => {
      const rnd = mulberry32(t.seed);
      const s = t.scale;
      const roots = buildRoots(t.x, rnd, s);
      if (t.kind === 'spruce') {
        const top = 96 - 82 * s;
        const bottom = 112;
        const n = 15;
        const tiers = Array.from({ length: n }, (_, i) => {
          const k = i / (n - 1);
          const y = top + k * (bottom - top) * 0.9;
          const h = ((bottom - top) / n) * 2.3;
          const w = (6 + 36 * Math.pow(k, 0.85)) * s * (0.92 + rnd() * 0.16);
          return { d: tierPath(t.x, y, w, h, rnd), y, w, h };
        });
        // dead lower branches = ladder fuel into the surface layer
        const stubs = [118, 127, 136].map((y, i) => {
          const dir = i % 2 === 0 ? 1 : -1;
          const len = (12 + rnd() * 8) * s;
          return `M${t.x},${y} q${f1(dir * len * 0.5)},${f1(-2 - rnd() * 3)} ${f1(dir * len)},${f1(2 + rnd() * 3)}`;
        });
        return { ...t, top, tiers, stubs, roots, clumps: [] as { shade: string; base: string; lit: string }[], limbs: [] as string[], trunkTop: top + 6, trunkW: 4.6 * s };
      }
      // Scots pine: tall clean trunk, flat irregular crown of foliage clumps
      const top = 96 - 84 * s;
      const clumps: { shade: string; base: string; lit: string }[] = [];
      const limbs: string[] = [];
      const clumpDefs = [
        { dx: 0, dy: 10, rx: 20, ry: 11 },
        { dx: -22, dy: 22, rx: 19, ry: 10 },
        { dx: 21, dy: 25, rx: 21, ry: 10 },
        { dx: -8, dy: 36, rx: 24, ry: 11 },
        { dx: 28, dy: 44, rx: 15, ry: 9 },
        { dx: -30, dy: 50, rx: 16, ry: 9 },
        { dx: 6, dy: 56, rx: 19, ry: 9 },
      ];
      for (const c of clumpDefs) {
        const cx = t.x + c.dx * s;
        const cy = top + c.dy * s;
        limbs.push(`M${t.x},${f1(cy + 10 * s)} Q${f1((t.x + cx) / 2)},${f1(cy + 6 * s)} ${f1(cx)},${f1(cy + 2)}`);
        // a clump is a cluster of spiky needle tufts: shadowed underside,
        // mid tone, and sun-lit tops
        let shade = '';
        let base = '';
        let lit = '';
        for (let k = 0; k < 6; k++) {
          const ox = cx + (rnd() - 0.5) * c.rx * s * 1.1;
          const oy = cy + (rnd() - 0.5) * c.ry * s * 0.8;
          const r = c.rx * s * (0.38 + rnd() * 0.18);
          shade += blobPath(ox, oy + 2.4, r, r * 0.62, rnd, 24, 0.55) + ' ';
          base += blobPath(ox, oy, r, r * 0.6, rnd, 24, 0.55) + ' ';
          lit += blobPath(ox - r * 0.2, oy - r * 0.22, r * 0.6, r * 0.32, rnd, 18, 0.5) + ' ';
        }
        clumps.push({ shade, base, lit });
      }
      const stubs = [104, 116, 131].map((y, i) => {
        const dir = i % 2 === 0 ? -1 : 1;
        const len = (8 + rnd() * 7) * s;
        return `M${t.x},${y} l${f1(dir * len)},${f1(-3 - rnd() * 3)}`;
      });
      return { ...t, top, tiers: [] as { d: string; y: number; w: number; h: number }[], stubs, roots, clumps, limbs, trunkTop: top + 8, trunkW: 4.2 * s };
    });

    const rnd = mulberry32(99);
    // Undergrowth: shrubs, ferns/grass and leaf litter on the forest floor
    const shrubs = [236, 262, 346, 440, 452, 536, 628].map((x, i) => {
      const rx = 9 + rnd() * 9;
      const ry = 6 + rnd() * 6;
      // leafy bush = a few spiky leaf clusters with sun-lit tops
      let base = '';
      let lit = '';
      for (let k = 0; k < 4; k++) {
        const ox = x + (k - 1.5) * rx * 0.45 + (rnd() - 0.5) * 3;
        const r = rx * (0.42 + rnd() * 0.2);
        const oy = GROUND_Y - r * 0.55 - (k === 1 || k === 2 ? ry * 0.35 : 0);
        base += blobPath(ox, oy, r, r * 0.7, rnd, 22, 0.6) + ' ';
        lit += blobPath(ox - r * 0.2, oy - r * 0.25, r * 0.55, r * 0.3, rnd, 16, 0.5) + ' ';
      }
      return { d: base, lit, x, ry, hue: i % 3 };
    });
    const grass: string[] = [];
    for (let i = 0; i < 70; i++) {
      const x = 222 + rnd() * (W - 228);
      const h = 4 + rnd() * 7;
      grass.push(`M${f1(x)},${GROUND_Y} q${f1((rnd() - 0.5) * 3)},${f1(-h * 0.6)} ${f1((rnd() - 0.5) * 5)},${f1(-h)}`);
    }
    const litter = Array.from({ length: 90 }, () => ({
      x: 4 + rnd() * (W - 8),
      y: GROUND_Y - 1.5 + rnd() * 2.5,
      r: 0.8 + rnd() * 1.6,
      c: ['#6b4a2b', '#8a5a2b', '#4a3a25', '#7a6a3a'][Math.floor(rnd() * 4)],
    }));
    // Peat / humus texture and stones
    const fibres: string[] = [];
    for (let i = 0; i < 110; i++) {
      const x = rnd() * W;
      const y = 166 + rnd() * 52;
      const l = 4 + rnd() * 10;
      fibres.push(`M${f1(x)},${f1(y)} l${f1(l)},${f1((rnd() - 0.5) * 2)}`);
    }
    const stones = Array.from({ length: 9 }, () => ({
      x: 30 + rnd() * (W - 60),
      y: 176 + rnd() * 40,
      rx: 2.5 + rnd() * 4,
      ry: 1.8 + rnd() * 2.5,
    }));
    const embers = Array.from({ length: 26 }, () => ({
      x: 250 + rnd() * 370,
      y: 163 + rnd() * 48,
      r: 0.8 + rnd() * 1.4,
      delay: rnd() * 2.4,
    }));
    return { trees, shrubs, grass, litter, fibres, stones, embers };
  }, []);

  const bandStroke = (on: boolean, hex: string) => (on ? hex : 'rgba(45,106,79,0.25)');

  return (
    <svg viewBox={`0 0 ${W} 230`} className="w-full h-auto" role="img" aria-label={label}>
      <defs>
        <linearGradient id={id('sky')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={crown ? '#3a1408' : '#0f1d14'} />
          <stop offset="1" stopColor={crown ? '#1a0d08' : '#0b140d'} />
        </linearGradient>
        <linearGradient id={id('needles')} x1="0" y1="0" x2="1" y2="0.35">
          <stop offset="0" stopColor="#3f7a4c" />
          <stop offset="0.45" stopColor="#25563a" />
          <stop offset="1" stopColor="#123222" />
        </linearGradient>
        <linearGradient id={id('needlesBurn')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffb703" />
          <stop offset="0.35" stopColor="#e85d04" />
          <stop offset="1" stopColor="#5a1a06" />
        </linearGradient>
        <linearGradient id={id('pineFoliage')} x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#4d8a55" />
          <stop offset="0.5" stopColor="#2c5e3b" />
          <stop offset="1" stopColor="#173826" />
        </linearGradient>
        <linearGradient id={id('bark')} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#5b4030" />
          <stop offset="0.4" stopColor="#7a5640" />
          <stop offset="1" stopColor="#2e1f16" />
        </linearGradient>
        <linearGradient id={id('pineBark')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#b86a3c" />
          <stop offset="0.45" stopColor="#8a4f2f" />
          <stop offset="1" stopColor="#4a3226" />
        </linearGradient>
        <linearGradient id={id('flame')} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#fff3b0" />
          <stop offset="0.3" stopColor="#ffb703" />
          <stop offset="0.7" stopColor="#e85d04" />
          <stop offset="1" stopColor="#9d0208" stopOpacity="0.85" />
        </linearGradient>
        <linearGradient id={id('soil')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#3a2a1c" />
          <stop offset="0.18" stopColor="#2a1e15" />
          <stop offset="1" stopColor="#15100c" />
        </linearGradient>
        <radialGradient id={id('glow')}>
          <stop offset="0" stopColor="#ff7b00" stopOpacity="0.55" />
          <stop offset="1" stopColor="#ff7b00" stopOpacity="0" />
        </radialGradient>
        <filter id={id('blur')} x="-30%" y="-30%" width="160%" height="160%">
          <feGaussianBlur stdDeviation="2.2" />
        </filter>
        <clipPath id={id('frame')}>
          <rect x="0" y="8" width={W} height="214" rx="4" />
        </clipPath>
        <style>{`
          .flk { transform-box: fill-box; transform-origin: 50% 100%; animation: flk 0.7s ease-in-out infinite alternate; }
          .emb { animation: emb 2.4s ease-in-out infinite; }
          .smk { animation: smk 4s ease-in-out infinite; }
          @keyframes flk { 0% { transform: scale(1, 0.86) skewX(-3deg); } 100% { transform: scale(0.94, 1.08) skewX(3deg); } }
          @keyframes emb { 0%, 100% { opacity: 0.25; } 50% { opacity: 1; } }
          @keyframes smk { 0% { opacity: 0; transform: translateY(4px); } 40% { opacity: 0.5; } 100% { opacity: 0; transform: translateY(-14px); } }
          @media (prefers-reduced-motion: reduce) { .flk, .emb, .smk { animation: none; } }
        `}</style>
      </defs>

      <g clipPath={`url(#${id('frame')})`}>
        {/* ── Layer backgrounds ── */}
        <rect x="0" y="8" width={W} height="149" fill={`url(#${id('sky')})`} />
        <rect x="0" y="8" width={W} height="88" fill={crown ? 'rgba(220,47,2,0.14)' : 'rgba(21,42,24,0.18)'} />
        <rect x="0" y="102" width={W} height="52" fill={surface ? 'rgba(250,163,7,0.12)' : 'rgba(15,32,16,0.3)'} />
        <rect x="0" y={GROUND_Y} width={W} height={230 - GROUND_Y} fill={`url(#${id('soil')})`} />
        {ground && <rect x="0" y="160" width={W} height="62" fill="rgba(96,165,250,0.1)" />}

        {/* soil horizons: humus line, peat fibres, stones */}
        <rect x="0" y={GROUND_Y} width={W} height="7" fill="#3b2a1a" opacity="0.85" />
        <g stroke="#4a3626" strokeWidth="0.8" opacity="0.55">
          {scene.fibres.map((d, i) => (
            <path key={i} d={d} />
          ))}
        </g>
        {scene.stones.map((s, i) => (
          <ellipse key={i} cx={s.x} cy={s.y} rx={s.rx} ry={s.ry} fill="#4b4840" opacity="0.8" />
        ))}

        {/* ── Roots ── */}
        {scene.trees.map((t) => (
          <g key={`r${t.x}`} fill="none" strokeLinecap="round">
            {t.roots.map((r, i) => (
              <path key={i} d={r.d} stroke={ground ? '#3a1d0e' : '#5a4130'} strokeWidth={r.w} />
            ))}
            {ground &&
              t.roots.map((r, i) => (
                <path
                  key={`g${i}`}
                  d={r.d}
                  stroke="#ff6a00"
                  strokeWidth={Math.max(0.6, r.w * 0.45)}
                  opacity="0.85"
                  className="emb"
                  style={{ animationDelay: `${(i % 5) * 0.4}s` }}
                />
              ))}
          </g>
        ))}
        {ground && (
          <>
            {scene.embers.map((e, i) => (
              <g key={i}>
                <circle cx={e.x} cy={e.y} r={e.r * 3} fill={`url(#${id('glow')})`} />
                <circle cx={e.x} cy={e.y} r={e.r} fill="#ffb347" className="emb" style={{ animationDelay: `${e.delay}s` }} />
              </g>
            ))}
            {/* thin smoke seeping out of the ground */}
            {[268, 352, 430, 515, 600].map((x, i) => (
              <path
                key={x}
                d={`M${x},${GROUND_Y} q-4,-10 2,-18 q6,-8 0,-18`}
                stroke="#9aa3a0"
                strokeWidth="3"
                fill="none"
                opacity="0.4"
                filter={`url(#${id('blur')})`}
                className="smk"
                style={{ animationDelay: `${i * 0.7}s` }}
              />
            ))}
          </>
        )}

        {/* ── Leaf litter & grass ── */}
        {scene.litter.map((l, i) => (
          <ellipse key={i} cx={l.x} cy={l.y} rx={l.r * 1.6} ry={l.r * 0.7} fill={surface ? '#b5541b' : l.c} opacity="0.9" />
        ))}

        {/* ── Trees ── */}
        {scene.trees.map((t) => (
          <g key={t.x}>
            {/* trunk with root flare */}
            <path
              d={`M${f1(t.x - t.trunkW * 0.35)},${f1(t.trunkTop)} L${f1(t.x - t.trunkW)},${GROUND_Y - 6} Q${f1(t.x - t.trunkW * 1.8)},${GROUND_Y} ${f1(t.x - t.trunkW * 2.6)},${GROUND_Y + 1} L${f1(t.x + t.trunkW * 2.6)},${GROUND_Y + 1} Q${f1(t.x + t.trunkW * 1.8)},${GROUND_Y} ${f1(t.x + t.trunkW)},${GROUND_Y - 6} L${f1(t.x + t.trunkW * 0.35)},${f1(t.trunkTop)} Z`}
              fill={`url(#${id(t.kind === 'pine' ? 'pineBark' : 'bark')})`}
            />
            {/* bark furrows */}
            <g stroke="#2a1a10" strokeWidth="0.6" opacity="0.6">
              {[0.2, 0.42, 0.62, 0.8].map((k) => {
                const y = t.trunkTop + (GROUND_Y - t.trunkTop) * k;
                return <path key={k} d={`M${f1(t.x - t.trunkW * 0.6)},${f1(y)} l${f1(t.trunkW * 0.5)},4 m${f1(t.trunkW * 0.3)},-7 l0.5,6`} />;
              })}
            </g>
            {/* dead lower branches (ladder fuel) */}
            <g stroke={surface ? '#ff8c1a' : '#4a3426'} strokeWidth="1.6" fill="none" strokeLinecap="round">
              {t.stubs.map((d, i) => (
                <path key={i} d={d} />
              ))}
            </g>

            {t.kind === 'spruce' ? (
              <g>
                <clipPath id={id(`lit${t.x}`)}>
                  <rect x="0" y="0" width={t.x - 1} height="230" />
                </clipPath>
                {/* bottom tiers first so upper tiers overlap them */}
                {[...t.tiers].reverse().map((tier, i) => (
                  <g key={i}>
                    <path d={tier.d} transform="translate(0,2.2)" fill={crown ? '#2a0a04' : '#0a1a10'} opacity="0.7" />
                    <path d={tier.d} fill={`url(#${id(crown ? 'needlesBurn' : 'needles')})`} />
                    <path
                      d={tier.d}
                      fill={crown ? '#ffd166' : '#6aa86d'}
                      opacity={crown ? 0.25 : 0.18}
                      transform={`translate(${f1(-tier.w * 0.12)},${f1(-tier.h * 0.1)})`}
                      clipPath={`url(#${id(`lit${t.x}`)})`}
                    />
                  </g>
                ))}
              </g>
            ) : (
              <g>
                <g stroke={`url(#${id('pineBark')})`} strokeWidth="2.2" fill="none" strokeLinecap="round">
                  {t.limbs.map((d, i) => (
                    <path key={i} d={d} />
                  ))}
                </g>
                {t.clumps.map((c, i) => (
                  <g key={i}>
                    <path d={c.shade} fill={crown ? '#2a0a04' : '#0b1c12'} opacity="0.8" />
                    <path d={c.base} fill={`url(#${id(crown ? 'needlesBurn' : 'pineFoliage')})`} />
                    <path d={c.lit} fill={crown ? '#ffd166' : '#5f9e62'} opacity={crown ? 0.55 : 0.45} />
                  </g>
                ))}
              </g>
            )}

            {/* crown fire: flames racing through the canopy */}
            {crown && (
              <g>
                <ellipse cx={t.x} cy={t.top + 40} rx="52" ry="46" fill={`url(#${id('glow')})`} />
                {(t.kind === 'spruce' ? [-14, 0, 12, -24, 22] : [-26, -6, 14, 30, -16]).map((dx, i) => {
                  const base = t.top + 18 + (i % 3) * 14 + Math.abs(dx) * 0.4;
                  const h = 26 - (i % 3) * 5;
                  return (
                    <path
                      key={i}
                      d={flamePath(t.x + dx, base, 13, h, dx * 0.15 + 3)}
                      fill={`url(#${id('flame')})`}
                      className="flk"
                      style={{ animationDelay: `${(i * 0.13 + t.x * 0.001).toFixed(2)}s` }}
                    />
                  );
                })}
              </g>
            )}
          </g>
        ))}

        {/* ── Shrubs & grass (in front of trunks) ── */}
        {scene.shrubs.map((s, i) => (
          <g key={i}>
            <path
              d={s.d}
              fill={surface ? ['#7a3a10', '#8a4512', '#6a300c'][s.hue] : ['#244a2d', '#1d4027', '#2c5530'][s.hue]}
            />
            <path d={s.lit} fill={surface ? '#ffb347' : '#5d9a58'} opacity={surface ? 0.5 : 0.4} />
          </g>
        ))}
        <g stroke={surface ? '#c2681c' : '#4c7a3e'} strokeWidth="0.9" fill="none" opacity="0.85">
          {scene.grass.map((d, i) => (
            <path key={i} d={d} />
          ))}
        </g>

        {/* surface fire: a low flame front running through litter & shrubs */}
        {surface && (
          <g>
            <rect x="200" y={GROUND_Y - 22} width={W - 200} height="24" fill={`url(#${id('glow')})`} opacity="0.9" />
            {Array.from({ length: 30 }, (_, i) => {
              const x = 214 + i * 14.4 + ((i * 37) % 7);
              const h = 10 + ((i * 53) % 13);
              return (
                <path
                  key={i}
                  d={flamePath(x, GROUND_Y + 1, 9 + (i % 3) * 2, h, ((i % 5) - 2) * 1.2 + 2)}
                  fill={`url(#${id('flame')})`}
                  className="flk"
                  style={{ animationDelay: `${((i * 0.17) % 0.7).toFixed(2)}s` }}
                />
              );
            })}
            {[262, 402, 548].map((x, i) => (
              <path
                key={x}
                d={`M${x},${GROUND_Y - 18} q-6,-14 2,-26 q8,-12 -2,-26`}
                stroke="#7d817c"
                strokeWidth="5"
                fill="none"
                opacity="0.35"
                filter={`url(#${id('blur')})`}
                className="smk"
                style={{ animationDelay: `${i * 1.1}s` }}
              />
            ))}
          </g>
        )}
      </g>

      {/* ── Band outlines on top ── */}
      <rect x="0" y="8" width={W} height="88" rx="4" fill="none" stroke={bandStroke(crown, '#dc2f02')} strokeWidth={crown ? 1.5 : 1} />
      <rect x="0" y="102" width={W} height="52" rx="4" fill="none" stroke={bandStroke(surface, '#faa307')} strokeWidth={surface ? 1.5 : 1} />
      <rect x="0" y="160" width={W} height="62" rx="4" fill="none" stroke={bandStroke(ground, '#60a5fa')} strokeWidth={ground ? 1.5 : 1} />

      {/* ── Labels (with a soft backing so they stay readable) ── */}
      {[
        { y: 28, t: 'TAC QATI (Crown)' },
        { y: 124, t: 'SƏTH QATI (Surface · Kol / Xəzəl)' },
        { y: 182, t: 'TORPAQ ALTI (Ground / Torf)' },
      ].map((l) => (
        <text
          key={l.t}
          x="16"
          y={l.y}
          fill="#e2e8f0"
          fontSize="11"
          fontFamily="monospace"
          stroke="#0b120c"
          strokeWidth="3"
          paintOrder="stroke"
        >
          {l.t}
        </text>
      ))}
    </svg>
  );
};
