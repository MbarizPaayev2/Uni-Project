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

/** Hillside profile: steeper (~35 deg) in topography mode, gentler otherwise. */
function groundY(x: number, steep: boolean): number {
  const valleyY = steep ? 200 : 186;
  const ridgeY = steep ? 48 : 110;
  if (x < 70) return valleyY - x * 0.05;
  if (x > 330) return ridgeY - (x - 330) * 0.03;
  const k = (x - 70) / 260;
  const e = k * k * (3 - 2 * k) * 0.35 + k * 0.65;
  return valleyY - 3.5 - e * (valleyY - 3.5 - ridgeY);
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
  const fireX = slopeFocus ? 192 : dryFuel ? 152 : FIRE_X;

  // Flames lean further upslope with wind and on the steep slope
  const lean = wind ? 19 : slopeFocus ? 11 : dryFuel ? 8 : 5;
  const flameScale = dense ? 1.48 : wind || hot || dry || dryFuel ? 1.2 : 1;

  const scene = useMemo(() => {
    const rnd = mulberry32(2024);
    const ground: string[] = [];
    for (let x = 0; x <= W; x += 5) ground.push(`${x},${f1(groundY(x, slopeFocus))}`);
    const groundPath = `M0,${H} L${ground.join(' L')} L${W},${H} Z`;
    const surfacePath = `M${ground.join(' L')}`;
    const skyPath = `M0,0 L${ground.join(' L')} L${W},0 Z`;

    const trees: Tree[] = [];
    let x = dense ? 9 : 14;
    while (x < W - 6) {
      const y = groundY(x, slopeFocus) + 1;
      const h = (dense ? 40 : 34) + rnd() * (dense ? 22 : 16);
      const w = (dense ? 12.5 : 10.5) + rnd() * 4;
      const d = x - fireX;
      const heatReach = hot ? 145 : dry ? 120 : 96;
      const state: Tree['state'] =
        d < -16 ? 'burnt' : d < (dense ? 20 : 12) ? 'burning' : d < heatReach ? 'heated' : 'green';
      const heat = state === 'heated' ? 1 - (d - (dense ? 20 : 12)) / Math.max(20, heatReach - 12) : 0;
      const n = dense ? 10 : 8;
      const tiers = Array.from({ length: n }, (_, i) => {
        const k = i / (n - 1);
        return { d: tierPath(x, y - h + k * h * 0.82, 2 + w * Math.pow(k, 0.9), (h / n) * 2.15, rnd) };
      });
      trees.push({ x, y, h, w, state, heat, tiers });
      x += (dense ? 8.5 : 16) + rnd() * (dense ? 4.5 : 8.5);
    }

    const shrubs = Array.from({ length: dense ? 40 : 22 }, () => {
      const sx = 6 + rnd() * (W - 12);
      const r = (dense ? 5.2 : 3.8) + rnd() * 4;
      return { x: sx, d: blobPath(sx, groundY(sx, slopeFocus) - r * 0.4, r, r * 0.65, rnd, 16, 0.6) };
    });

    const litter = Array.from({ length: dryFuel ? 110 : 65 }, () => {
      const lx = rnd() * W;
      return { x: lx, y: groundY(lx, slopeFocus) + 1 + rnd() * 2.2, r: 0.9 + rnd() * (dryFuel ? 1.8 : 1.2) };
    });

    const cracks: string[] = [];
    for (let i = 0; i < 34; i++) {
      const cx = fireX + 10 + rnd() * 215;
      const cy = groundY(cx, slopeFocus) + 4 + rnd() * 9;
      cracks.push(`M${f1(cx)},${f1(cy)} l${f1(3 + rnd() * 5)},${f1(1 + rnd() * 2)} l${f1(2 + rnd() * 3)},${f1(-1 - rnd() * 2)}`);
    }

    // Dry grass tufts emphasizing FMC dry fine fuels
    const dryTufts = Array.from({ length: 24 }, (_, i) => {
      const tx = fireX + 26 + i * 9.2 + (rnd() - 0.5) * 4;
      const ty = groundY(tx, slopeFocus) + 1;
      return `M${f1(tx)},${f1(ty)} l-2.5,-6 M${f1(tx)},${f1(ty)} l0,-7.5 M${f1(tx)},${f1(ty)} l2.5,-5.5`;
    });

    // embers flying ahead on the wind (spotting)
    const embers = Array.from({ length: 11 }, (_, i) => {
      const sx = fireX + rnd() * 10;
      const sy = groundY(fireX, slopeFocus) - 36 - rnd() * 14;
      const ex = fireX + 70 + rnd() * 115;
      const ey = groundY(ex, slopeFocus) - 2;
      const cx = (sx + ex) / 2;
      const cy = Math.min(sy, ey) - 32 - rnd() * 22;
      return { path: `M${f1(sx)},${f1(sy)} Q${f1(cx)},${f1(cy)} ${f1(ex)},${f1(ey)}`, dur: 1.45 + rnd() * 1.1, delay: i * 0.27 };
    });

    return { groundPath, surfacePath, skyPath, trees, shrubs, litter, cracks, dryTufts, embers };
  }, [slopeFocus, dense, dryFuel, hot, dry, fireX]);

  const fy = groundY(fireX, slopeFocus);
  // Convection streams hugging the slope, rising from the fire front
  const convection = [0, 1, 2].map((i) => {
    const sx = fireX + 6 + i * 4;
    const sy = fy - 18 - i * 10;
    const ex = Math.min(W - 14, fireX + 120 + i * 22);
    const ey = groundY(ex, slopeFocus) - 26 - i * 12;
    return `M${f1(sx)},${f1(sy)} Q${f1((sx + ex) / 2)},${f1(Math.min(sy, ey) - 10 - i * 6)} ${f1(ex)},${f1(ey)}`;
  });

  const foliageFill = (t: Tree) => {
    if (t.state === 'burning') return `url(#${id('burn')})`;
    if (t.state === 'heated') return t.heat > 0.45 ? `url(#${id('scorch')})` : `url(#${id('warm')})`;
    if (dryFuel || dry) return `url(#${id('dryNeedles')})`;
    return `url(#${id('needles')})`;
  };

  return (
    <svg viewBox={`0 0 ${W} ${H}`} className="w-full h-auto rounded-md" role="img" aria-label={label}>
      <defs>
        <linearGradient id={id('sky')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={hot ? '#4c1f0c' : dry ? '#36291a' : dryFuel ? '#2f2414' : '#18231e'} />
          <stop offset="0.6" stopColor={hot ? '#7c3214' : dry ? '#563c1f' : dryFuel ? '#4a3619' : '#28291b'} />
          <stop offset="1" stopColor="#3a2614" />
        </linearGradient>
        <linearGradient id={id('soil')} x1="0" y1="0" x2="0" y2="1">
          <stop offset="0" stopColor={dryFuel ? '#735329' : dry ? '#4b4528' : '#33402a'} />
          <stop offset="0.25" stopColor="#2a2016" />
          <stop offset="1" stopColor="#140f0a" />
        </linearGradient>
        <linearGradient id={id('needles')} x1="0" y1="0" x2="1" y2="0.3">
          <stop offset="0" stopColor="#3f7a4c" />
          <stop offset="0.5" stopColor="#25563a" />
          <stop offset="1" stopColor="#123222" />
        </linearGradient>
        <linearGradient id={id('dryNeedles')} x1="0" y1="0" x2="1" y2="0.3">
          <stop offset="0" stopColor="#857a3f" />
          <stop offset="0.55" stopColor="#5e572c" />
          <stop offset="1" stopColor="#333219" />
        </linearGradient>
        <linearGradient id={id('warm')} x1="0" y1="0" x2="1" y2="0.3">
          <stop offset="0" stopColor="#8b9444" />
          <stop offset="1" stopColor="#464d21" />
        </linearGradient>
        <linearGradient id={id('scorch')} x1="0" y1="0" x2="1" y2="0.3">
          <stop offset="0" stopColor="#d99a38" />
          <stop offset="1" stopColor="#704a1b" />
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
          <stop offset="1" stopColor="#9d0208" stopOpacity="0.82" />
        </linearGradient>
        <radialGradient id={id('glow')}>
          <stop offset="0" stopColor="#ff7b00" stopOpacity="0.65" />
          <stop offset="1" stopColor="#ff7b00" stopOpacity="0" />
        </radialGradient>
        <radialGradient id={id('sun')}>
          <stop offset="0" stopColor="#fff7d6" />
          <stop offset="0.35" stopColor="#ffd166" stopOpacity="0.92" />
          <stop offset="1" stopColor="#ffb703" stopOpacity="0" />
        </radialGradient>
        <clipPath id={id('above')}>
          <path d={scene.skyPath} />
        </clipPath>
        <linearGradient id={id('char')} x1="0" y1="0" x2="1" y2="0">
          <stop offset="0" stopColor="#0e0b09" stopOpacity="0.74" />
          <stop offset={`${((fireX - 28) / W).toFixed(3)}`} stopColor="#0e0b09" stopOpacity="0.62" />
          <stop offset={`${((fireX + 6) / W).toFixed(3)}`} stopColor="#0e0b09" stopOpacity="0" />
        </linearGradient>
        <filter id={id('blur')} x="-50%" y="-50%" width="200%" height="200%">
          <feGaussianBlur stdDeviation="4" />
        </filter>
        <style>{`
          .flk { transform-box: fill-box; transform-origin: 50% 100%; animation: sfflk 0.65s ease-in-out infinite alternate; }
          .flow { stroke-dasharray: 5 7; animation: sfflow 1.1s linear infinite; }
          .rise { animation: sfrise 5s ease-in-out infinite; }
          .shim { animation: sfshim 1.6s ease-in-out infinite alternate; }
          .evap { stroke-dasharray: 4 5; animation: sfevap 1.8s linear infinite; }
          @keyframes sfflk { 0% { transform: scale(1, 0.86) skewX(-4deg); } 100% { transform: scale(0.94, 1.1) skewX(4deg); } }
          @keyframes sfflow { to { stroke-dashoffset: -24; } }
          @keyframes sfrise { 0% { transform: translate(0, 6px); opacity: 0.0; } 30% { opacity: 0.55; } 100% { transform: translate(18px, -22px); opacity: 0; } }
          @keyframes sfshim { 0% { transform: translateY(0); opacity: 0.25; } 100% { transform: translateY(-4px); opacity: 0.72; } }
          @keyframes sfevap { 0% { stroke-dashoffset: 0; opacity: 0.35; } 100% { stroke-dashoffset: 18; opacity: 0.85; } }
          @media (prefers-reduced-motion: reduce) { .flk, .flow, .rise, .shim, .evap { animation: none; } }
        `}</style>
      </defs>

      {/* Sky & distant smoky ridge */}
      <rect x="0" y="0" width={W} height={H} fill={`url(#${id('sky')})`} />
      {hot && (
        <g>
          <circle cx="118" cy="36" r="46" fill={`url(#${id('sun')})`} />
          <circle cx="118" cy="36" r="11" fill="#fff7d6" />
          {[0, 1, 2, 3, 4].map((i) => (
            <line
              key={i}
              x1={118 + (i - 2) * 14}
              y1="52"
              x2={140 + (i - 2) * 34}
              y2={groundY(140 + (i - 2) * 34, slopeFocus) - 4}
              stroke="#ffd166"
              strokeWidth="0.9"
              strokeDasharray="4 6"
              opacity="0.34"
            />
          ))}
        </g>
      )}
      <path
        d={
          slopeFocus
            ? 'M0,140 C40,126 70,120 110,104 C160,82 220,66 280,44 C330,28 365,24 400,20 L400,220 L0,220 Z'
            : 'M0,124 C45,112 90,115 140,104 C190,94 250,96 310,82 C350,74 375,70 400,66 L400,220 L0,220 Z'
        }
        fill="#1f2a22"
        opacity="0.55"
      />

      {/* Heat glow ahead of the fire */}
      <ellipse
        cx={fireX + 54}
        cy={fy - 30}
        rx={slopeFocus || wind || hot ? 118 : 80}
        ry={hot ? 54 : 46}
        fill={`url(#${id('glow')})`}
        opacity={slopeFocus || wind || hot ? 0.92 : 0.58}
      />

      {/* Ground */}
      <path d={scene.groundPath} fill={`url(#${id('soil')})`} />
      <path d={scene.groundPath} fill={`url(#${id('char')})`} />
      <path
        d={scene.surfacePath}
        fill="none"
        stroke={dryFuel ? '#c28b42' : dry ? '#7c7542' : '#4c6b38'}
        strokeWidth="1.8"
      />
      {scene.litter.map((l, i) => (
        <ellipse
          key={i}
          cx={l.x}
          cy={l.y}
          rx={l.r * 1.6}
          ry={l.r * 0.6}
          fill={l.x < fireX - 8 ? '#2a2320' : dryFuel ? '#c99346' : '#6b4a2b'}
        />
      ))}
      {dryFuel && (
        <g>
          <g stroke="#1c140c" strokeWidth="1" fill="none" opacity="0.9">
            {scene.cracks.map((d, i) => (
              <path key={i} d={d} />
            ))}
          </g>
          <g stroke="#d49f4e" strokeWidth="1.1" fill="none" opacity="0.88">
            {scene.dryTufts.map((d, i) => (
              <path key={i} d={d} />
            ))}
          </g>
        </g>
      )}

      {/* Undergrowth + ladder fuels */}
      {scene.shrubs.map((s, i) => (
        <path
          key={i}
          d={s.d}
          fill={
            s.x < fireX - 10
              ? '#1d1714'
              : s.x < fireX + 16
              ? '#d6510f'
              : dryFuel
              ? '#8a6932'
              : dense
              ? '#3f7334'
              : '#2c5530'
          }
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
              {dense && (
                <path
                  d={`M${f1(t.x - 5)},${f1(t.y - 4)} L${f1(t.x + 5)},${f1(t.y - 11)} M${f1(t.x + 4)},${f1(t.y - 5)} L${f1(t.x - 4)},${f1(t.y - 12)}`}
                  stroke="#5b3d28"
                  strokeWidth="1.2"
                />
              )}
              {t.tiers.map((tier, i) => (
                <path key={i} d={tier.d} fill={foliageFill(t)} />
              ))}
              {t.state === 'heated' && (hot || t.heat > 0.3) && (
                <path
                  d={`M${f1(t.x - 4)},${f1(t.y - t.h - 3)} q3,-5 0,-9 M${f1(t.x + 3)},${f1(t.y - t.h - 1)} q3,-5 0,-9`}
                  stroke={hot ? '#facc15' : '#d9c7a0'}
                  strokeWidth="1"
                  fill="none"
                  className="shim"
                />
              )}
            </>
          )}
        </g>
      ))}

      {/* Fire front */}
      <ellipse cx={fireX} cy={fy - 8} rx={dryFuel ? 52 : 40} ry={dense ? 34 : 26} fill={`url(#${id('glow')})`} />
      <g clipPath={`url(#${id('above')})`}>
        {Array.from({ length: dryFuel ? 13 : 9 }, (_, i) => {
          const x = fireX - (dryFuel ? 32 : 26) + i * (dryFuel ? 6.2 : 6.5);
          const base = groundY(x, slopeFocus) + 7;
          const h = (14 + ((i * 7) % 5) * 4 + (i > 2 && i < 7 ? 15 : 0)) * flameScale;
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

      {/* Smoke column */}
      {[0, 1, 2, 3].map((i) => (
        <circle
          key={i}
          cx={fireX + 10 + i * (wind ? 18 : 8)}
          cy={fy - (dense ? 68 : 56) - i * 19}
          r={14 + i * (dense ? 7 : 5.5)}
          fill="#5d5a55"
          opacity={dense ? 0.7 : 0.56}
          filter={`url(#${id('blur')})`}
          className="rise"
          style={{ animationDelay: `${i * 1.2}s` }}
        />
      ))}

      {/* Convection streams: focal on topography, subtle on wind/temperature/dense */}
      {(slopeFocus || wind || hot || dense) && (
        <g fill="none" stroke="#faa307" strokeWidth={slopeFocus ? 2.4 : 1.3} opacity={slopeFocus ? 1 : 0.5}>
          {convection.map((d, i) => (
            <path key={i} d={d} className="flow" style={{ animationDelay: `${i * 0.2}s` }} />
          ))}
        </g>
      )}
      {slopeFocus && (
        <text x={Math.min(W - 95, fireX + 44)} y={Math.max(22, fy - 76)} fill="#faa307" fontSize="9.5" fontFamily="monospace" fontWeight="bold">
          KONVEKSİYA ↗
        </text>
      )}

      {/* Wind mode: streamlines + spotting embers + secondary spot fire */}
      {wind && (
        <g>
          <g stroke="#7fd1a4" strokeWidth="1.7" fill="none" opacity="0.95">
            {[52, 74, 96, 118].map((y, i) => (
              <path
                key={y}
                d={`M8,${y} q30,-6 60,0 t64,0`}
                className="flow"
                style={{ animationDelay: `${i * 0.15}s` }}
              />
            ))}
          </g>
          <text x="10" y="42" fill="#7fd1a4" fontSize="9.5" fontFamily="monospace" fontWeight="bold">
            KÜLƏK → 35 km/s
          </text>
          {scene.embers.map((e, i) =>
            reduced ? (
              <circle key={i} cx={fireX + 80 + i * 10} cy={groundY(fireX + 80 + i * 10, slopeFocus) - 30 - (i % 3) * 8} r="1.7" fill="#ffb347" />
            ) : (
              <circle key={i} r="1.8" fill="#ffcf70">
                <animateMotion dur={`${e.dur}s`} begin={`${e.delay}s`} repeatCount="indefinite" path={e.path} />
              </circle>
            )
          )}
          {[0, 1, 2].map((i) => {
            const x = fireX + 148 + i * 5.5;
            return (
              <path
                key={i}
                d={flamePath(x, groundY(x, slopeFocus) + 5, 6.5, 16 + i * 3, 4)}
                clipPath={`url(#${id('above')})`}
                fill={`url(#${id('flame')})`}
                className="flk"
                style={{ animationDelay: `${i * 0.2}s` }}
              />
            );
          })}
          <text x={fireX + 132} y={groundY(fireX + 150, slopeFocus) + 17} fill="#ffcf70" fontSize="8.5" fontFamily="monospace">
            yeni ocaq (spotting)
          </text>
        </g>
      )}

      {/* Temperature focus: midday sun heat shimmer across the unburned forest */}
      {hot && (
        <g>
          <g stroke="#fde68a" strokeWidth="1.15" fill="none" opacity="0.72">
            {[75, 125, 200, 250, 300, 345].map((x, i) => (
              <path
                key={x}
                d={`M${x},${f1(groundY(x, slopeFocus) - 10)} q4,-6 0,-12 q-4,-6 0,-12 q4,-6 0,-12`}
                className="shim"
                style={{ animationDelay: `${i * 0.24}s` }}
              />
            ))}
          </g>
          <text x={fireX + 68} y={fy - 70} fill="#fdba74" fontSize="9" fontFamily="monospace" fontWeight="bold">
            RADİATİV QIZMA
          </text>
        </g>
      )}

      {/* Humidity focus: dry air extracting moisture from foliage & litter */}
      {dry && (
        <g>
          <g stroke="#7dd3fc" strokeWidth="1.15" fill="none" opacity="0.82">
            {[205, 240, 275, 310, 345].map((x) => {
              const gy = groundY(x, slopeFocus) - 18;
              return (
                <g key={x}>
                  <path d={`M${x},${f1(gy)} L${x},${f1(gy - 34)}`} className="evap" />
                  <path d={`M${x - 3},${f1(gy - 30)} L${x},${f1(gy - 35)} L${x + 3},${f1(gy - 30)}`} />
                </g>
              );
            })}
          </g>
          <text x="276" y="64" fill="#93c5fd" fontSize="9" fontFamily="monospace" fontWeight="bold" textAnchor="middle">
            NƏM İTKİSİ ↑ (BUXARLANMA)
          </text>
        </g>
      )}

      {/* Vegetation focus: Crown Fire + Ladder Fuel callouts */}
      {dense && (
        <g>
          <text x={fireX + 18} y={fy - 86} fill="#fca5a5" fontSize="9" fontFamily="monospace" fontWeight="bold">
            TAC YANĞINI ↑
          </text>
          <text x={fireX + 54} y={groundY(fireX + 54, slopeFocus) + 18} fill="#fdba74" fontSize="8" fontFamily="monospace">
            nərdivanvari kollar
          </text>
        </g>
      )}

      {/* Slope angle marker (~35 deg on steep hillside) */}
      {slopeFocus && (
        <g>
          <path d={`M70,${f1(groundY(70, true))} L150,${f1(groundY(70, true))}`} stroke="#cbd5e1" strokeWidth="1" strokeDasharray="3 3" />
          <path d={`M126,${f1(groundY(70, true))} A56,56 0 0 0 116,${f1(groundY(116, true) + 3)}`} stroke="#facc15" strokeWidth="1.4" fill="none" />
          <text x="132" y={f1(groundY(70, true) - 8)} fill="#fef08a" fontSize="10" fontFamily="monospace" fontWeight="bold">
            ~35° yamac
          </text>
        </g>
      )}

      {/* FMC dry litter callout */}
      {dryFuel && (
        <g>
          <g transform="translate(10,8)">
            <rect width="64" height="24" rx="4" fill="rgba(10,16,12,0.8)" stroke="#f59e0b" strokeWidth="0.9" />
            <text x="32" y="15.5" fill="#fcd34d" fontSize="8.5" fontFamily="monospace" textAnchor="middle" fontWeight="bold">
              FMC &lt; 10%
            </text>
          </g>
          <text x={fireX + 95} y={groundY(fireX + 95, slopeFocus) - 48} fill="#fcd34d" fontSize="8.5" fontFamily="monospace" fontWeight="bold">
            QURU XƏZƏL · SÜRƏTLİ ALIŞMA
          </text>
        </g>
      )}

      {/* Humidity gauge */}
      {dry && (
        <g transform="translate(10,8)">
          <rect width="46" height="40" rx="4" fill="rgba(10,16,12,0.8)" stroke="#60a5fa" strokeWidth="0.9" />
          <path d="M23,8 C17,16 15,20 15,23 a8,8 0 0 0 16,0 C31,20 29,16 23,8 Z" fill="none" stroke="#60a5fa" strokeWidth="1.2" />
          <path d="M16,25 a8,8 0 0 0 14,0 Z" fill="#60a5fa" opacity="0.6" />
          <text x="23" y="38" fill="#93c5fd" fontSize="7.5" fontFamily="monospace" textAnchor="middle" fontWeight="bold">
            RH 18%
          </text>
        </g>
      )}
      {hot && (
        <g transform="translate(10,8)">
          <rect width="46" height="40" rx="4" fill="rgba(10,16,12,0.8)" stroke="#f97316" strokeWidth="0.9" />
          <rect x="20.5" y="7" width="5" height="20" rx="2.5" fill="none" stroke="#fdba74" strokeWidth="1" />
          <rect x="21.8" y="12" width="2.4" height="15" fill="#f97316" />
          <circle cx="23" cy="28" r="4" fill="#f97316" />
          <text x="23" y="38.5" fill="#fdba74" fontSize="7.5" fontFamily="monospace" textAnchor="middle" fontWeight="bold">
            38°C
          </text>
        </g>
      )}

      {/* Labels */}
      <text x="8" y={H - 8} fill="#94a3b8" fontSize="9" fontFamily="monospace">
        Aşağı (yanıb qurtarıb)
      </text>
      <text x={W - 8} y="18" fill="#cbd5e1" fontSize="8.5" fontFamily="monospace" textAnchor="end">
        Yuxarı: qızmış yanacaq ↓
      </text>
      <g transform={`translate(${W / 2},${H - 22})`}>
        <rect x="-118" y="-10" width="236" height="17" rx="8.5" fill="rgba(10,16,12,0.82)" stroke="#e85d04" strokeWidth="0.8" />
        <text x="0" y="1.5" fill="#fed7aa" fontSize="8.5" fontFamily="monospace" textAnchor="middle">
          {FOCUS_CHIP[focus]}
        </text>
      </g>
    </svg>
  );
};
