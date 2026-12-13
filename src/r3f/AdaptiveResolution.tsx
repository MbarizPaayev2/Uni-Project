'use client';

// ============================================================
// Keeps the picture moving on any computer. When frames take too long the
// scene is drawn with fewer pixels (the browser scales it up), and when there
// is time to spare it goes back towards full sharpness.
// ============================================================

import { useEffect, useRef } from 'react';
import { useFrame, useThree } from '@react-three/fiber';
import { useForestInitStore } from '@/store/forestInitStore';

const WINDOW_MS = 900;
const SLOW_FPS = 50;
const SMOOTH_FPS = 57;
const MIN_SCALE = 0.55;
/** Frames longer than this are loading or a hidden tab, not drawing speed. */
const HICCUP_MS = 260;

export function AdaptiveResolution({ maxDpr }: { maxDpr: number }) {
  const gl = useThree((s) => s.gl);
  const setDpr = useThree((s) => s.setDpr);
  const run = useRef({
    scale: 1,
    frames: 0,
    ms: 0,
    last: 0,
    warm: 0,
    good: 0,
    /** Smooth windows needed before trying a sharper picture; grows when that turns out too heavy. */
    patience: 5,
    raisedAt: 0,
    fpsBefore: 0,
    useless: 0,
    tick: 0,
    halfShadows: false,
  });

  useEffect(() => {
    run.current.scale = 1;
    return () => {
      gl.shadowMap.autoUpdate = true;
    };
  }, [gl, maxDpr]);

  useFrame(() => {
    const r = run.current;
    const now = performance.now();
    const dt = now - r.last;
    r.last = now;
    r.tick++;
    if (r.halfShadows) {
      gl.shadowMap.autoUpdate = false;
      if (r.tick % 2 === 0) gl.shadowMap.needsUpdate = true;
    }
    if (useForestInitStore.getState().phase !== 'ready' || dt > HICCUP_MS) {
      r.frames = r.ms = 0;
      return;
    }
    r.frames++;
    r.ms += dt;
    if (r.ms < WINDOW_MS) return;
    const fps = (r.frames * 1000) / r.ms;
    r.frames = r.ms = 0;
    if (r.warm < 2) {
      r.warm++;
      return;
    }

    const base = Math.min(window.devicePixelRatio || 1, maxDpr);
    const apply = (scale: number) => {
      r.scale = Math.max(MIN_SCALE, Math.min(1, scale));
      setDpr(base * r.scale);
    };

    // React may have put the canvas back to full size in the meantime
    if (Math.abs(gl.getPixelRatio() - base * r.scale) > 0.01) apply(r.scale);

    if (fps < SLOW_FPS) {
      r.good = 0;
      // Fewer pixels changed nothing last time: the limit is elsewhere, keep the sharpness
      r.useless = r.fpsBefore > 0 && fps < r.fpsBefore * 1.04 ? r.useless + 1 : 0;
      if (!r.halfShadows && fps < 42) {
        r.halfShadows = true;
        gl.shadowMap.autoUpdate = false;
      }
      if (r.scale > MIN_SCALE && r.useless < 3) {
        if (now - r.raisedAt < 6000) r.patience = Math.min(40, r.patience * 2);
        r.fpsBefore = fps;
        apply(r.scale * Math.max(0.78, Math.min(0.94, Math.sqrt(fps / 60))));
      }
      return;
    }
    r.fpsBefore = 0;
    if (fps < SMOOTH_FPS) {
      r.good = 0;
      return;
    }
    if (++r.good < r.patience) return;
    r.good = 0;
    r.useless = 0;
    if (r.halfShadows) {
      r.halfShadows = false;
      gl.shadowMap.autoUpdate = true;
    } else if (r.scale < 1) {
      r.raisedAt = now;
      apply(r.scale * 1.1);
    }
  });

  return null;
}
