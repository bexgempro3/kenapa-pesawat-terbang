export function mulberry32(seed) {
  let a = seed >>> 0;
  return function rng() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

export function clamp(v, lo, hi) {
  return Math.max(lo, Math.min(hi, v));
}

export function lerp(a, b, t) {
  return a + (b - a) * t;
}

export function invLerp(a, b, v) {
  if (Math.abs(b - a) < 1e-9) return 0;
  return clamp((v - a) / (b - a), 0, 1);
}

export function smoothstep(edge0, edge1, x) {
  const t = invLerp(edge0, edge1, x);
  return t * t * (3 - 2 * t);
}

export function smootherstep(edge0, edge1, x) {
  const t = invLerp(edge0, edge1, x);
  return t * t * t * (t * (t * 6 - 15) + 10);
}

export function easeOutCubic(t) {
  const u = clamp(t, 0, 1);
  return 1 - Math.pow(1 - u, 3);
}

export function easeInOutCubic(t) {
  const u = clamp(t, 0, 1);
  return u < 0.5 ? 4 * u * u * u : 1 - Math.pow(-2 * u + 2, 3) / 2;
}

export function easeOutBack(t, overshoot = 1.25) {
  const u = clamp(t, 0, 1);
  const c3 = overshoot + 1;
  return 1 + c3 * Math.pow(u - 1, 3) + overshoot * Math.pow(u - 1, 2);
}

export function springSettle(u, omega = 10.5, damping = 0.72) {
  const t = clamp(u, 0, 1);
  if (t <= 0) return 0;
  if (t >= 1) return 1;
  const wd = omega * Math.sqrt(Math.max(0.01, 1 - damping * damping));
  const env = Math.exp(-damping * omega * t);
  const raw = 1 - env * (Math.cos(wd * t) + (damping * omega / wd) * Math.sin(wd * t));
  const endVal = 1 - Math.exp(-damping * omega) * (Math.cos(wd) + (damping * omega / wd) * Math.sin(wd));
  return raw / Math.max(0.001, endVal);
}

export function segProgress(t, start, end) {
  return invLerp(start, end, t);
}

/**
 * Exact NACA 4-digit airfoil coordinates (default NACA 2412: m=0.02, p=0.4, thick=0.12).
 * Origin sits at the aerodynamic quarter-chord (x = 0.25 * chord -> 0), facing left (-X leading edge)
 * or right (+X leading edge). Here facing LEFT (-X is nose/leading edge, +X is trailing edge)
 * so air flows left -> right across the screen!
 */
export function buildNacaProfile({
  chord = 3.15,
  m = 0.028,
  p = 0.4,
  thickness = 0.145,
  samples = 48,
  pivotFrac = 0.28,
} = {}) {
  const upper = [];
  const lower = [];

  for (let i = 0; i <= samples; i++) {
    // Cosine spacing concentrates points smoothly around the rounded leading edge
    const beta = (Math.PI * i) / samples;
    const x = 0.5 * (1 - Math.cos(beta));
    const yt =
      5 *
      thickness *
      (0.2969 * Math.sqrt(Math.max(0, x)) -
        0.126 * x -
        0.3516 * x * x +
        0.2843 * x * x * x -
        0.1036 * x * x * x * x);

    let yc = 0;
    let dyc = 0;
    if (x < p) {
      yc = (m / (p * p)) * (2 * p * x - x * x);
      dyc = ((2 * m) / (p * p)) * (p - x);
    } else {
      const om = 1 - p;
      yc = (m / (om * om)) * (1 - 2 * p + 2 * p * x - x * x);
      dyc = ((2 * m) / (om * om)) * (p - x);
    }

    const theta = Math.atan(dyc);
    const xu = (x - yt * Math.sin(theta) - pivotFrac) * chord;
    const yu = (yc + yt * Math.cos(theta)) * chord;
    const xl = (x + yt * Math.sin(theta) - pivotFrac) * chord;
    const yl = (yc - yt * Math.cos(theta)) * chord;

    upper.push({ x: xu, y: yu, frac: x });
    lower.push({ x: xl, y: yl, frac: x });
  }

  return { upper, lower, chord, pivotFrac };
}

/**
 * Evaluate upper or lower NACA surface Y at normalized x in [0, 1] (quick analytical helper for ribs/cutaway).
 */
export function nacaSurfaceAt(xFrac, { m = 0.028, p = 0.4, thickness = 0.145 } = {}) {
  const x = clamp(xFrac, 0, 1);
  const yt =
    5 *
    thickness *
    (0.2969 * Math.sqrt(x) -
      0.126 * x -
      0.3516 * x * x +
      0.2843 * x * x * x -
      0.1036 * x * x * x * x);
  const yc =
    x < p
      ? (m / (p * p)) * (2 * p * x - x * x)
      : (m / ((1 - p) * (1 - p))) * (1 - 2 * p + 2 * p * x - x * x);
  return { yUpper: yc + yt, yLower: yc - yt, camber: yc, halfThick: yt };
}

/**
 * Compute physically coherent 2.5D streamline point (x, y) around an airfoil centered at (0, 0)
 * with air flowing left (-X) -> right (+X).
 * - Upper lanes accelerate over the cambered top & curve smoothly down along the trailing edge.
 * - All lanes near the wing experience real downward exit deflection (downwash) scaled by AoA + flap.
 */
export function sampleAirfoilStreamline(x, laneY, aoaRad, flapRad, chord = 3.15) {
  const pivotX = -0.28 * chord;
  const leX = pivotX;
  const teX = pivotX + chord;
  const wingMidX = (leX + teX) * 0.5;
  const halfChord = chord * 0.5;

  // Influence envelope around wing chord
  const dx = (x - wingMidX) / (halfChord * 1.18);
  const absLane = Math.abs(laneY);
  const proximity = Math.exp(-absLane * 0.62);

  // Stagnation & upwash ahead of leading edge
  const upwashEnv = Math.exp(-Math.pow((x - (leX - 0.55)) / 0.95, 2));
  const upwash = upwashEnv * proximity * (0.20 + aoaRad * 1.25) * (laneY >= -0.18 ? 1.0 : -0.35);

  // Over-wing camber displacement & under-wing compression
  const chordEnv = Math.exp(-dx * dx * 1.35);
  const upperSide = laneY >= -0.06;
  const effectiveAngle = aoaRad + flapRad * 0.42;

  let bodyDisplace = 0;
  if (upperSide) {
    // Camber hump + tilt lifts upper streamlines tightly over top surface
    const hump = chordEnv * (0.34 + effectiveAngle * 0.88) * Math.exp(-Math.max(0, laneY) * 0.52);
    // Slight streamline pinch (Bernoulli speed-up zone above mid-chord)
    const pinch = -chordEnv * 0.08 * clamp(laneY / 1.1, 0, 1);
    bodyDisplace = hump + pinch;
  } else {
    // Under-wing push downward following tilted underside & lowered flap
    const underPush = -chordEnv * (0.14 + effectiveAngle * 0.72) * Math.exp(-absLane * 0.55);
    bodyDisplace = underPush;
  }

  // Real physical downwash behind mid-chord / trailing edge (Newton's 3rd Law!)
  const wakeRamp = smootherstep(wingMidX - 0.25, teX + 0.55, x);
  const afterTe = Math.max(0, x - (teX - 0.35));
  const downwashSlope = (0.19 + effectiveAngle * 1.65) * Math.exp(-absLane * 0.36);
  const downwash = -wakeRamp * (0.14 * downwashSlope + afterTe * downwashSlope * 0.62);

  // Local speed multiplier: upper flow genuinely outpaces lower flow (NO equal-transit myth!)
  const speedBoost = upperSide
    ? 1.0 + chordEnv * (0.48 + effectiveAngle * 0.95) * Math.exp(-Math.max(0, laneY) * 0.55)
    : 1.0 - chordEnv * (0.22 + effectiveAngle * 0.32) * Math.exp(-absLane * 0.65);

  return {
    y: laneY + upwash + bodyDisplace + downwash,
    speedMul: clamp(speedBoost, 0.58, 1.85),
    chordEnv,
    wakeRamp,
  };
}
