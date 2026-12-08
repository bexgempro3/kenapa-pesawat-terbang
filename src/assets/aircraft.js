import * as THREE from "three";
import { PALETTE, STAGE } from "../config.js";
import { clamp, lerp } from "../math.js";

/**
 * Hero 2.5D Sculpted Layered Commercial Aircraft.
 * Orientation: Nose at -X, Tail at +X (matches wind flowing -X -> +X across all shots).
 * Ground contact: When gearRetract=0 & pitch=0, lowest wheel point sits at local y = -0.58.
 * Placing aircraft root at y = STAGE.groundY + 0.58 locks tires cleanly to the runway surface.
 */
export const AIRCRAFT_GROUND_OFFSET_Y = 0.58;
export const MAIN_GEAR_PIVOT_X = 0.16;

export function createAircraft(texSets) {
  const root = new THREE.Group();
  root.name = "aircraft_root";

  // Pivot around main gear ground contact during takeoff rotation so wheels stay planted until liftoff
  const pitchPivot = new THREE.Group();
  pitchPivot.position.set(MAIN_GEAR_PIVOT_X, -AIRCRAFT_GROUND_OFFSET_Y, 0);
  root.add(pitchPivot);

  const bodyGroup = new THREE.Group();
  bodyGroup.position.set(-MAIN_GEAR_PIVOT_X, AIRCRAFT_GROUND_OFFSET_Y, 0);
  pitchPivot.add(bodyGroup);

  // Shared tactile materials
  const matAlum = new THREE.MeshPhysicalMaterial({
    color: 0xffffff,
    map: texSets.aluminum.map,
    bumpMap: texSets.aluminum.bumpMap,
    bumpScale: 0.008,
    roughnessMap: texSets.aluminum.roughnessMap,
    roughness: 0.52,
    metalness: 0.28,
    clearcoat: 0.08,
    clearcoatRoughness: 0.45,
  });

  const matAlumDark = new THREE.MeshStandardMaterial({
    color: PALETTE.aluminumDark,
    roughness: 0.55,
    metalness: 0.32,
  });

  const matVermilion = new THREE.MeshPhysicalMaterial({
    color: PALETTE.vermilion,
    map: texSets.cardstockWhite.map,
    bumpMap: texSets.cardstockWhite.bumpMap,
    bumpScale: 0.005,
    roughness: 0.68,
    metalness: 0.05,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const matBrass = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: texSets.brass.map,
    roughnessMap: texSets.brass.roughnessMap,
    roughness: 0.32,
    metalness: 0.82,
  });

  const matSlateGlass = new THREE.MeshPhysicalMaterial({
    color: PALETTE.slateDark,
    roughness: 0.18,
    metalness: 0.15,
    clearcoat: 0.85,
    clearcoatRoughness: 0.14,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  const matTire = new THREE.MeshStandardMaterial({
    color: PALETTE.rubberTire,
    roughness: 0.86,
    metalness: 0.05,
  });

  const matPaperCream = new THREE.MeshStandardMaterial({
    color: PALETTE.paperCream,
    map: texSets.cardstockWhite.map,
    roughness: 0.85,
    metalness: 0.02,
    polygonOffset: true,
    polygonOffsetFactor: -1,
    polygonOffsetUnits: -1,
  });

  // 1. Sculpted 2.5D Fuselage Silhouette (Nose at x = -1.82, Tailcone tip at x = +1.82)
  const fuseShape = new THREE.Shape();
  fuseShape.moveTo(-1.82, -0.05);
  fuseShape.bezierCurveTo(-1.82, 0.07, -1.66, 0.16, -1.42, 0.23);
  fuseShape.bezierCurveTo(-1.26, 0.28, -1.06, 0.30, -0.78, 0.30);
  fuseShape.lineTo(0.92, 0.30);
  fuseShape.bezierCurveTo(1.28, 0.30, 1.56, 0.23, 1.82, 0.17);
  fuseShape.lineTo(1.82, 0.09);
  fuseShape.bezierCurveTo(1.48, -0.02, 1.12, -0.14, 0.68, -0.17);
  fuseShape.lineTo(-1.18, -0.17);
  fuseShape.bezierCurveTo(-1.54, -0.17, -1.82, -0.14, -1.82, -0.05);

  const fuseGeo = new THREE.ExtrudeGeometry(fuseShape, {
    depth: 0.24,
    bevelEnabled: true,
    bevelThickness: 0.065,
    bevelSize: 0.045,
    bevelSegments: 5,
    curveSegments: 32,
  });
  fuseGeo.translate(0, 0, -0.12);
  const fuseMesh = new THREE.Mesh(fuseGeo, matAlum);
  fuseMesh.castShadow = true;
  fuseMesh.receiveShadow = true;
  bodyGroup.add(fuseMesh);

  // Subtle brass nose radome collar ring
  const noseBandGeo = new THREE.BoxGeometry(0.032, 0.24, 0.34);
  const noseBand = new THREE.Mesh(noseBandGeo, matBrass);
  noseBand.position.set(-1.55, 0.01, 0);
  bodyGroup.add(noseBand);

  // Vermilion heritage cheatline applique (CCW winding -> outward normals, cleanly proud of ±0.185 face)
  const stripeShape = new THREE.Shape();
  stripeShape.moveTo(-1.46, -0.02);
  stripeShape.lineTo(1.38, 0.03);
  stripeShape.lineTo(1.38, 0.09);
  stripeShape.lineTo(-1.46, 0.03);
  stripeShape.closePath();

  const stripeGeo = new THREE.ExtrudeGeometry(stripeShape, {
    depth: 0.016,
    bevelEnabled: false,
  });
  for (const side of [-1, 1]) {
    const stripe = new THREE.Mesh(stripeGeo, matVermilion);
    stripe.position.set(0, 0, side > 0 ? 0.186 : -0.202);
    bodyGroup.add(stripe);
  }

  // Sculpted cockpit windscreen (CCW winding -> razor-sharp dark glass from side & 3/4 views)
  const cockShape = new THREE.Shape();
  cockShape.moveTo(-1.50, 0.11);
  cockShape.lineTo(-1.14, 0.11);
  cockShape.lineTo(-1.17, 0.23);
  cockShape.bezierCurveTo(-1.32, 0.23, -1.43, 0.19, -1.50, 0.11);
  cockShape.closePath();
  const cockGeo = new THREE.ExtrudeGeometry(cockShape, { depth: 0.020, bevelEnabled: false, curveSegments: 16 });
  for (const side of [-1, 1]) {
    const cock = new THREE.Mesh(cockGeo, matSlateGlass);
    cock.position.set(0, 0, side > 0 ? 0.186 : -0.206);
    bodyGroup.add(cock);
  }

  // Row of 11 crisp rounded cabin windows (true CCW stadium pill -> outward-facing front cap!)
  const winShape = new THREE.Shape();
  const ww = 0.034;
  const wh = 0.048;
  winShape.absarc(0, -wh * 0.45, ww, Math.PI, Math.PI * 2, false);
  winShape.absarc(0, wh * 0.45, ww, 0, Math.PI, false);
  winShape.closePath();
  const winGeo = new THREE.ExtrudeGeometry(winShape, { depth: 0.018, bevelEnabled: false, curveSegments: 12 });
  for (let i = 0; i < 11; i++) {
    const wx = -0.92 + i * 0.185;
    for (const side of [-1, 1]) {
      const win = new THREE.Mesh(winGeo, matSlateGlass);
      win.position.set(wx, 0.148, side > 0 ? 0.186 : -0.204);
      bodyGroup.add(win);
    }
  }

  // 2. Sculpted Vermilion Vertical Tail Fin + Chevron
  const tailShape = new THREE.Shape();
  tailShape.moveTo(0.95, 0.24);
  tailShape.bezierCurveTo(1.22, 0.56, 1.48, 0.90, 1.66, 1.08);
  tailShape.lineTo(1.90, 1.08);
  tailShape.bezierCurveTo(1.86, 0.78, 1.79, 0.44, 1.74, 0.16);
  tailShape.closePath();

  const tailGeo = new THREE.ExtrudeGeometry(tailShape, {
    depth: 0.07,
    bevelEnabled: true,
    bevelThickness: 0.018,
    bevelSize: 0.016,
    bevelSegments: 3,
    curveSegments: 20,
  });
  tailGeo.translate(0, 0, -0.035);
  const tailMesh = new THREE.Mesh(tailGeo, matVermilion);
  tailMesh.castShadow = true;
  tailMesh.receiveShadow = true;
  bodyGroup.add(tailMesh);

  // Cream diagonal aviation stripe on tail fin (CCW winding, cleanly proud at ±0.058)
  const chevShape = new THREE.Shape();
  chevShape.moveTo(1.28, 0.56);
  chevShape.lineTo(1.81, 0.56);
  chevShape.lineTo(1.83, 0.68);
  chevShape.lineTo(1.37, 0.68);
  chevShape.closePath();
  const chevGeo = new THREE.ExtrudeGeometry(chevShape, { depth: 0.014, bevelEnabled: false });
  for (const side of [-1, 1]) {
    const chev = new THREE.Mesh(chevGeo, matPaperCream);
    chev.position.set(0, 0, side > 0 ? 0.056 : -0.070);
    bodyGroup.add(chev);
  }

  // Horizontal tailplane (near + far)
  const hStabGeo = new THREE.BoxGeometry(0.46, 0.036, 0.72);
  const hStab = new THREE.Mesh(hStabGeo, matAlumDark);
  hStab.position.set(1.52, 0.14, 0);
  hStab.rotation.y = 0.0;
  hStab.castShadow = true;
  bodyGroup.add(hStab);

  // 3. Sculpted 2.5D Main Wing (Near + Far for unmistakable depth) & Articulated Trailing Flap
  const wingProfile = new THREE.Shape();
  wingProfile.moveTo(-0.56, 0.0);
  wingProfile.bezierCurveTo(-0.46, 0.095, -0.12, 0.115, 0.24, 0.055);
  wingProfile.lineTo(0.48, 0.008);
  wingProfile.lineTo(0.48, -0.022);
  wingProfile.bezierCurveTo(0.12, -0.035, -0.36, -0.045, -0.56, 0.0);

  const nearWingGeo = new THREE.ExtrudeGeometry(wingProfile, {
    depth: 1.05,
    bevelEnabled: true,
    bevelThickness: 0.016,
    bevelSize: 0.014,
    bevelSegments: 3,
    curveSegments: 20,
  });
  const nearWingGroup = new THREE.Group();
  nearWingGroup.position.set(-0.08, -0.07, 0.15);
  nearWingGroup.rotation.set(-0.07, -0.26, 0.02); // subtle dihedral + realistic sweep
  const nearWingMesh = new THREE.Mesh(nearWingGeo, matAlum);
  nearWingMesh.castShadow = true;
  nearWingMesh.receiveShadow = true;
  nearWingGroup.add(nearWingMesh);

  // Sleek sculpted vermilion winglet on foreground wingtip
  const wingletShape = new THREE.Shape();
  wingletShape.moveTo(-0.14, 0);
  wingletShape.bezierCurveTo(-0.07, 0.11, 0.04, 0.17, 0.14, 0.17);
  wingletShape.lineTo(0.21, 0.0);
  wingletShape.closePath();
  const wingletGeo = new THREE.ExtrudeGeometry(wingletShape, {
    depth: 0.022,
    bevelEnabled: true,
    bevelThickness: 0.005,
    bevelSize: 0.005,
    bevelSegments: 2,
  });
  const wingletMesh = new THREE.Mesh(wingletGeo, matVermilion);
  wingletMesh.position.set(0.22, 0.01, 1.04);
  wingletMesh.castShadow = true;
  nearWingGroup.add(wingletMesh);

  // Articulated Trailing-Edge Flap nested inside near wing
  const flapPivot = new THREE.Group();
  flapPivot.position.set(0.38, -0.01, 0.14);
  const flapGeo = new THREE.BoxGeometry(0.28, 0.032, 0.62);
  flapGeo.translate(0.14, 0, 0.31);
  const flapMesh = new THREE.Mesh(flapGeo, matVermilion);
  flapMesh.castShadow = true;
  flapPivot.add(flapMesh);

  // Brass flap hinge brackets
  for (const hz of [0.12, 0.48]) {
    const hPin = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, 0.04, 12), matBrass);
    hPin.rotation.x = Math.PI * 0.5;
    hPin.position.set(0, -0.015, hz);
    flapPivot.add(hPin);
  }
  nearWingGroup.add(flapPivot);
  bodyGroup.add(nearWingGroup);

  // Far-side wing for true 2.5D silhouette parallax
  const farWingGroup = new THREE.Group();
  farWingGroup.position.set(-0.08, -0.07, -0.15);
  farWingGroup.rotation.set(0.07, 0.26, 0.02);
  const farWingGeo = nearWingGeo.clone();
  farWingGeo.translate(0, 0, -1.05);
  const farWingMesh = new THREE.Mesh(farWingGeo, matAlumDark);
  farWingMesh.castShadow = true;
  farWingGroup.add(farWingMesh);
  bodyGroup.add(farWingGroup);

  // 4. Sculpted LatheGeometry Turbofan Engine Pod + 12 Spinning Fan Blades
  const engineGroup = new THREE.Group();
  engineGroup.position.set(-0.34, -0.27, 0.50);

  // Pylon connecting engine cleanly to near wing underside
  const pylonShape = new THREE.Shape();
  pylonShape.moveTo(-0.20, 0.12);
  pylonShape.lineTo(0.28, 0.20);
  pylonShape.lineTo(0.32, 0.08);
  pylonShape.lineTo(-0.14, 0.02);
  pylonShape.closePath();
  const pylonGeo = new THREE.ExtrudeGeometry(pylonShape, { depth: 0.04, bevelEnabled: true, bevelThickness: 0.008, bevelSize: 0.008 });
  pylonGeo.translate(0, 0, -0.02);
  const pylon = new THREE.Mesh(pylonGeo, matAlumDark);
  engineGroup.add(pylon);

  // Nacelle barrel via LatheGeometry (axis along Y, rotated so intake faces -X)
  const nacPts = [
    new THREE.Vector2(0.115, -0.34),
    new THREE.Vector2(0.152, -0.30),
    new THREE.Vector2(0.168, -0.14),
    new THREE.Vector2(0.164, 0.14),
    new THREE.Vector2(0.132, 0.34),
    new THREE.Vector2(0.095, 0.36),
  ];
  const nacGeo = new THREE.LatheGeometry(nacPts, 28);
  nacGeo.rotateZ(-Math.PI * 0.5);
  const nacMesh = new THREE.Mesh(nacGeo, matAlum);
  nacMesh.castShadow = true;
  nacMesh.receiveShadow = true;
  engineGroup.add(nacMesh);

  // Satin brass intake lip ring
  const intakeRing = new THREE.Mesh(new THREE.TorusGeometry(0.142, 0.016, 12, 28), matBrass);
  intakeRing.rotation.y = Math.PI * 0.5;
  intakeRing.position.set(-0.32, 0, 0);
  engineGroup.add(intakeRing);

  // Dark inner throat recessed cleanly BEHIND spinning fan blades (front face at x = -0.22)
  const throat = new THREE.Mesh(new THREE.CylinderGeometry(0.122, 0.122, 0.20, 24), matSlateGlass);
  throat.rotation.z = Math.PI * 0.5;
  throat.position.set(-0.12, 0, 0);
  engineGroup.add(throat);

  // Exhaust core nozzle cone
  const cone = new THREE.Mesh(new THREE.ConeGeometry(0.075, 0.22, 20), matBrass);
  cone.rotation.z = -Math.PI * 0.5;
  cone.position.set(0.42, 0, 0);
  engineGroup.add(cone);

  // Spinning 12-blade turbofan rotor positioned proudly in front of dark throat
  const fanGroup = new THREE.Group();
  fanGroup.position.set(-0.26, 0, 0);
  const spinner = new THREE.Mesh(new THREE.ConeGeometry(0.042, 0.10, 16), matBrass);
  spinner.rotation.z = Math.PI * 0.5;
  spinner.position.set(-0.04, 0, 0);
  fanGroup.add(spinner);

  const bladeGeo = new THREE.BoxGeometry(0.014, 0.11, 0.036);
  const matBlade = new THREE.MeshStandardMaterial({ color: "#DFD9CE", roughness: 0.36, metalness: 0.45 });
  for (let i = 0; i < 12; i++) {
    const a = (i / 12) * Math.PI * 2;
    const holder = new THREE.Group();
    holder.rotation.x = a;
    const blade = new THREE.Mesh(bladeGeo, matBlade);
    blade.position.set(0, 0.064, 0);
    blade.rotation.y = 0.46;
    holder.add(blade);
    fanGroup.add(holder);
  }
  engineGroup.add(fanGroup);
  bodyGroup.add(engineGroup);

  // 5. Articulated Landing Gear (Nose & Main) — exact ground kiss at local y = -0.58
  const wheelRadius = STAGE.wheelRadius;
  const wheelYFromPivot = -0.315; // gearPivot sits at y = -0.15, axle at -0.315 => center at -0.465, bottom at -0.580!

  function buildGearAssembly(xPos, zSpread) {
    const pivot = new THREE.Group();
    pivot.position.set(xPos, -0.15, 0);

    // Upper oleo strut + brass lower piston
    const upperStrut = new THREE.Mesh(new THREE.CylinderGeometry(0.024, 0.020, 0.21, 12), matAlumDark);
    upperStrut.position.set(0, -0.105, 0);
    pivot.add(upperStrut);

    const lowerPiston = new THREE.Mesh(new THREE.CylinderGeometry(0.016, 0.016, 0.14, 12), matBrass);
    lowerPiston.position.set(0, -0.255, 0);
    pivot.add(lowerPiston);

    // Diagonal brace strut
    const brace = new THREE.Mesh(new THREE.CylinderGeometry(0.011, 0.011, 0.20, 10), matBrass);
    brace.position.set(0.07, -0.10, 0);
    brace.rotation.z = 0.62;
    pivot.add(brace);

    // Wheel axle + dual chamfered tires with brass hubs
    const wheelHubGroup = new THREE.Group();
    wheelHubGroup.position.set(0, wheelYFromPivot, 0);
    const axle = new THREE.Mesh(new THREE.CylinderGeometry(0.018, 0.018, zSpread * 2 + 0.08, 12), matBrass);
    axle.rotation.x = Math.PI * 0.5;
    wheelHubGroup.add(axle);

    const tireGeo = new THREE.CylinderGeometry(wheelRadius, wheelRadius, 0.052, 24);
    tireGeo.rotateX(Math.PI * 0.5);
    const rimGeo = new THREE.CylinderGeometry(wheelRadius * 0.52, wheelRadius * 0.52, 0.056, 16);
    rimGeo.rotateX(Math.PI * 0.5);

    for (const side of [-1, 1]) {
      const tire = new THREE.Mesh(tireGeo, matTire);
      tire.position.set(0, 0, side * zSpread);
      tire.castShadow = true;
      wheelHubGroup.add(tire);

      const rim = new THREE.Mesh(rimGeo, matBrass);
      rim.position.set(0, 0, side * zSpread);
      wheelHubGroup.add(rim);
    }

    pivot.add(wheelHubGroup);
    return { pivot, wheelHubGroup };
  }

  const noseGear = buildGearAssembly(-1.14, 0.055);
  const mainGear = buildGearAssembly(MAIN_GEAR_PIVOT_X, 0.09);
  bodyGroup.add(noseGear.pivot);
  bodyGroup.add(mainGear.pivot);

  // World-space anchor locators for Canvas 2D diegetic vector projections
  const anchors = {
    center: new THREE.Object3D(),
    nose: new THREE.Object3D(),
    tail: new THREE.Object3D(),
    wingTop: new THREE.Object3D(),
    engineOut: new THREE.Object3D(),
    flapTip: new THREE.Object3D(),
    wingtip: new THREE.Object3D(),
  };
  anchors.center.position.set(0.0, 0.06, 0.20);
  anchors.nose.position.set(-1.82, 0.04, 0.10);
  anchors.tail.position.set(1.80, 0.16, 0.10);
  anchors.wingTop.position.set(-0.08, 0.14, 0.48);
  anchors.engineOut.position.set(0.14, -0.27, 0.50);
  anchors.flapTip.position.set(0.46, -0.05, 0.56);
  anchors.wingtip.position.set(0.24, 0.12, 1.15);
  for (const obj of Object.values(anchors)) bodyGroup.add(obj);

  function update({
    x = 0,
    altitude = 0,
    pitchRad = 0, // positive = nose UP (since nose is -X, maps to rotation.z = -pitchRad)
    flapRad = 0, // positive = flap DOWN
    gearRetract = 0, // 0 = deployed, 1 = stowed
    suspensionCompress = 0, // 0..0.045m weight press
    fanAngle = 0,
    wheelAngle = 0,
    bankRad = 0,
  } = {}) {
    root.position.set(x, STAGE.groundY + AIRCRAFT_GROUND_OFFSET_Y + altitude - suspensionCompress, STAGE.z.hero);
    pitchPivot.rotation.set(bankRad, 0, -pitchRad);

    // Flaps rotate downward around trailing edge hinge
    flapPivot.rotation.z = -clamp(flapRad, 0, 0.52);

    // Fan spins deterministically by accumulated phase
    fanGroup.rotation.x = fanAngle;

    // Wheels spin by travel distance / radius
    noseGear.wheelHubGroup.rotation.z = wheelAngle;
    mainGear.wheelHubGroup.rotation.z = wheelAngle;

    // Gear retracts upward into belly cleanly
    const g = clamp(gearRetract, 0, 1);
    noseGear.pivot.rotation.z = -g * 1.48;
    noseGear.pivot.position.y = lerp(-0.15, -0.02, g);
    noseGear.pivot.scale.setScalar(lerp(1, 0.42, g));
    noseGear.pivot.visible = g < 0.96;

    mainGear.pivot.rotation.z = g * 1.48;
    mainGear.pivot.position.y = lerp(-0.15, -0.02, g);
    mainGear.pivot.scale.setScalar(lerp(1, 0.42, g));
    mainGear.pivot.visible = g < 0.96;
  }

  return { root, anchors, update };
}
