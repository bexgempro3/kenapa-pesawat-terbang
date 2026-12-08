import * as THREE from "three";
import { PALETTE, STAGE } from "../config.js";
import { clamp, lerp, mulberry32, sampleAirfoilStreamline, smoothstep } from "../math.js";

/**
 * 2.5D Physical Airflow System:
 * 1) Wind-tunnel laminar/pressure-coded ribbons around the NACA 2412 airfoil (S3, S4)
 *    with mathematically accurate upper-surface speedup & downward wake deflection (downwash).
 * 2) Outdoor runway/sky exhaust plumes, over-wing airflow streaks, and wingtip vortex spirals (S1, S2, S5, S6).
 * Zero per-frame allocations — uses pre-allocated InstancedMesh + scratch matrices/colors.
 */
export function createAirflowSystem() {
  const root = new THREE.Group();
  root.name = "airflow_root";

  // Pre-allocated scratch helpers (zero GC inside render(t))
  const dummy = new THREE.Object3D();
  const tmpColor = new THREE.Color();
  const colNeutral = new THREE.Color("#F4EFE5");
  const colLow = new THREE.Color(PALETTE.lowPressureLight);
  const colLowDeep = new THREE.Color(PALETTE.lowPressure);
  const colHigh = new THREE.Color(PALETTE.highPressure);
  const colAmber = new THREE.Color(PALETTE.exhaustAmber);
  const colCream = new THREE.Color(PALETTE.paperCream);

  // =========================================================================
  // A. Wind-Tunnel NACA 2412 Streamline Ribbons (S3 & S4)
  // =========================================================================
  const tunnelGroup = new THREE.Group();
  tunnelGroup.position.set(-0.68, STAGE.airfoilCenterY, STAGE.z.hero);
  root.add(tunnelGroup);

  const laneYs = [-1.52, -1.10, -0.70, -0.32, 0.16, 0.50, 0.86, 1.24, 1.64];
  const segsPerLane = 22;
  const totalTunnelRibbons = laneYs.length * segsPerLane;

  // Tapered thin 2.5D silk/paper strip geometry
  const ribbonGeo = new THREE.BoxGeometry(0.28, 0.036, 0.085);
  const tunnelMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.45,
    metalness: 0.04,
    transparent: true,
    opacity: 0.94,
  });

  const tunnelInst = new THREE.InstancedMesh(ribbonGeo, tunnelMat, totalTunnelRibbons);
  tunnelInst.castShadow = true;
  tunnelInst.receiveShadow = false;
  tunnelInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  tunnelGroup.add(tunnelInst);

  // Secondary subtle background guide filaments (continuous visual read even in frozen frames)
  const guideLines = [];
  const guideMat = new THREE.LineBasicMaterial({
    color: "#8EB6C9",
    transparent: true,
    opacity: 0.22,
  });
  const guideSamples = 56;
  for (let l = 0; l < laneYs.length; l++) {
    const posArr = new Float32Array(guideSamples * 3);
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.BufferAttribute(posArr, 3));
    const line = new THREE.Line(g, guideMat);
    tunnelGroup.add(line);
    guideLines.push({ line, posArr, laneY: laneYs[l] });
  }

  // Deterministic per-lane phase jitter & Z stagger
  const rng = mulberry32(808);
  const laneMeta = laneYs.map((ly) => ({
    laneY: ly,
    phaseOff: rng(),
    zLayer: lerp(-0.18, 0.36, rng()),
  }));

  // Pre-bake cumulative travel-time integration table? Even simpler & exact:
  // Advance x deterministically with local speedMul so upper particles visually overtake lower particles!
  function updateTunnel({
    visible = false,
    t = 0,
    flowOpacity = 1,
    speed = 1.6,
    aoaRad = 0.14,
    flapRad = 0,
    liftOffset = 0,
    pressureColorStrength = 0, // 0 = neutral cream air, 1 = full cerulean/vermilion pressure coding
    downwashEmphasis = 0, // 0..1 extra glow/scale on exiting downwash wake
  } = {}) {
    tunnelGroup.visible = visible && flowOpacity > 0.01;
    if (!tunnelGroup.visible) return;
    // Track elastic wing lift height so streamlines wrap seamlessly around rising airfoil with zero clipping
    tunnelGroup.position.y = STAGE.airfoilCenterY + liftOffset;

    tunnelMat.opacity = clamp(flowOpacity, 0, 1) * 0.95;
    guideMat.opacity = clamp(flowOpacity, 0, 1) * 0.24;

    const xMin = -2.6;
    const xMax = 3.9;
    const span = xMax - xMin;
    const chord = STAGE.airfoilChord;

    // Update thin continuous guide streamlines behind ribbons
    for (let l = 0; l < guideLines.length; l++) {
      const gl = guideLines[l];
      const arr = gl.posArr;
      for (let s = 0; s < guideSamples; s++) {
        const u = s / (guideSamples - 1);
        const x = lerp(xMin, xMax, u);
        const res = sampleAirfoilStreamline(x, gl.laneY, aoaRad, flapRad, chord);
        arr[s * 3] = x;
        arr[s * 3 + 1] = res.y;
        arr[s * 3 + 2] = -0.32;
      }
      gl.line.geometry.attributes.position.needsUpdate = true;
    }

    // Update instanced 2.5D ribbons
    let idx = 0;
    for (let l = 0; l < laneMeta.length; l++) {
      const m = laneMeta[l];
      const isUpper = m.laneY >= 0.0;
      // Upper streamlines physically travel faster across the chord so they overtake lower ones!
      const laneAvgSpeed = isUpper ? speed * 1.32 : speed * 0.92;

      for (let s = 0; s < segsPerLane; s++) {
        const uBase = (s / segsPerLane + m.phaseOff + t * laneAvgSpeed * 0.24) % 1;
        // Nonlinear x-mapping slightly stretches spacing in the high-velocity upper zone
        let x = xMin + uBase * span;
        const sample = sampleAirfoilStreamline(x, m.laneY, aoaRad, flapRad, chord);
        const nextSample = sampleAirfoilStreamline(x + 0.14, m.laneY, aoaRad, flapRad, chord);
        const angle = Math.atan2(nextSample.y - sample.y, 0.14);

        // Edge fade-in/fade-out at tunnel borders
        const edgeFade = smoothstep(xMin, xMin + 0.65, x) * (1 - smoothstep(xMax - 0.65, xMax, x));
        const scaleX = (0.72 + sample.speedMul * 0.58) * (0.2 + 0.8 * edgeFade);
        const scaleY = (0.78 + (isUpper ? 0.0 : 0.22 * sample.chordEnv) + downwashEmphasis * sample.wakeRamp * 0.35) * edgeFade;

        dummy.position.set(x, sample.y, m.zLayer);
        dummy.rotation.set(0, 0, angle);
        dummy.scale.set(Math.max(0.001, scaleX), Math.max(0.001, scaleY), 1.0);
        dummy.updateMatrix();
        tunnelInst.setMatrixAt(idx, dummy.matrix);

        // Scientifically grounded color coding:
        // Fast upper flow = cerulean low pressure; slow compressed underside & downwash push = vermilion
        const pMix = clamp(pressureColorStrength, 0, 1);
        if (isUpper) {
          const upperFactor = clamp(sample.chordEnv * 1.15 * pMix, 0, 1);
          tmpColor.copy(colNeutral).lerp(colLow, upperFactor);
          // Near exiting wake during downwash emphasis, warm tint hints downward momentum transfer
          if (sample.wakeRamp > 0.25 && downwashEmphasis > 0.05) {
            tmpColor.lerp(colLowDeep, sample.wakeRamp * downwashEmphasis * 0.45);
          }
        } else {
          const lowerFactor = clamp((sample.chordEnv * 0.95 + sample.wakeRamp * downwashEmphasis * 0.85) * pMix, 0, 1);
          tmpColor.copy(colNeutral).lerp(colHigh, lowerFactor);
        }
        tunnelInst.setColorAt(idx, tmpColor);
        idx++;
      }
    }

    tunnelInst.instanceMatrix.needsUpdate = true;
    if (tunnelInst.instanceColor) tunnelInst.instanceColor.needsUpdate = true;
  }

  // =========================================================================
  // B. Outdoor Runway / Sky Airflow, Jet Exhaust & Wingtip Vortex (S1, S2, S5, S6)
  // =========================================================================
  const outdoorGroup = new THREE.Group();
  root.add(outdoorGroup);

  // 1. Jet exhaust warm amber ribbons (streaming +X behind engine)
  const exhaustCount = 28;
  const exhaustGeo = new THREE.BoxGeometry(0.32, 0.042, 0.06);
  const exhaustMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.55,
    metalness: 0.0,
    transparent: true,
    opacity: 0.85,
  });
  const exhaustInst = new THREE.InstancedMesh(exhaustGeo, exhaustMat, exhaustCount);
  exhaustInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  outdoorGroup.add(exhaustInst);

  const exhaustSeeds = Array.from({ length: exhaustCount }, () => ({
    phase: rng(),
    spreadY: (rng() - 0.5) * 0.19,
    spreadZ: (rng() - 0.5) * 0.14,
    speedMul: 0.85 + rng() * 0.35,
  }));

  // 2. Outdoor sky/runway wind ribbons sweeping past the aircraft
  const skyWindCount = 42;
  const skyWindGeo = new THREE.BoxGeometry(0.45, 0.024, 0.04);
  const skyWindMat = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    roughness: 0.65,
    metalness: 0.0,
    transparent: true,
    opacity: 0.72,
  });
  const skyWindInst = new THREE.InstancedMesh(skyWindGeo, skyWindMat, skyWindCount);
  skyWindInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  outdoorGroup.add(skyWindInst);

  const skyWindSeeds = Array.from({ length: skyWindCount }, (_, i) => ({
    laneY: lerp(-1.25, 2.2, i / (skyWindCount - 1)) + (rng() - 0.5) * 0.15,
    phase: rng(),
    z: lerp(-0.65, 0.85, rng()),
  }));

  // 3. Wingtip vortex coiled paper streamer (trailing from foreground wingtip in S5 & S6)
  const vortexCount = 36;
  const vortexGeo = new THREE.BoxGeometry(0.16, 0.026, 0.042);
  const vortexMat = new THREE.MeshStandardMaterial({
    color: PALETTE.paperCream,
    roughness: 0.72,
    metalness: 0.02,
    transparent: true,
    opacity: 0.82,
  });
  const vortexInst = new THREE.InstancedMesh(vortexGeo, vortexMat, vortexCount);
  vortexInst.instanceMatrix.setUsage(THREE.DynamicDrawUsage);
  outdoorGroup.add(vortexInst);

  function updateOutdoor({
    visible = false,
    t = 0,
    aircraftX = 0,
    aircraftY = -1.07,
    pitchRad = 0,
    thrust = 0, // 0..1
    airSpeed = 0, // 0..1
    vortexStrength = 0, // 0..1
    downwashVis = 0, // 0..1 trailing downwash tint in S6
  } = {}) {
    outdoorGroup.visible = visible;
    if (!visible) return;

    // 1. Exhaust plume anchored behind turbofan nozzle
    exhaustInst.visible = thrust > 0.02;
    if (exhaustInst.visible) {
      exhaustMat.opacity = clamp(thrust, 0, 1) * 0.88;
      const nozzleX = aircraftX + 0.16;
      const nozzleY = aircraftY - 0.27 - Math.sin(pitchRad) * 0.18;
      const nozzleZ = STAGE.z.hero + 0.50;
      const plumeLen = 1.1 + thrust * 2.2;

      for (let i = 0; i < exhaustCount; i++) {
        const s = exhaustSeeds[i];
        const u = (s.phase + t * (1.8 + thrust * 2.4) * s.speedMul) % 1;
        const x = nozzleX + u * plumeLen;
        const y = nozzleY + s.spreadY * (0.4 + u * 1.4) - u * Math.sin(pitchRad) * 0.6;
        const z = nozzleZ + s.spreadZ * (0.4 + u * 1.2);
        const fade = smoothstep(0, 0.12, u) * (1 - smoothstep(0.58, 1, u));

        dummy.position.set(x, y, z);
        dummy.rotation.set(0, 0, -pitchRad * 0.6);
        dummy.scale.set(Math.max(0.001, (0.55 + u * 1.15) * fade), Math.max(0.001, (0.7 + u * 0.5) * fade), 1);
        dummy.updateMatrix();
        exhaustInst.setMatrixAt(i, dummy.matrix);

        tmpColor.copy(colAmber).lerp(colCream, u * 0.72);
        exhaustInst.setColorAt(i, tmpColor);
      }
      exhaustInst.instanceMatrix.needsUpdate = true;
      if (exhaustInst.instanceColor) exhaustInst.instanceColor.needsUpdate = true;
    }

    // 2. Outdoor sweeping wind ribbons
    skyWindInst.visible = airSpeed > 0.03;
    if (skyWindInst.visible) {
      skyWindMat.opacity = clamp(airSpeed, 0, 1) * 0.72;
      for (let i = 0; i < skyWindCount; i++) {
        const s = skyWindSeeds[i];
        const u = (s.phase + t * (0.45 + airSpeed * 1.45)) % 1;
        const x = lerp(-3.8, 4.0, u);
        // Subtle deflection downward behind the aircraft wing!
        const behindWing = smoothstep(aircraftX - 0.2, aircraftX + 1.4, x);
        const nearY = Math.exp(-Math.pow((s.laneY - aircraftY) / 1.15, 2));
        const downDeflect = -behindWing * nearY * (0.28 + pitchRad * 2.2) * (0.35 + downwashVis * 0.9);
        const y = s.laneY + downDeflect;
        const slope = behindWing * nearY * -(0.14 + pitchRad * 0.85) * (0.35 + downwashVis * 0.9);
        const fade = smoothstep(0, 0.14, u) * (1 - smoothstep(0.84, 1, u));

        dummy.position.set(x, y, s.z);
        dummy.rotation.set(0, 0, slope);
        dummy.scale.set(Math.max(0.001, (0.6 + airSpeed * 1.1) * fade), Math.max(0.001, fade), 1);
        dummy.updateMatrix();
        skyWindInst.setMatrixAt(i, dummy.matrix);

        const tint = behindWing * nearY * downwashVis;
        tmpColor.copy(colCream).lerp(colLow, tint * 0.78);
        skyWindInst.setColorAt(i, tmpColor);
      }
      skyWindInst.instanceMatrix.needsUpdate = true;
      if (skyWindInst.instanceColor) skyWindInst.instanceColor.needsUpdate = true;
    }

    // 3. Coiled Wingtip Vortex paper ribbon spiral
    vortexInst.visible = vortexStrength > 0.03;
    if (vortexInst.visible) {
      vortexMat.opacity = clamp(vortexStrength, 0, 1) * 0.76;
      const tipX = aircraftX + 0.24;
      const tipY = aircraftY + 0.08 - Math.sin(pitchRad) * 0.22;
      const tipZ = STAGE.z.hero + 1.14;

      for (let i = 0; i < vortexCount; i++) {
        const u = (i / vortexCount + t * 0.85) % 1;
        const dist = u * 3.1;
        const rad = 0.04 + u * 0.24;
        const spin = u * 16.0 - t * 9.0;
        const x = tipX + dist;
        const y = tipY - dist * (0.14 + pitchRad * 0.7) + Math.sin(spin) * rad;
        const z = tipZ + Math.cos(spin) * rad * 0.65;
        const fade = smoothstep(0, 0.10, u) * (1 - smoothstep(0.65, 1, u));

        dummy.position.set(x, y, z);
        dummy.rotation.set(0, Math.sin(spin) * 0.35, -0.18 + Math.cos(spin) * 0.38);
        dummy.scale.set(Math.max(0.001, (0.75 + u * 0.8) * fade), Math.max(0.001, fade), 1);
        dummy.updateMatrix();
        vortexInst.setMatrixAt(i, dummy.matrix);
      }
      vortexInst.instanceMatrix.needsUpdate = true;
    }
  }

  return { root, updateTunnel, updateOutdoor };
}
