'use client';

// Section D: a burning hillside. Trees below the fire front are burnt,
// trees at the front are burning, trees upslope are being pre-heated by
// radiation and the rising convection column. The selected spread factor
// adds its own layer (wind & embers, sun & heat haze, dry air, dense fuel,
// slope angle, dry fuel moisture).

import React, { useId, useMemo } from 'react';
import { useReducedMotion } from '@/hooks/useReducedMotion';
import { blobPath, f1, flamePath, mulberry32, tierPath } from './diagramArt';

export type SpreadFocus = 'wind' | 'temperature' | 'humidity' | 'vegetation' | 'topography' | 'fmc';

const W = 400;
const H = 220;
const FIRE_X = 168; // fire front position along the slope

/** Hillside profile: valley floor -> ~25° slope -> ridge plateau. */
function groundY(x: number): number {
  if (x < 70) return 196 - x * 0.06;
  if (x > 330) return 74 - (x - 330) * 0.04;
  const k = (x - 70) / 260;
  const e = k * k * (3 - 2 * k) * 0.35 + k * 0.65;
  return 191.8 - e * 117.8;
}

interface Tree {
  x: number;
  y: number;
  h: number;
  w: number;
  state: 'burnt' | 'burning' | 'heated' | 'green';
  heat: number; // 0..1 pre-heating
  tiers: { d: string }[];
}

const FOCUS_CHIP: Record<SpreadFocus, string> = {
  wind: 'Külək alovu əyir · közərtilər uçur',
  temperature: 'İsti hava yanacağı qızdırır',
  humidity: 'Quru hava (RH < 25%)',
  vegetation: 'Fasiləsiz sıx yanacaq',
  topography: 'Yoxuşda sürətli konveksiya',
  fmc: 'Quru yanacaq (FMC < 10%)',
};

interface Props {
  focus: SpreadFocus;
  label: string;
}

export const SlopeFireDiagram: React.FC<Props> = ({ focus, label }) => {
  const uid = useId().replace(/:/g, '');
  const id = (n: string) => `${uid}-${n}`;
  const reduced = useReducedMotion();
  const wind = focus === 'wind';
  const slopeFocus = focus === 'topography';
  const dense = focus === 'vegetation';
  const dryFuel = focus === 'fmc';
  const hot = focus === 'temperature';
  const dry = focus === 'humidity';

  // Flames lean further upslope with wind and on the slope
  const lean = wind ? 13 : slopeFocus ? 9 : 6;
  const flameScale = wind || hot || dry || dryFuel ? 1.18 : 1;

  const scene = useMemo(() => {
    const rnd = mulberry32(2024);
    const ground: string[] = [];
    for (let x = 0; x <= W; x += 5) ground.push(`${x},${f1(groundY(x))}`);
    const groundPath = `M0,${H} L${ground.join(' L')} L${W},${H} Z`;
    const surfacePath = `M${ground.join(' L')}`;
    const skyPath = `M0,0 L${ground.join(' L')} L${W},0 Z`;

    const trees: Tree[] = [];
    let x = 14;
    while (x < W - 6) {
      const y = groundY(x) + 1;
      const h = 36 + rnd() * 18;
      const w = 11 + rnd() * 4;
      const d = x - FIRE_X;
      const state: Tree['state'] = d < -16 ? 'burnt' : d < 12 ? 'burning' : d < 100 ? 'heated' : 'green';
      const heat = state === 'heated' ? 1 - (d - 12) / 88 : 0;
      const n = 8;
      const tiers = Array.from({ length: n }, (_, i) => {
        const k = i / (n - 1);
        return { d: tierPath(x, y - h + k * h * 0.8, (2 + w * Math.pow(k, 0.9)), (h / n) * 2.1, rnd) };
      });
      trees.push({ x, y, h, w, state, heat, tiers });
      x += 15 + rnd() * 9;
    }

    const shrubs = Array.from({ length: 26 }, () => {
      const sx = 6 + rnd() * (W - 12);
      const r = 4 + rnd() * 4;
      return { x: sx, d: blobPath(sx, groundY(sx) - r * 0.4, r, r * 0.6, rnd, 16, 0.6) };
    });

    const litter = Array.from({ length: 70 }, () => {
      const lx = rnd() * W;
      return { x: lx, y: groundY(lx) + 1 + rnd() * 2, r: 0.8 + rnd() * 1.3 };
    });

    const cracks: string[] = [];
    for (let i = 0; i < 26; i++) {
      const cx = FIRE_X + 20 + rnd() * 200;
      const cy = groundY(cx) + 4 + rnd() * 8;
      cracks.push(`M${f1(cx)},${f1(cy)} l${f1(3 + rnd() * 4)},${f1(1 + rnd() * 2)} l${f1(2 + rnd() * 3)},${f1(-1 - rnd() * 2)}`);
    }

    // embers flying ahead on the wind (spotting)
    const embers = Array.from({ length: 9 }, (_, i) => {
      const sx = FIRE_X + rnd() * 10;
      const sy = groundY(FIRE_X) - 38 - rnd() * 14;
      const ex = FIRE_X + 70 + rnd() * 110;
      const ey = groundY(ex) - 2;
      const cx = (sx + ex) / 2;
      const cy = Math.min(sy, ey) - 30 - rnd() * 20;
      return { path: `M${f1(sx)},${f1(sy)} Q${f1(cx)},${f1(cy)} ${f1(ex)},${f1(ey)}`, dur: 1.6 + rnd() * 1.2, delay: i * 0.31 };
    });

    return { groundPath, surfacePath, skyPath, trees, shrubs, litter, cracks, embers };
  }, []);

  const fy = groundY(FIRE_X);
  // Convection streams hugging the slope, rising from the fire front
  const convection = [0, 1, 2].map((i) => {
    const sx = FIRE_X + 6 + i * 4;
    const sy = fy - 18 - i * 10;
    const ex = FIRE_X + 120 + i * 22;
    const ey = groundY(ex) - 26 - i * 12;
    return `M${f1(sx)},${f1(sy)} Q${f1((sx + ex) / 2)},${f1(Math.min(sy, ey) - 10 - i * 6)} ${f1(ex)},${f1(ey)}`;
  });

  const foliageFill = (t: Tree) => {
    if (t.state === 'burning') return `url(#${id('burn')})`;
    if (t.state === 'heated') return t.heat > 0.55 ? `url(#${id('scorch')})` : `url(#${id('warm')})`;
    return `url(#${id('needles')})`;
  };

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto rounded-md" role="img" aria-label={label}>
      <defs>
        <linearGradient id={id('sky')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={hot || dry ? '#3b2410' : '#1b2420'} />
          <stop offset="0.6" stopColor={hot || dry ? '#5a3214' : '#2b2a1c'} />
          <stop offset="1" stopColor="#3a2614" />
        </linearGradient>
        <linearGradient id={id('soil')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={dryFuel ? '#5c4428' : '#33402a'} />
          <stop offset="0.25" stopColor="#2a2016" />
          <stop offset="1" stopColor="#140f0a" />
        </linearGradient>
        <linearGradient id={id('needles')} x1="0" y1="0" x2="1" y2="0.3">
          <stop offset="0" stopColor="#3f7a4c" />
          <stop offset="0.5" stopColor="#25563a" />
          <stop offset="1" stopColor="#123222" />
        </linearGradient>
        <linearGradient id={id('warm')} x1="0" y1="0" x2="1" y2="0.3">
          <stop offset="0" stopColor="#6f8a45" />
          <stop offset="1" stopColor="#3a4a24" />
        </linearGradient>
        <linearGradient id={id('scorch')} x1="0" y1="0" x2="1" y2="0.3">
          <stop offset="0" stopColor="#b08a3a" />
          <stop offset="1" stopColor="#5e4520" />
        </linearGradient>
        <linearGradient id={id('burn')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor="#ffb703" />
          <stop offset="0.4" stopColor="#e85d04" />
          <stop offset="1" stopColor="#5a1a06" />
        </linearGradient>
        <linearGradient id={id('flame')} x1="0" y1="1" x2="0" y2="0">
          <stop offset="0" stopColor="#fff3b0" />
          <stop offset="0.3" stopColor="#ffb703" />
          <stop offset="0.7" stopColor="#e85d04" />
          <stop offset="1" stopColor="#9d0208" stopOpacity="0.8" />
        </linearGradient>
        <radialGradient id={id('glow')}>
          <stop offset="0" stopColor="#ff7b00" stopOpacity="0.6" />
          <stop offset="1" stopColor="#ff7b00" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={id('sun')}>
          <stop offset="0" stopColor="#fff1c1" />
          <stop offset="0.35" stopColor="#ffd166" stopOpacity="0.9" />
          <stop offset="1" stopColor="#ffb703" stopOpacity="0" />
        </radialGradient>
        <clipPath id={id('above')}>
          <path d={scene.skyPath} />
        </clipPath>
        <linearGradient id={id('char')} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#0e0b09" stopOpacity="0.7" />
          <stop offset={`${((FIRE_X - 30) / W).toFixed(3)}`} stopColor="#0e0b09" stopOpacity="0.6" />
          <stop offset={`${((FIRE_X + 6) / W).toFixed(3)}`} stopColor="#0e0b09" stopOpacity="0" />
        </linearGradient>
        <filter id={id('blur')} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="4" />
        </filter>
        <style>{`
          .flk { transform-box: fill-box; transform-origin: 50% 100%; animation: sfflk 0.65s ease-in-out infinite alternate; }
          .flow { stroke-dasharray: 5 7; animation: sfflow 1.1s linear infinite; }
          .rise { animation: sfrise 5s ease-in-out infinite; }
          .shim { animation: sfshim 1.6s ease-in-out infinite alternate; }
          @keyframes sfflk { 0% { transform: scale(1, 0.86) skewX(-4deg); } 100% { transform: scale(0.94, 1.1) skewX(4deg); } }
          @keyframes sfflow { to { stroke-dashoffset: -24; } }
          @keyframes sfrise { 0% { transform: translate(0, 6px); opacity: 0.0; } 30% { opacity: 0.55; } 100% { transform: translate(18px, -22px); opacity: 0; } }
          @keyframes sfshim { 0% { transform: translateY(0); opacity: 0.25; } 100% { transform: translateY(-3px); opacity: 0.6; } }
          @media (prefers-reduced-motion: reduce) { .flk, .flow, .rise, .shim { animation: none; } }
        `}</style>
      </defs>

      {/* Sky & distant smoky ridge */}
      <rect x="0" y="0" width={W} height={H} fill={`url(#${id('sky')})`} />
      {hot && (
        <g>
          <circle cx="120" cy="38" r="34" fill={`url(#${id('sun')})`} />
          <circle cx="120" cy="38" r="9" fill="#fff1c1" />
        </g>
      )}
      <path
        d="M0,120 C40,104 70,110 110,96 C150,82 190,92 230,70 C270,50 320,62 360,44 L400,40 L400,220 L0,220 Z"
        fill="#1f2a22"
        opacity="0.55"
      />

      {/* Heat glow ahead of the fire (radiation + convection pre-heating) */}
      <ellipse
        cx={FIRE_X + 50}
        cy={fy - 30}
        rx={slopeFocus || wind ? 110 : 80}
        ry="46"
        fill={`url(#${id('glow')})`}
        opacity={slopeFocus || wind ? 0.9 : 0.6}
      />

      {/* Ground */}
      <path d={scene.groundPath} fill={`url(#${id('soil')})`} />
      {/* burnt ground behind the front (fades out at the fire line) */}
      <path d={scene.groundPath} fill={`url(#${id('char')})`} />
      <path d={scene.surfacePath} fill="none" stroke={dryFuel ? '#a07a3e' : '#4c6b38'} strokeWidth="1.6" />
      {scene.litter.map((l, i) => (
        <ellipse
          key={i}
          cx={l.x}
          cy={l.y}
          rx={l.r * 1.6}
          ry={l.r * 0.6}
          fill={l.x < FIRE_X - 8 ? '#2a2320' : dryFuel ? '#b08040' : '#6b4a2b'}
        />
      ))}
      {dryFuel && (
        <g stroke="#1c140c" strokeWidth="0.8" fill="none" opacity="0.8">
          {scene.cracks.map((d, i) => (
            <path key={i} d={d} />
          ))}
        </g>
      )}

      {/* Undergrowth (denser when vegetation is in focus) */}
      {scene.shrubs.slice(0, dense ? 26 : 11).map((s, i) => (
        <path
          key={i}
          d={s.d}
          fill={s.x < FIRE_X - 10 ? '#1d1714' : s.x < FIRE_X + 14 ? '#b8460f' : dense ? '#3d6b34' : '#2c5530'}
        />
      ))}

      {/* Trees */}
      {scene.trees.map((t) => (
        <g key={t.x}>
          {t.state === 'burnt' ? (
            <g stroke="#120d0b" strokeLinecap="round" fill="none">
              <path d={`M${f1(t.x)},${f1(t.y)} L${f1(t.x)},${f1(t.y - t.h * 0.85)}`} strokeWidth="2.6" />
              {[0.35, 0.5, 0.65].map((k) => (
                <path
                  key={k}
                  d={`M${f1(t.x)},${f1(t.y - t.h * k)} l${f1(t.w * 0.6)},${f1(t.h * 0.06)} M${f1(t.x)},${f1(t.y - t.h * (k + 0.07))} l${f1(-t.w * 0.55)},${f1(t.h * 0.05)}`}
                  strokeWidth="1"
                />
              ))}
            </g>
          ) : (
            <>
              <rect x={t.x - 1.4} y={t.y - t.h * 0.3} width="2.8" height={t.h * 0.3} fill="#4a3426" />
              {t.tiers.map((tier, i) => (
                <path key={i} d={tier.d} fill={foliageFill(t)} />
              ))}
              {t.state === 'heated' && t.heat > 0.3 && (
                <path
                  d={`M${f1(t.x - 4)},${f1(t.y - t.h - 3)} q3,-5 0,-9 M${f1(t.x + 3)},${f1(t.y - t.h - 1)} q3,-5 0,-9`}
                  stroke="#d9c7a0"
                  strokeWidth="1"
                  fill="none"
                  className="shim"
                />
              )}
            </>
          )}
        </g>
      ))}

      {/* Fire front: flames leaning upslope */}
      <ellipse cx={FIRE_X} cy={fy - 8} rx="40" ry="26" fill={`url(#${id('glow')})`} />
      <g clipPath={`url(#${id('above')})`}>
      {Array.from({ length: 9 }, (_, i) => {
        const x = FIRE_X - 26 + i * 6.5;
        const base = groundY(x) + 7;
        const h = (14 + ((i * 7) % 5) * 4 + (i > 2 && i < 7 ? 14 : 0)) * flameScale;
        return (
          <path
            key={i}
            d={flamePath(x, base, 8 + (i % 3) * 2, h, lean * (h / 30))}
            fill={`url(#${id('flame')})`}
            className="flk"
            style={{ animationDelay: `${((i * 0.19) % 0.65).toFixed(2)}s` }}
          />
        );
      })}
      </g>

      {/* Smoke column bending downwind / upslope */}
      {[0, 1, 2, 3].map((i) => (
        <circle
          key={i}
          cx={FIRE_X + 10 + i * (wind ? 16 : 9)}
          cy={fy - 58 - i * 20}
          r={14 + i * 6}
          fill="#5d5a55"
          opacity="0.6"
          filter={`url(#${id('blur')})`}
          className="rise"
          style={{ animationDelay: `${i * 1.2}s` }}
        />
      ))}

      {/* Convection streams pre-heating the upslope fuel */}
      <g fill="none" stroke="#faa307" strokeWidth={slopeFocus ? 2.2 : 1.6} opacity={slopeFocus ? 1 : 0.75}>
        {convection.map((d, i) => (
          <path key={i} d={d} className="flow" style={{ animationDelay: `${i * 0.2}s` }} />
        ))}
      </g>
      <text x={FIRE_X + 48} y={fy - 84} fill="#faa307" fontSize="9" fontFamily="monospace">
        KONVEKSİYA ↗
      </text>

      {/* Wind: streamlines + embers carried ahead (spotting) */}
      <g stroke="#7fd1a4" strokeWidth={wind ? 1.6 : 1.1} fill="none" opacity={wind ? 0.95 : 0.55}>
        {(wind ? [58, 82, 104, 126] : [70]).map((y, i) => (
          <path
            key={y}
            d={`M8,${y} q30,-6 60,0 t60,0`}
            className="flow"
            style={{ animationDelay: `${i * 0.15}s` }}
          />
        ))}
      </g>
      <text x="10" y={wind ? 50 : 62} fill="#7fd1a4" fontSize="9" fontFamily="monospace">
        KÜLƏK →
      </text>
      {wind && (
        <g>
          {scene.embers.map((e, i) =>
            reduced ? (
              <circle key={i} cx={FIRE_X + 80 + i * 10} cy={groundY(FIRE_X + 80 + i * 10) - 30 - (i % 3) * 8} r="1.6" fill="#ffb347" />
            ) : (
              <circle key={i} r="1.7" fill="#ffcf70">
                <animateMotion dur={`${e.dur}s`} begin={`${e.delay}s`} repeatCount="indefinite" path={e.path} />
              </circle>
            )
          )}
          {/* a new spot fire started by an ember */}
          {[0, 1].map((i) => {
            const x = FIRE_X + 150 + i * 6;
            return (
              <path
                key={i}
                d={flamePath(x, groundY(x) + 5, 6, 14 + i * 3, 3)}
                clipPath={`url(#${id('above')})`}
                fill={`url(#${id('flame')})`}
                className="flk"
                style={{ animationDelay: `${i * 0.2}s` }}
              />
            );
          })}
          <text x={FIRE_X + 136} y={groundY(FIRE_X + 150) + 16} fill="#ffcf70" fontSize="8" fontFamily="monospace">
            yeni ocaq
          </text>
        </g>
      )}

      {/* Heat haze over the ground when it's hot / dry */}
      {(hot || dry) && (
        <g stroke="#f0d9a8" strokeWidth="0.9" fill="none" opacity="0.5">
          {[90, 150, 220, 290, 350].map((x, i) => (
            <path
              key={x}
              d={`M${x},${f1(groundY(x) - 10)} q3,-4 0,-8 q-3,-4 0,-8`}
              className="shim"
              style={{ animationDelay: `${i * 0.3}s` }}
            />
          ))}
        </g>
      )}

      {/* Slope angle marker */}
      {slopeFocus && (
        <g>
          <path d={`M70,${f1(groundY(70))} L130,${f1(groundY(70))}`} stroke="#cbd5e1" strokeWidth="0.8" strokeDasharray="3 3" />
          <path d={`M112,${f1(groundY(70))} A42,42 0 0 0 108,${f1(groundY(108) + 2)}`} stroke="#cbd5e1" strokeWidth="1" fill="none" />
          <text x="116" y={f1(groundY(70) - 5)} fill="#e2e8f0" fontSize="9" fontFamily="monospace">
            ~25°
          </text>
        </g>
      )}

      {/* Humidity gauge */}
      {dry && (
        <g transform="translate(10,8)">
          <rect width="46" height="40" rx="4" fill="rgba(10,16,12,0.75)" stroke="#60a5fa" strokeWidth="0.8" />
          <path d="M23,8 C17,16 15,20 15,23 a8,8 0 0 0 16,0 C31,20 29,16 23,8 Z" fill="none" stroke="#60a5fa" strokeWidth="1.2" />
          <path d="M16,25 a8,8 0 0 0 14,0 Z" fill="#60a5fa" opacity="0.6" />
          <text x="23" y="38" fill="#93c5fd" fontSize="7.5" fontFamily="monospace" textAnchor="middle">
            RH 18%
          </text>
        </g>
      )}
      {hot && (
        <g transform="translate(10,8)">
          <rect width="46" height="40" rx="4" fill="rgba(10,16,12,0.75)" stroke="#f97316" strokeWidth="0.8" />
          <rect x="20.5" y="7" width="5" height="20" rx="2.5" fill="none" stroke="#fdba74" strokeWidth="1" />
          <rect x="21.8" y="12" width="2.4" height="15" fill="#f97316" />
          <circle cx="23" cy="28" r="4" fill="#f97316" />
          <text x="23" y="38.5" fill="#fdba74" fontSize="7.5" fontFamily="monospace" textAnchor="middle">
            38°C
          </text>
        </g>
      )}

      {/* Labels */}
      <text x="8" y={H - 8} fill="#94a3b8" fontSize="9" fontFamily="monospace">
        Aşağı (yanıb qurtarıb)
      </text>
      <text x={W - 8} y="22" fill="#cbd5e1" fontSize="9" fontFamily="monospace" textAnchor="end">
        Yuxarı: qızmış yanacaq ↓
      </text>
      <g transform={`translate(${W / 2},${H - 22})`}>
        <rect x="-92" y="-10" width="184" height="16" rx="8" fill="rgba(10,16,12,0.78)" stroke="#e85d04" strokeWidth="0.7" />
        <text x="0" y="1.5" fill="#fed7aa" fontSize="8.5" fontFamily="monospace" textAnchor="middle">
          {FOCUS_CHIP[focus]}
        </text>
      </g>
    </svg>
  );
};
