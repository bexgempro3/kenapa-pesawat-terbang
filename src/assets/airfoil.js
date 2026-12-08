import * as THREE from "three";
import { PALETTE, STAGE } from "../config.js";
import { buildNacaProfile, clamp, lerp, nacaSurfaceAt } from "../math.js";

/**
 * Hero 2.5D NACA 2412 Cutaway Airfoil Assembly.
 * - Leading edge at -X, trailing edge at +X (air flows left -> right).
 * - Internal 7 laminated birch ribs with vintage lightening holes + 2 satin brass spars.
 * - Peelable front riveted aluminum shell gliding forward along 3 physical brass alignment pins.
 * - Hinged trailing-edge flap (74%-100% chord) + physical brass protractor & spring rail.
 */
export function createAirfoil(texSets) {
  const root = new THREE.Group();
  root.name = "airfoil_root";
  // Quarter-chord sits at 0.28*chord from LE, so x = -0.68 centers the 3.15m chord at world x = 0
  root.position.set(-0.68, STAGE.airfoilCenterY, STAGE.z.hero);

  const chord = STAGE.airfoilChord;
  const profile = buildNacaProfile({ chord, m: 0.028, p: 0.4, thickness: 0.145, samples: 52, pivotFrac: 0.28 });

  // Materials
  const matAlum = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: texSets.aluminum.map,
    bumpMap: texSets.aluminum.bumpMap,
    bumpScale: 0.009,
    roughnessMap: texSets.aluminum.roughnessMap,
    roughness: 0.48,
    metalness: 0.32,
    clearcoat: 0.10,
    clearcoatRoughness: 0.42,
  });

  const matPeelShell = matAlum.clone();
  matPeelShell.transparent = true;
  matPeelShell.opacity = 1.0;

  const matBirch = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: texSets.birch.map,
    bumpMap: texSets.birch.bumpMap,
    bumpScale: 0.008,
    roughness: 0.72,
    metalness: 0.04,
  });

  const matVermilion = new THREE.MeshPhysicalMaterial({
    color: PALETTE.vermilion,
    map: texSets.cardstockWhite.map,
    bumpMap: texSets.cardstockWhite.bumpMap,
    bumpScale: 0.005,
    roughness: 0.62,
    metalness: 0.06,
  });

  const matVermilionPeel = matVermilion.clone();
  matVermilionPeel.transparent = true;
  matVermilionPeel.opacity = 1.0;

  const matBrass = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: texSets.brass.map,
    roughnessMap: texSets.brass.roughnessMap,
    roughness: 0.30,
    metalness: 0.85,
  });

  const matCamberGlow = new THREE.MeshStandardMaterial({
    color: PALETTE.lowPressureLight,
    emissive: PALETTE.lowPressure,
    emissiveIntensity: 0.65,
    roughness: 0.35,
    metalness: 0.1,
    transparent: true,
    opacity: 0.0,
  });

  // Helper to build a THREE.Shape from subset of NACA profile [fracStart..fracEnd]
  function makeSegmentShape(fracStart, fracEnd, withHoles = false) {
    const up = profile.upper.filter((pt) => pt.frac >= fracStart - 1e-4 && pt.frac <= fracEnd + 1e-4);
    const lo = profile.lower.filter((pt) => pt.frac >= fracStart - 1e-4 && pt.frac <= fracEnd + 1e-4);
    const shape = new THREE.Shape();
    shape.moveTo(up[0].x, up[0].y);
    for (let i = 1; i < up.length; i++) shape.lineTo(up[i].x, up[i].y);
    for (let i = lo.length - 1; i >= 0; i--) shape.lineTo(lo[i].x, lo[i].y);
    shape.closePath();

    if (withHoles) {
      // Vintage aircraft rib lightening cutouts (kept clear of spars at 0.28 and 0.56)
      const holeSpecs = [
        { frac: 0.17, r: 0.075 },
        { frac: 0.42, r: 0.095 },
        { frac: 0.65, r: 0.052 },
      ];
      for (const h of holeSpecs) {
        const surf = nacaSurfaceAt(h.frac);
        const cx = (h.frac - profile.pivotFrac) * chord;
        const cy = surf.camber * chord;
        const hole = new THREE.Path();
        hole.absarc(cx, cy, h.r, 0, Math.PI * 2, true);
        shape.holes.push(hole);
      }
    }
    return shape;
  }

  // 1. Full-Height Vertical Brass Guide Rail & Protractor Mount (anchored cleanly from floor to ceiling frame!)
  const mountGroup = new THREE.Group();
  mountGroup.position.set(0, 0, -0.44);
  root.add(mountGroup);

  const railRod = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.024, 6.9, 16), matBrass);
  railRod.position.set(0, 0.28, 0);
  mountGroup.add(railRod);

  // Turned brass stop collar at bottom of spring
  const springStop = new THREE.Mesh(new THREE.CylinderGeometry(0.095, 0.095, 0.06, 20), matBrass);
  springStop.position.set(0, -0.78, 0);
  mountGroup.add(springStop);

  // Brass Protractor Degree Arc behind quarter-chord pivot (crisp museum instrument silhouette)
  const protArc = new THREE.Mesh(new THREE.RingGeometry(0.86, 0.93, 48, 1, -0.36, 0.72), matBrass);
  protArc.position.set(0, 0, 0.02);
  mountGroup.add(protArc);

  // Degree tick marks around protractor arc
  const tickGeo = new THREE.BoxGeometry(0.07, 0.014, 0.016);
  for (let deg = -15; deg <= 15; deg += 5) {
    const rad = (deg * Math.PI) / 180;
    const tick = new THREE.Mesh(tickGeo, matBrass);
    const r = 0.96;
    tick.position.set(Math.cos(rad) * r, Math.sin(rad) * r, 0.025);
    tick.rotation.z = rad;
    mountGroup.add(tick);
  }

  // Helical brass coil spring resting cleanly on springStop (-0.76) up to carriage (-0.04)
  const springPts = [];
  const turns = 7;
  for (let i = 0; i <= 70; i++) {
    const u = i / 70;
    const ang = u * turns * Math.PI * 2;
    springPts.push(new THREE.Vector3(Math.cos(ang) * 0.068, -u * 0.72, Math.sin(ang) * 0.068));
  }
  const springGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(springPts), 84, 0.013, 8, false);
  const springMesh = new THREE.Mesh(springGeo, matBrass);
  springMesh.position.set(0, -0.04, 0);
  mountGroup.add(springMesh);

  // 2. Lift-Responsive Carriage & Pitch Pivot (rotates around quarter-chord for Angle of Attack)
  const liftCarriage = new THREE.Group();
  root.add(liftCarriage);

  const hubCollar = new THREE.Mesh(new THREE.CylinderGeometry(0.085, 0.085, 0.14, 20), matBrass);
  hubCollar.rotation.x = Math.PI * 0.5;
  hubCollar.position.set(0, 0, -0.40);
  liftCarriage.add(hubCollar);

  const pitchGroup = new THREE.Group();
  liftCarriage.add(pitchGroup);

  // Brass chord reference pointer arm pointing toward trailing edge on protractor
  const pointerArm = new THREE.Mesh(new THREE.BoxGeometry(0.84, 0.018, 0.018), matBrass);
  pointerArm.position.set(0.42, 0, -0.40);
  pitchGroup.add(pointerArm);

  // 3. Main Wing Section (0% -> 74% chord) — Structural Internal Ribs + Backplate + Brass Spars
  const mainBodyShape = makeSegmentShape(0.0, 0.74, false);
  const ribShape = makeSegmentShape(0.06, 0.74, true);

  // Rear riveted aluminum backplate (-0.28..-0.22)
  const backGeo = new THREE.ExtrudeGeometry(mainBodyShape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.010,
    bevelSegments: 3,
    curveSegments: 36,
  });
  backGeo.translate(0, 0, -0.28);
  const backMesh = new THREE.Mesh(backGeo, matAlum);
  backMesh.castShadow = true;
  backMesh.receiveShadow = true;
  pitchGroup.add(backMesh);

  // Vermilion solid sculpted leading-edge D-nose cap (0%..11% chord, full thickness)
  const noseShape = makeSegmentShape(0.0, 0.115, false);
  const noseGeo = new THREE.ExtrudeGeometry(noseShape, {
    depth: 0.44,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.012,
    bevelSegments: 3,
    curveSegments: 24,
  });
  noseGeo.translate(0, 0, -0.22);
  const noseMesh = new THREE.Mesh(noseGeo, matVermilion);
  noseMesh.castShadow = true;
  noseMesh.receiveShadow = true;
  pitchGroup.add(noseMesh);

  // 6 Laminated Birch Cutaway Ribs distributed cleanly along Z
  const ribGeo = new THREE.ExtrudeGeometry(ribShape, {
    depth: 0.032,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.005,
    bevelSegments: 2,
    curveSegments: 28,
  });
  for (let i = 0; i < 6; i++) {
    const rz = lerp(-0.20, 0.15, i / 5);
    const rib = new THREE.Mesh(ribGeo, matBirch);
    rib.position.set(0, 0, rz);
    rib.castShadow = true;
    rib.receiveShadow = true;
    pitchGroup.add(rib);
  }

  // Two satin brass structural spars + guide pins extending through the ribs
  const sparSpecs = [
    { frac: 0.28, r: 0.068 },
    { frac: 0.56, r: 0.048 },
  ];
  for (const sp of sparSpecs) {
    const surf = nacaSurfaceAt(sp.frac);
    const sx = (sp.frac - profile.pivotFrac) * chord;
    const sy = surf.camber * chord;
    const spar = new THREE.Mesh(new THREE.CylinderGeometry(sp.r, sp.r, 0.49, 20), matBrass);
    spar.rotation.x = Math.PI * 0.5;
    spar.position.set(sx, sy, -0.02);
    spar.castShadow = true;
    pitchGroup.add(spar);

    // Alignment brass pin protruding forward for the Layer-Peel skin
    const pin = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.46, 14), matBrass);
    pin.rotation.x = Math.PI * 0.5;
    pin.position.set(sx, sy, 0.34);
    pitchGroup.add(pin);
  }

  // Upper camber luminous drafting rim ribbon (highlights upper curved surface in S3!)
  const camberPts = profile.upper
    .filter((pt) => pt.frac >= 0.02 && pt.frac <= 0.74)
    .map((pt) => new THREE.Vector3(pt.x, pt.y + 0.024, 0.02));
  const camberTubeGeo = new THREE.TubeGeometry(new THREE.CatmullRomCurve3(camberPts), 48, 0.022, 10, false);
  const camberHighlight = new THREE.Mesh(camberTubeGeo, matCamberGlow);
  pitchGroup.add(camberHighlight);

  // 4. Peelable Front Riveted Aluminum Skin ("Diorama Layer-Peel Cutaway")
  const peelGroup = new THREE.Group();
  const frontSkinGeo = new THREE.ExtrudeGeometry(mainBodyShape, {
    depth: 0.055,
    bevelEnabled: true,
    bevelThickness: 0.014,
    bevelSize: 0.012,
    bevelSegments: 3,
    curveSegments: 36,
  });
  frontSkinGeo.translate(0, 0, 0.19);
  const frontSkinMesh = new THREE.Mesh(frontSkinGeo, matPeelShell);
  frontSkinMesh.castShadow = true;
  frontSkinMesh.receiveShadow = true;
  peelGroup.add(frontSkinMesh);

  // Decorative vermilion registration band on outer skin
  const bandShape = makeSegmentShape(0.22, 0.35, false);
  const bandGeo = new THREE.ExtrudeGeometry(bandShape, { depth: 0.012, bevelEnabled: false, curveSegments: 16 });
  bandGeo.translate(0, 0, 0.252);
  const bandMesh = new THREE.Mesh(bandGeo, matVermilionPeel);
  peelGroup.add(bandMesh);
  pitchGroup.add(peelGroup);

  // 5. Hinged Trailing-Edge Flap (74% -> 100% chord)
  const flapPivotFrac = 0.74;
  const flapPivotSurf = nacaSurfaceAt(flapPivotFrac);
  const flapPivotX = (flapPivotFrac - profile.pivotFrac) * chord;
  const flapPivotY = flapPivotSurf.camber * chord;

  const flapPivot = new THREE.Group();
  flapPivot.position.set(flapPivotX, flapPivotY, 0);

  // Brass hinge barrel
  const hingeBarrel = new THREE.Mesh(new THREE.CylinderGeometry(0.032, 0.032, 0.48, 16), matBrass);
  hingeBarrel.rotation.x = Math.PI * 0.5;
  flapPivot.add(hingeBarrel);

  // Flap body translated so its local origin is at the hinge
  const flapRawShape = makeSegmentShape(flapPivotFrac, 1.0, false);
  const flapGeo = new THREE.ExtrudeGeometry(flapRawShape, {
    depth: 0.44,
    bevelEnabled: true,
    bevelThickness: 0.012,
    bevelSize: 0.010,
    bevelSegments: 3,
    curveSegments: 20,
  });
  flapGeo.translate(-flapPivotX, -flapPivotY, -0.22);
  const flapMesh = new THREE.Mesh(flapGeo, matVermilion);
  flapMesh.castShadow = true;
  flapMesh.receiveShadow = true;
  flapPivot.add(flapMesh);

  pitchGroup.add(flapPivot);

  // 3D world-space anchor locators for Canvas 2D vector projection
  const anchors = {
    pivot: new THREE.Object3D(),
    leadingEdge: new THREE.Object3D(),
    trailingEdge: new THREE.Object3D(),
    upperMid: new THREE.Object3D(),
    lowerMid: new THREE.Object3D(),
    downwashEnd: new THREE.Object3D(),
  };
  anchors.pivot.position.set(0, 0, 0.28);
  anchors.leadingEdge.position.set(-profile.pivotFrac * chord, 0, 0.28);
  anchors.trailingEdge.position.set((1 - profile.pivotFrac) * chord, 0, 0.28);
  anchors.upperMid.position.set(0.22, 0.34, 0.28);
  anchors.lowerMid.position.set(0.28, -0.24, 0.28);
  anchors.downwashEnd.position.set(1.95, -0.82, 0.28);
  for (const obj of Object.values(anchors)) pitchGroup.add(obj);

  function update({
    aoaRad = 0, // positive = nose UP (-X lifts up => rotation.z = -aoaRad)
    flapRad = 0, // positive = flap DOWN => rotation.z = -flapRad
    peel = 0, // 0 = closed skin, 1 = peeled forward & faded
    liftOffset = 0, // elastic upward lift displacement on spring rail (0..0.38m)
    camberGlow = 0, // 0..1 upper camber highlight pulse
  } = {}) {
    liftCarriage.position.y = liftOffset;
    // Stretch brass coil spring subtly with lift displacement
    springMesh.scale.y = 1 + liftOffset * 0.45;
    springMesh.position.y = -0.04 + liftOffset;

    pitchGroup.rotation.z = -aoaRad;
    flapPivot.rotation.z = -clamp(flapRad, 0, 0.48);

    // Peelable skin glides forward cleanly along brass pins then dissolves
    const p = clamp(peel, 0, 1);
    peelGroup.position.set(p * 0.08, p * 0.14, p * 0.68);
    const alpha = clamp(1 - (p - 0.35) / 0.55, 0, 1);
    matPeelShell.opacity = alpha;
    matVermilionPeel.opacity = alpha;
    peelGroup.visible = alpha > 0.02;

    // Upper camber highlight glow
    matCamberGlow.opacity = clamp(camberGlow, 0, 1) * 0.9;
    camberHighlight.visible = camberGlow > 0.01;
  }

  return { root, anchors, update };
}
