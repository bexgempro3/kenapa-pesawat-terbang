import { clamp, easeInOutCubic, easeOutCubic, lerp, segProgress, smoothstep, smootherstep, springSettle } from "./math.js";

export const DUR = 69.8;

/**
 * Complete timeline sound-event table locked to audio/subtitles.vtt timestamps.
 * Exported via window.EV -> events.mjs -> audio/mix.py.
 */
export const EV = [
  { t: 0.15, type: "title_in", v: 0.55, pan: 0.0 },
  { t: 2.85, type: "weight_stamp", v: 0.95, pan: 0.0 },
  { t: 6.45, type: "paper_tick", v: 0.50, pan: -0.18 },
  { t: 9.17, type: "air_tease", v: 0.68, pan: -0.12 },
  { t: 12.07, type: "engine_rev", v: 0.80, pan: -0.15 },
  { t: 14.49, type: "jet_spool", v: 1.0, pan: 0.0 },
  { t: 14.75, type: "thrust_arrow", v: 0.78, pan: -0.22 },
  { t: 17.20, type: "air_rush_build", v: 0.82, pan: 0.08 },
  { t: 20.45, type: "louver_wipe_in", v: 0.95, pan: 0.0 },
  { t: 21.50, type: "layer_peel", v: 0.92, pan: 0.05 },
  { t: 23.00, type: "camber_trace", v: 0.72, pan: -0.10 },
  { t: 24.75, type: "aoa_tilt", v: 0.82, pan: 0.14 },
  { t: 26.60, type: "protractor_tick", v: 0.85, pan: 0.18 },
  { t: 28.70, type: "wind_tunnel_rise", v: 0.88, pan: -0.05 },
  { t: 35.33, type: "downwash_surge", v: 1.0, pan: 0.22 },
  { t: 37.57, type: "reaction_lift", v: 0.96, pan: 0.0 },
  { t: 43.39, type: "upper_accel", v: 0.82, pan: -0.10 },
  { t: 45.39, type: "gauge_low", v: 0.88, pan: 0.28 },
  { t: 47.55, type: "gauge_high", v: 0.88, pan: -0.28 },
  { t: 49.85, type: "louver_wipe_out", v: 0.95, pan: 0.0 },
  { t: 52.20, type: "flap_deploy", v: 0.92, pan: 0.16 },
  { t: 55.20, type: "breath_pause", v: 0.35, pan: 0.0 },
  { t: 56.00, type: "lift_surpass", v: 0.86, pan: 0.0 },
  { t: 58.10, type: "liftoff_punch", v: 1.0, pan: 0.0 },
  { t: 59.15, type: "gear_retract", v: 0.78, pan: 0.10 },
  { t: 60.85, type: "cloud_whoosh", v: 0.88, pan: -0.15 },
  { t: 62.80, type: "sky_cruise", v: 0.65, pan: 0.12 },
  { t: 67.60, type: "outro_chime", v: 0.72, pan: 0.0 },
];

// Shot boundaries locked to natural VTT pauses
export const SHOTS = {
  S1: [0.0, 11.45],
  S2: [11.45, 20.90],
  S3: [20.90, 32.75],
  S4: [32.75, 50.30],
  S5: [50.30, 60.45],
  S6: [60.45, DUR],
};

function wipePulse(t, start, peak, end) {
  if (t <= start || t >= end) return 0;
  if (t <= peak) return easeInOutCubic(segProgress(t, start, peak));
  return 1 - easeInOutCubic(segProgress(t, peak, end));
}

/**
 * Pure deterministic film state at time t (seconds).
 */
export function evalTimeline(rawT) {
  const t = clamp(rawT, 0, DUR);

  // Brass louver transitions swap stage cleanly at exact peak occlusion (20.90s and 50.30s)
  const wipeIn = wipePulse(t, 20.42, 20.90, 21.38);
  const wipeOut = wipePulse(t, 49.82, 50.30, 50.78);
  const louverClose = Math.max(wipeIn, wipeOut);

  const inChamber = t >= 20.90 && t < 50.30;
  let shot = "S1";
  if (t >= 60.45) shot = "S6";
  else if (t >= 50.30) shot = "S5";
  else if (t >= 32.75) shot = "S4";
  else if (t >= 20.90) shot = "S3";
  else if (t >= 11.45) shot = "S2";

  // =========================================================================
  // 1. Outdoor Aircraft & Runway Kinematics (S1, S2, S5, S6)
  // =========================================================================
  let aircraftX = 0;
  let altitude = 0;
  let pitchRad = 0;
  let flapRad = 0;
  let gearRetract = 0;
  let suspensionCompress = 0;
  let thrust = 0;
  let airSpeed = 0;
  let runwayDist = 0;
  let fanAngle = 0;
  let wheelAngle = 0;
  let vortexStrength = 0;
  let downwashVis = 0;
  let bankRad = 0;

  if (!inChamber) {
    if (t < 20.90) {
      // S1 -> S2: Planted weight emphasis, then spool-up & smooth acceleration roll
      const wHit = springSettle(segProgress(t, 2.85, 3.65), 11, 0.65) * (1 - smoothstep(8.2, 9.6, t));
      suspensionCompress = wHit * 0.048;

      const rollEase = smoothstep(9.0, 20.6, t);
      const accel = smoothstep(12.0, 20.6, t);
      // Zero exhaust plume while parked in S1; ramp cleanly once engines spool in S2
      thrust = lerp(0.0, 1.0, smoothstep(11.8, 16.5, t));
      airSpeed = lerp(0.0, 0.92, smoothstep(9.0, 19.6, t));

      // Analytical integral of velocity for smooth deterministic runway scroll & wheel rotation
      const dt1 = Math.max(0, t - 9.0);
      const dt2 = Math.max(0, t - 12.2);
      runwayDist = 0.25 * dt1 * dt1 + 0.48 * dt2 * dt2;
      wheelAngle = runwayDist / 0.115;
      fanAngle = t * 5.0 + dt2 * dt2 * 4.2;

      // Subtle forward lunge in frame during peak acceleration
      aircraftX = lerp(0.08, -0.14, accel) + Math.sin(t * 14) * 0.004 * rollEase;
      pitchRad = 0.008 * accel; // tiny nose-up squat relief from high-speed lift buildup
    } else {
      // S5 -> S6: High-speed roll -> flap deploy -> brief tension hold -> liftoff -> sky cruise!
      const s5t = t - 50.30;
      const flapU = springSettle(segProgress(t, 52.15, 53.65), 9.5, 0.75);
      const flapRetract = smoothstep(61.5, 64.5, t);
      flapRad = lerp(0, 0.42, flapU) * (1 - flapRetract * 0.65);

      thrust = lerp(0.95, 0.72, smoothstep(61.0, 66.0, t));
      airSpeed = lerp(0.95, 0.78, smoothstep(61.5, 66.0, t));

      runwayDist = 52.0 + s5t * 6.8;
      fanAngle = 320 + s5t * 58;

      // Rotation begins slightly at 57.5s, wheels break ground at 58.10s!
      const rotU = smootherstep(57.35, 59.55, t);
      const climbU = smootherstep(58.05, 64.20, t);
      const levelOut = smootherstep(62.20, 67.20, t);

      // Pitch climbs to 11.5 deg during liftoff, then settles gently to 3.2 deg cruise
      pitchRad = lerp(0.015, 0.20, rotU) - levelOut * 0.145;
      altitude = climbU * 5.25 + Math.max(0, t - 64.20) * 0.18;
      // Gentle buoyant cruise breathe in S6
      if (t > 63.0) {
        const cruiseFactor = smoothstep(63.0, 65.5, t);
        altitude += Math.sin((t - 63.0) * 1.15) * 0.07 * cruiseFactor;
        bankRad = Math.sin((t - 63.0) * 0.8) * 0.04 * cruiseFactor;
      }

      // Wheels stop spinning softly once airborne & retract smoothly at 59.15s
      const groundTime = Math.min(s5t, 58.10 - 50.30);
      wheelAngle = (52.0 + groundTime * 6.8) / 0.115;
      gearRetract = smootherstep(59.10, 60.85, t);

      aircraftX = lerp(-0.10, 0.0, smoothstep(58.0, 64.0, t));
      vortexStrength = smoothstep(57.5, 59.5, t) * lerp(1.0, 0.78, smoothstep(64.0, 69.0, t));
      downwashVis = smoothstep(57.8, 61.8, t);
    }
  }

  // =========================================================================
  // 2. Wind-Tunnel NACA 2412 Airfoil & Streamlines (S3, S4)
  // =========================================================================
  const peel = easeInOutCubic(segProgress(t, 21.45, 23.15));
  const camberGlow =
    smoothstep(22.90, 23.45, t) * (1 - smoothstep(24.70, 25.45, t));

  const aoaDeg =
    lerp(0.0, 8.5, springSettle(segProgress(t, 24.70, 26.65), 8.5, 0.74)) +
    lerp(0.0, 1.5, smoothstep(35.0, 38.0, t));
  const aoaRad = (aoaDeg * Math.PI) / 180;

  // Elastic upward lift response on brass spring carriage when reaction lift & pressure build!
  const liftSpring1 = springSettle(segProgress(t, 37.55, 39.60), 7.5, 0.68) * 0.24;
  const liftSpring2 = smoothstep(45.20, 48.20, t) * 0.14;
  const liftFloat = inChamber && t > 38.5 ? Math.sin((t - 38.5) * 2.2) * 0.025 : 0;
  const airfoilLiftOffset = liftSpring1 + liftSpring2 + liftFloat;

  const airfoilFlapRad = smoothstep(47.2, 49.0, t) * 0.08; // micro-trim demo near end of S4

  const tunnelFlowOpacity = smoothstep(28.55, 30.20, t);
  const tunnelSpeed = lerp(1.15, 2.05, smoothstep(33.2, 36.2, t)) + smoothstep(43.2, 45.2, t) * 0.42;
  const pressureColorStrength = smoothstep(34.5, 36.6, t) * 0.65 + smoothstep(43.2, 45.6, t) * 0.35;
  const downwashEmphasis = smoothstep(35.1, 36.8, t);

  // Brass Manometer gauges appear right as pressure explanation begins (~42.6s)
  const gaugesReveal = springSettle(segProgress(t, 42.55, 43.80), 9.0, 0.72);
  const upperPressureDelta = -springSettle(segProgress(t, 45.35, 46.85), 8.5, 0.70); // swings left (low pressure)
  const lowerPressureDelta = springSettle(segProgress(t, 47.50, 49.00), 8.5, 0.70); // swings right (high pressure)

  // =========================================================================
  // 3. Motivated 2.5D Camera Choreography (6 Distinct Setups)
  // =========================================================================
  let camX = 0;
  let camY = 0;
  let camZ = 13.5;
  let lookX = 0;
  let lookY = 0;
  let fov = 33;

  if (t < 11.45) {
    // S1: Establishing 2.5D diorama glide (oblique tilt reveals thick cloud/runway layers)
    const u = smootherstep(0.0, 11.45, t);
    camX = lerp(-1.35, 0.45, u);
    camY = lerp(0.15, -0.35, u);
    camZ = lerp(14.0, 12.8, u);
    lookX = lerp(-0.1, 0.0, u);
    lookY = lerp(-0.32, -0.68, u);
    fov = 33;
  } else if (t < 20.90) {
    // S2: Dynamic tracking push-in keeping full aircraft + THRUST/DRAG labels cleanly inside 9:16 margins
    const u = smootherstep(11.45, 20.90, t);
    camX = lerp(0.45, -1.05, u);
    camY = lerp(-0.35, -0.48, u);
    camZ = lerp(13.2, 12.6, u);
    lookX = lerp(0.0, -0.08, u);
    lookY = lerp(-0.68, -0.76, u);
    fov = 33;
  } else if (t < 32.75) {
    // S3: Studio oblique macro-medium emphasizing 2.5D Layer-Peel aluminum skin & birch ribs
    const u = smootherstep(20.90, 32.75, t);
    camX = lerp(-2.15, -0.85, u);
    camY = lerp(0.82, 0.48, u);
    camZ = lerp(11.6, 12.2, u);
    lookX = lerp(0.05, 0.0, u);
    lookY = lerp(0.32, 0.25, u);
    fov = 31;
  } else if (t < 50.30) {
    // S4: Signature wide-vertical wind-tunnel composition stacking gauges, wing, lift & downwash
    const u = smootherstep(32.75, 50.30, t);
    const breathe = Math.sin((t - 32.75) * 0.45) * 0.42;
    camX = lerp(-0.85, 0.45, u) + breathe * 0.35;
    camY = lerp(0.48, 0.58, u);
    camZ = lerp(12.2, 13.0, smoothstep(42.0, 44.5, t));
    lookX = 0.0;
    lookY = 0.26;
    fov = 32;
  } else if (t < 60.45) {
    // S5: Runway flap track -> vertical crane climb following liftoff with generous right margin for tail!
    const trackU = smootherstep(50.30, 57.60, t);
    const liftCamU = smootherstep(57.80, 60.45, t);
    camX = lerp(1.05, -0.75, trackU) * (1 - liftCamU * 0.45);
    camY = lerp(-0.46, -0.38, trackU) + altitude * 0.88;
    camZ = lerp(12.6, 13.8, smoothstep(54.5, 60.45, t));
    lookX = lerp(0.08, 0.0, trackU);
    lookY = lerp(-0.78, -0.72, trackU) + altitude * 0.92;
    fov = lerp(32, 33, liftCamU);
  } else {
    // S6: Majestic pull-back wide 2.5D sky diorama (generous breathing sky around cruising plane)
    const u = smootherstep(60.45, 69.80, t);
    camX = lerp(-0.52, 0.95, u);
    camY = altitude * 0.94 - 0.58 + lerp(0.0, 0.25, u);
    camZ = lerp(13.2, 15.2, u);
    lookX = lerp(-0.05, 0.05, u);
    lookY = altitude * 0.96 - 0.86;
    fov = 33;
  }

  // =========================================================================
  // 4. Diegetic 2D Editorial Overlay States
  // =========================================================================
  const overlays = {
    darkBg: inChamber,
    titleAlpha: smoothstep(0.12, 0.72, t) * (1 - smoothstep(2.95, 3.65, t)),
    weightVec: smoothstep(2.75, 3.35, t) * (1 - smoothstep(8.8, 9.6, t)),
    thrustVec: smoothstep(14.35, 15.05, t) * (1 - smoothstep(20.1, 20.55, t)),
    dragVec: smoothstep(15.65, 16.35, t) * (1 - smoothstep(20.1, 20.55, t)),
    camberLabel: smoothstep(22.90, 23.45, t) * (1 - smoothstep(25.20, 25.80, t)),
    aoaArc: smoothstep(24.75, 25.45, t) * (1 - smoothstep(34.2, 35.1, t)),
    aoaDeg,
    downwashVec: smoothstep(35.20, 35.95, t) * (1 - smoothstep(49.55, 50.0, t)),
    reactionLiftVec: smoothstep(37.45, 38.20, t) * (1 - smoothstep(49.55, 50.0, t)),
    lowPressLabel: smoothstep(43.35, 44.10, t) * (1 - smoothstep(49.55, 50.0, t)),
    highPressLabel: smoothstep(47.40, 48.10, t) * (1 - smoothstep(49.55, 50.0, t)),
    flapLabel: smoothstep(52.10, 52.75, t) * (1 - smoothstep(55.45, 56.10, t)),
    takeoffBalance: smoothstep(55.85, 56.45, t) * (1 - smoothstep(60.20, 61.10, t)),
    liftRatio: clamp(lerp(0.65, 1.48, smoothstep(55.85, 58.35, t)), 0.5, 1.6),
    outroCaption: smoothstep(65.2, 66.2, t),
  };

  return {
    t,
    shot,
    inChamber,
    louverClose,
    camera: { x: camX, y: camY, z: camZ, lookX, lookY, fov },
    aircraft: {
      visible: !inChamber,
      x: aircraftX,
      altitude,
      pitchRad,
      flapRad,
      gearRetract,
      suspensionCompress,
      fanAngle,
      wheelAngle,
      bankRad,
    },
    airfoil: {
      visible: inChamber,
      aoaRad,
      flapRad: airfoilFlapRad,
      peel,
      liftOffset: airfoilLiftOffset,
      camberGlow,
    },
    airflow: {
      tunnelVisible: inChamber,
      flowOpacity: tunnelFlowOpacity,
      speed: tunnelSpeed,
      pressureColorStrength,
      downwashEmphasis,
      outdoorVisible: !inChamber,
      thrust,
      airSpeed,
      vortexStrength,
      downwashVis,
    },
    stage: {
      runwayDist,
      gaugesReveal,
      upperPressureDelta,
      lowerPressureDelta,
    },
    overlays,
  };
}
