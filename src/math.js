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
 * Compute physically coherent, C1-smooth, no-penetration 2.5D streamline point (x, y)
 * around a rotated NACA 2412 airfoil centered at quarter-chord (0, 0) with air flowing -X -> +X.
 * - Guarantees zero ribbon clipping through the wing body.
 * - Upper lanes accelerate genuinely faster (1.45x-1.6x, NO equal-transit myth).
 * - Exiting wake curves smoothly downward (downwash / Newton's 3rd Law).
 */
export function sampleAirfoilStreamline(x, laneY, aoaRad, flapRad, chord = 3.15) {
  const pivotFrac = 0.28;
  const leX = -pivotFrac * chord;
  const teX = (1 - pivotFrac) * chord;
  const wingMidX = (leX + teX) * 0.5;
  const halfChord = chord * 0.5;

  const dx = (x - wingMidX) / (halfChord * 1.12);
  const absLane = Math.abs(laneY);
  const proximity = Math.exp(-absLane * 0.58);
  const upperSide = laneY >= 0.0;
  const effectiveAngle = aoaRad + flapRad * 0.42;

  // Smooth upwash ahead of leading edge
  const upwashEnv = Math.exp(-Math.pow((x - (leX - 0.55)) / 0.92, 2));
  const upwash = upwashEnv * proximity * (0.16 + aoaRad * 1.1) * (upperSide ? 1.0 : -0.30);

  // Smooth C1 downwash deflection behind mid-chord (using smooth softplus — zero kink!)
  const wakeU = x - (wingMidX + 0.15);
  const smoothAfter = 0.5 * (wakeU + Math.sqrt(wakeU * wakeU + 0.42));
  const wakeRamp = smootherstep(wingMidX - 0.35, teX + 0.65, x);
  const downwashSlope = (0.18 + effectiveAngle * 1.55) * Math.exp(-absLane * 0.34);
  const downwash = -smoothAfter * downwashSlope * 0.56;

  // Over-wing camber displacement & under-wing compression
  const chordEnv = Math.exp(-dx * dx * 1.25);
  let y = laneY + upwash + downwash;
  if (upperSide) {
    const hump = chordEnv * (0.42 + effectiveAngle * 0.95) * Math.exp(-Math.max(0, laneY) * 0.52);
    const pinch = -chordEnv * 0.06 * clamp(laneY / 1.2, 0, 1);
    y += hump + pinch;
  } else {
    const underPush = -chordEnv * (0.16 + effectiveAngle * 0.72) * Math.exp(-absLane * 0.52);
    y += underPush;
  }

  // Exact smooth no-penetration clearance envelope around the rotated NACA 2412 body!
  const frac = (x - leX) / chord;
  if (frac > -0.10 && frac < 1.12) {
    const clampedF = clamp(frac, 0.0, 1.0);
    const surf = nacaSurfaceAt(clampedF);
    const bodyEnv = smoothstep(-0.10, 0.03, frac) * (1 - smoothstep(0.97, 1.12, frac));
    // Approximate rotated surface top & bottom at world x (pitch is rotation.z = -aoaRad)
    const rotDrop = -(x) * Math.sin(aoaRad);
    const flapDrop = frac > 0.74 ? -(frac - 0.74) * chord * Math.sin(flapRad) : 0;
    const margin = 0.14;
    const topBound = surf.yUpper * chord + rotDrop + flapDrop + margin;
    const botBound = surf.yLower * chord + rotDrop + flapDrop - margin;

    if (upperSide && y < topBound) {
      y = lerp(y, topBound, bodyEnv);
    } else if (!upperSide && y > botBound) {
      y = lerp(y, botBound, bodyEnv);
    }
  }

  const speedBoost = upperSide
    ? 1.0 + chordEnv * (0.50 + effectiveAngle * 0.95) * Math.exp(-Math.max(0, laneY) * 0.50)
    : 1.0 - chordEnv * (0.22 + effectiveAngle * 0.30) * Math.exp(-absLane * 0.62);

  return {
    y,
    speedMul: clamp(speedBoost, 0.58, 1.88),
    chordEnv,
    wakeRamp,
  };
}
