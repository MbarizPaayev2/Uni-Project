// ============================================================
// Canonical Wind Coordinate & Gust Utilities
// Shared by Simulation Worker, Flame Shaders, Smoke, Embers & UI.
//
// Coordinate Convention:
//   windDirection (degrees 0..360) = azimuth wind is BLOWING TOWARD:
//     0°   → North (-Z in 3D world, -row in grid)
//     90°  → East  (+X in 3D world, +col in grid)
//     180° → South (+Z in 3D world, +row in grid)
//     270° → West  (-X in 3D world, -col in grid)
// ============================================================

export interface WindVector2D {
  /** East-West world component (+X = East) */
  x: number;
  /** North-South world component (-Z = North, +Z = South) */
  z: number;
}

/**
 * Converts canonical wind azimuth (degrees, 0° = blowing North / -Z, 90° = blowing East / +X)
 * into a unit 2D direction vector in XZ world/grid space.
 */
export function windDirectionToVector2(windDegrees: number): WindVector2D {
  const safeDeg = Number.isFinite(windDegrees) ? windDegrees : 0;
  const rad = (safeDeg * Math.PI) / 180;
  return {
    x: Math.sin(rad),
    z: -Math.cos(rad),
  };
}

/**
 * Returns a bounded, deterministic gust variation around base wind speed & direction.
 * Used smoothly by visuals and worker without breaking determinism.
 */
export function sampleDeterministicWind(
  baseSpeedKmH: number,
  baseDirectionDeg: number,
  simTimeSeconds: number
): { speedKmH: number; directionDeg: number; vec: WindVector2D } {
  const safeSpeed = Math.max(0, Math.min(50, Number.isFinite(baseSpeedKmH) ? baseSpeedKmH : 0));
  const safeDir = Number.isFinite(baseDirectionDeg) ? baseDirectionDeg : 0;

  // Bounded organic oscillation (+/-12% speed, +/-8° direction)
  const gustWave =
    Math.sin(simTimeSeconds * 0.42) * 0.08 +
    Math.sin(simTimeSeconds * 1.15 + 1.3) * 0.04;
  const dirWave =
    Math.sin(simTimeSeconds * 0.31 + 0.7) * 5.5 +
    Math.cos(simTimeSeconds * 0.78) * 2.5;

  const speedKmH = Math.max(0, Math.min(55, safeSpeed * (1 + gustWave)));
  const directionDeg = ((safeDir + dirWave) % 360 + 360) % 360;

  return {
    speedKmH,
    directionDeg,
    vec: windDirectionToVector2(directionDeg),
  };
}

/**
 * Azerbaijani compass label for HUD indicator matching canonical azimuth convention.
 */
export function windDirectionToCompassAz(windDegrees: number): string {
  const deg = ((Number.isFinite(windDegrees) ? windDegrees : 0) % 360 + 360) % 360;
  const labels = ['Şm', 'Şm-Şq', 'Şq', 'C-Şq', 'C', 'C-Q', 'Q', 'Şm-Q'];
  const idx = Math.round(deg / 45) % 8;
  return labels[idx];
}
