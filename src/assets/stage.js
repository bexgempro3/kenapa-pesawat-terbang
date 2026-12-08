import * as THREE from "three";
import { PALETTE, STAGE } from "../config.js";
import { clamp, lerp, mulberry32 } from "../math.js";

/**
 * 2.5D Multiplane Diorama Stages:
 * - Stage A: Sunlit paper sky, 5 layered die-cut 350gsm cloud planes, beveled runway deck + horizon hills
 * - Stage B: Wind-tunnel Prussian slate chamber, brass frame, 2 physical brass manometer pressure gauges
 * - Shared Foreground Transition: 7 vertical brass/cardstock Wind-Tunnel Calibration Louvers
 */
export function createStages(texSets) {
  const root = new THREE.Group();
  root.name = "stages_root";

  const matCreamPaper = new THREE.MeshStandardMaterial({
    color: PALETTE.paperCream,
    map: texSets.cardstockCream.map,
    bumpMap: texSets.cardstockCream.bumpMap,
    bumpScale: 0.007,
    roughnessMap: texSets.cardstockCream.roughnessMap,
    roughness: 0.92,
    metalness: 0.0,
  });

  const matFarCloud = new THREE.MeshStandardMaterial({
    color: PALETTE.cloudFar,
    map: texSets.cardstockWhite.map,
    bumpMap: texSets.cardstockWhite.bumpMap,
    bumpScale: 0.005,
    roughness: 0.94,
    metalness: 0.0,
  });

  const matMidCloud = new THREE.MeshStandardMaterial({
    color: "#EDE8DF",
    map: texSets.cardstockCream.map,
    bumpMap: texSets.cardstockCream.bumpMap,
    bumpScale: 0.007,
    roughness: 0.92,
    metalness: 0.0,
  });

  const matBrass = new THREE.MeshStandardMaterial({
    color: 0xffffff,
    map: texSets.brass.map,
    roughnessMap: texSets.brass.roughnessMap,
    roughness: 0.30,
    metalness: 0.84,
  });

  const matVermilion = new THREE.MeshStandardMaterial({
    color: PALETTE.vermilion,
    roughness: 0.62,
    metalness: 0.05,
  });

  const matSlate = new THREE.MeshStandardMaterial({
    color: PALETTE.slateDark,
    roughness: 0.72,
    metalness: 0.08,
  });

  // =========================================================================
  // STAGE A: Outdoor Runway & Multiplane Cloud Diorama (S1, S2, S5, S6)
  // =========================================================================
  const outdoorStage = new THREE.Group();
  outdoorStage.name = "stage_outdoor";
  root.add(outdoorStage);

  // Sunlit archival sky paper backdrop
  const skyPlane = new THREE.Mesh(
    new THREE.PlaneGeometry(24, 28),
    new THREE.MeshBasicMaterial({ map: texSets.skyBackdrop })
  );
  skyPlane.position.set(0, 2.2, STAGE.z.skyBackdrop);
  outdoorStage.add(skyPlane);

  // Scalloped die-cut 350gsm cloud silhouette generator
  function makeCloudMesh(scaleX, scaleY, depth, mat, seed) {
    const r = mulberry32(seed);
    const shape = new THREE.Shape();
    const w = 1.65 * scaleX;
    const h = 0.56 * scaleY;
    shape.moveTo(-w, -h * 0.35);
    shape.lineTo(w, -h * 0.35);
    shape.bezierCurveTo(w * 1.08, h * 0.05, w * 0.82, h * 0.42, w * 0.52, h * 0.36);
    shape.bezierCurveTo(w * 0.44, h * (0.78 + r() * 0.22), w * 0.06, h * 0.96, -w * 0.14, h * 0.72);
    shape.bezierCurveTo(-w * 0.36, h * (0.98 + r() * 0.18), -w * 0.76, h * 0.72, -w * 0.72, h * 0.38);
    shape.bezierCurveTo(-w * 0.98, h * 0.42, -w * 1.12, h * 0.04, -w, -h * 0.35);
    shape.closePath();

    const geo = new THREE.ExtrudeGeometry(shape, {
      depth,
      bevelEnabled: true,
      bevelThickness: 0.014,
      bevelSize: 0.012,
      bevelSegments: 2,
      curveSegments: 16,
    });
    geo.translate(0, 0, -depth * 0.5);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.castShadow = true;
    mesh.receiveShadow = true;
    return mesh;
  }

  // 5 distinct Z-depth cloud layers for genuine multiplane parallax & cast shadows
  const clouds = [];
  const cloudConfigs = [
    // Far sky layer (z = -5.2..-4.4)
    { x: -2.4, y: 3.1, z: -5.1, sx: 1.4, sy: 1.1, d: 0.07, mat: matFarCloud, speed: 0.18, seed: 11 },
    { x: 1.9, y: 2.3, z: -4.8, sx: 1.5, sy: 1.15, d: 0.07, mat: matFarCloud, speed: 0.18, seed: 12 },
    { x: -0.3, y: 0.7, z: -4.5, sx: 1.8, sy: 1.0, d: 0.07, mat: matFarCloud, speed: 0.22, seed: 13 },
    { x: 4.5, y: 3.4, z: -5.0, sx: 1.3, sy: 1.0, d: 0.07, mat: matFarCloud, speed: 0.18, seed: 14 },
    // Mid sky layer (z = -3.1..-2.2)
    { x: -2.8, y: 1.8, z: -3.0, sx: 1.15, sy: 0.92, d: 0.065, mat: matMidCloud, speed: 0.42, seed: 21 },
    { x: 1.7, y: 2.9, z: -2.6, sx: 1.1, sy: 0.88, d: 0.065, mat: matMidCloud, speed: 0.46, seed: 22 },
    { x: 4.8, y: 1.4, z: -2.8, sx: 1.25, sy: 0.95, d: 0.065, mat: matMidCloud, speed: 0.44, seed: 23 },
    { x: -0.9, y: -0.2, z: -2.4, sx: 1.05, sy: 0.78, d: 0.06, mat: matMidCloud, speed: 0.50, seed: 24 },
    // Upper-climb clouds (revealed nicely when camera cranes up in S5-S6!)
    { x: -1.8, y: 4.8, z: -3.2, sx: 1.35, sy: 1.0, d: 0.07, mat: matCreamPaper, speed: 0.45, seed: 31 },
    { x: 2.2, y: 5.5, z: -2.5, sx: 1.25, sy: 0.95, d: 0.07, mat: matCreamPaper, speed: 0.52, seed: 32 },
    { x: -3.2, y: 6.6, z: -4.2, sx: 1.5, sy: 1.1, d: 0.07, mat: matFarCloud, speed: 0.25, seed: 33 },
    { x: 0.8, y: 7.4, z: -3.0, sx: 1.4, sy: 1.0, d: 0.07, mat: matMidCloud, speed: 0.48, seed: 34 },
    // Lower foreground cutaway cloud silhouettes (z = +1.55, sweeping below aircraft in S5-S6)
    { x: -2.0, y: 3.6, z: STAGE.z.fgClouds, sx: 0.95, sy: 0.72, d: 0.055, mat: matCreamPaper, speed: 0.95, seed: 41 },
    { x: 2.6, y: 4.9, z: STAGE.z.fgClouds - 0.12, sx: 1.05, sy: 0.78, d: 0.055, mat: matCreamPaper, speed: 0.95, seed: 42 },
  ];

  for (const cfg of cloudConfigs) {
    const mesh = makeCloudMesh(cfg.sx, cfg.sy, cfg.d, cfg.mat, cfg.seed);
    mesh.position.set(cfg.x, cfg.y, cfg.z);
    outdoorStage.add(mesh);
    clouds.push({ mesh, baseX: cfg.x, baseY: cfg.y, speed: cfg.speed });
  }

  // Ground / Runway Group (shifts downward out of frame when aircraft climbs in S5-S6)
  const groundGroup = new THREE.Group();
  outdoorStage.add(groundGroup);

  // Distant layered cardstock horizon ridge behind runway
  const ridgeShape = new THREE.Shape();
  ridgeShape.moveTo(-10, -2.6);
  ridgeShape.lineTo(10, -2.6);
  ridgeShape.lineTo(10, -1.15);
  ridgeShape.bezierCurveTo(6.5, -0.75, 3.2, -1.35, 0.2, -0.92);
  ridgeShape.bezierCurveTo(-2.8, -0.55, -6.4, -1.25, -10, -0.85);
  ridgeShape.closePath();
  const ridgeGeo = new THREE.ExtrudeGeometry(ridgeShape, { depth: 0.08, bevelEnabled: false });
  const ridgeMat = new THREE.MeshStandardMaterial({ color: "#CFD9E1", roughness: 0.94, metalness: 0.0 });
  const ridgeMesh = new THREE.Mesh(ridgeGeo, ridgeMat);
  ridgeMesh.position.set(0, 0, -2.25);
  ridgeMesh.receiveShadow = true;
  groundGroup.add(ridgeMesh);

  // Layered 2.5D cardstock airfield apron terraces below runway (adds rich papercraft depth without cluttering subtitles)
  const apronMesh = new THREE.Mesh(
    new THREE.BoxGeometry(24, 2.8, 4.8),
    new THREE.MeshStandardMaterial({ color: "#DFD7CA", map: texSets.cardstockCream.map, roughness: 0.94 })
  );
  apronMesh.position.set(0, STAGE.groundY - 1.45, -0.6);
  apronMesh.receiveShadow = true;
  groundGroup.add(apronMesh);

  // Soft muted archival sage-paper shoulder strip tucked just ahead of runway edge
  const sageMat = new THREE.MeshStandardMaterial({
    color: "#CDD5C8",
    map: texSets.cardstockCream.map,
    bumpMap: texSets.cardstockCream.bumpMap,
    bumpScale: 0.005,
    roughness: 0.93,
  });
  const grassStripFront = new THREE.Mesh(new THREE.BoxGeometry(24, 0.08, 0.95), sageMat);
  grassStripFront.position.set(0, STAGE.groundY - 0.14, 1.18);
  grassStripFront.receiveShadow = true;
  groundGroup.add(grassStripFront);

  const grassStripBack = new THREE.Mesh(new THREE.BoxGeometry(24, 0.08, 1.35), sageMat);
  grassStripBack.position.set(0, STAGE.groundY - 0.09, -1.25);
  grassStripBack.receiveShadow = true;
  groundGroup.add(grassStripBack);

  // Tactile layered foreground cardstock step lip framing the bottom edge of diorama
  const fgTerrace = new THREE.Mesh(
    new THREE.BoxGeometry(24, 0.55, 0.14),
    new THREE.MeshStandardMaterial({ color: "#D5CCBE", map: texSets.cardstockCream.map, roughness: 0.92 })
  );
  fgTerrace.position.set(0, STAGE.groundY - 1.82, 1.68);
  fgTerrace.castShadow = true;
  fgTerrace.receiveShadow = true;
  groundGroup.add(fgTerrace);

  // Tactile Slate-Paper Runway Deck — EXACT top surface at y = STAGE.groundY (-1.650)
  const runwayTex = texSets.runway.map;
  const runwayThick = 0.14;
  const runwayMesh = new THREE.Mesh(
    new THREE.BoxGeometry(18, runwayThick, 1.48),
    new THREE.MeshStandardMaterial({
      map: runwayTex,
      roughness: 0.88,
      metalness: 0.02,
    })
  );
  runwayMesh.position.set(0, STAGE.groundY - runwayThick * 0.5, 0.02);
  runwayMesh.receiveShadow = true;
  groundGroup.add(runwayMesh);

  // Brass & Vermilion miniature runway distance markers along rear edge
  const markers = [];
  const markerPostGeo = new THREE.BoxGeometry(0.14, 0.14, 0.04);
  const markerBaseGeo = new THREE.BoxGeometry(0.03, 0.10, 0.03);
  for (let i = 0; i < 8; i++) {
    const mGroup = new THREE.Group();
    const post = new THREE.Mesh(markerPostGeo, i % 2 === 0 ? matVermilion : matSlate);
    post.position.set(0, 0.14, 0);
    post.castShadow = true;
    const leg = new THREE.Mesh(markerBaseGeo, matBrass);
    leg.position.set(0, 0.05, 0);
    mGroup.add(post, leg);
    const bx = -7 + i * 2.0;
    mGroup.position.set(bx, STAGE.groundY, -0.68);
    groundGroup.add(mGroup);
    markers.push({ group: mGroup, baseX: bx });
  }

  // Soft Grounded Aircraft Contact Shadow Plane on Runway (shrinks & fades cleanly on liftoff!)
  const shadowCanvas = document.createElement("canvas");
  shadowCanvas.width = 256;
  shadowCanvas.height = 128;
  const sCtx = shadowCanvas.getContext("2d");
  const sGrad = sCtx.createRadialGradient(128, 64, 10, 128, 64, 118);
  sGrad.addColorStop(0, "rgba(24,37,50,0.52)");
  sGrad.addColorStop(0.55, "rgba(24,37,50,0.24)");
  sGrad.addColorStop(1, "rgba(24,37,50,0.0)");
  sCtx.fillStyle = sGrad;
  sCtx.fillRect(0, 0, 256, 128);
  const contactShadowTex = new THREE.CanvasTexture(shadowCanvas);
  const contactShadowMat = new THREE.MeshBasicMaterial({
    map: contactShadowTex,
    transparent: true,
    opacity: 0.85,
    depthWrite: false,
  });
  const contactShadow = new THREE.Mesh(new THREE.PlaneGeometry(3.5, 1.05), contactShadowMat);
  contactShadow.rotation.x = -Math.PI * 0.5;
  contactShadow.position.set(0, STAGE.groundY + 0.008, 0.04);
  groundGroup.add(contactShadow);

  // =========================================================================
  // STAGE B: Wind-Tunnel Prussian-Slate Test Chamber & 2 Physical Manometers (S3, S4)
  // =========================================================================
  const chamberStage = new THREE.Group();
  chamberStage.name = "stage_chamber";
  root.add(chamberStage);

  const chamberBack = new THREE.Mesh(
    new THREE.PlaneGeometry(14.5, 18.5),
    new THREE.MeshStandardMaterial({
      map: texSets.chamberGrid,
      roughness: 0.88,
      metalness: 0.04,
    })
  );
  chamberBack.position.set(0, 0.2, STAGE.z.chamberBack);
  chamberBack.receiveShadow = true;
  chamberStage.add(chamberBack);

  // Sculpted Brass & Slate Proscenium Frame around wind-tunnel test window
  const frameZ = STAGE.z.chamberFrame;
  const barTop = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.14, 0.22), matBrass);
  barTop.position.set(0, 4.05, frameZ);
  const barBot = new THREE.Mesh(new THREE.BoxGeometry(5.6, 0.14, 0.22), matBrass);
  barBot.position.set(0, -2.75, frameZ);
  const barLeft = new THREE.Mesh(new THREE.BoxGeometry(0.16, 7.0, 0.22), matBrass);
  barLeft.position.set(-2.38, 0.65, frameZ);
  const barRight = new THREE.Mesh(new THREE.BoxGeometry(0.16, 7.0, 0.22), matBrass);
  barRight.position.set(2.38, 0.65, frameZ);
  chamberStage.add(barTop, barBot, barLeft, barRight);

  // Wind-tunnel intake honeycomb vane bars along left edge (subtle laboratory craft detail)
  for (let i = 0; i < 9; i++) {
    const vy = lerp(-1.85, 2.65, i / 8);
    const vane = new THREE.Mesh(new THREE.BoxGeometry(0.32, 0.025, 0.55), matBrass);
    vane.position.set(-2.22, vy, -0.65);
    chamberStage.add(vane);
  }

  // Physical Brass Manometer Pressure Gauge Builder (2 gauges: upper low-pressure, lower high-pressure)
  function createManometer(accentHex, labelSign) {
    const g = new THREE.Group();

    // Turned brass casing + outer bezel
    const casing = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.44, 0.14, 32), matBrass);
    casing.rotation.x = Math.PI * 0.5;
    casing.castShadow = true;
    g.add(casing);

    const bezel = new THREE.Mesh(new THREE.TorusGeometry(0.41, 0.036, 14, 32), matBrass);
    bezel.position.set(0, 0, 0.07);
    g.add(bezel);

    // Cream dial face with crisp radial ticks baked onto canvas
    const dc = document.createElement("canvas");
    dc.width = 256;
    dc.height = 256;
    const ctx = dc.getContext("2d");
    ctx.fillStyle = PALETTE.paperCream;
    ctx.fillRect(0, 0, 256, 256);

    // Subtle colored pressure zone arc
    ctx.strokeStyle = accentHex;
    ctx.lineWidth = 14;
    ctx.beginPath();
    if (labelSign < 0) {
      // Low-pressure zone on left side of gauge
      ctx.arc(128, 128, 92, Math.PI * 0.80, Math.PI * 1.42, false);
    } else {
      // High-pressure zone on right side of gauge
      ctx.arc(128, 128, 92, Math.PI * 1.58, Math.PI * 2.20, false);
    }
    ctx.stroke();

    // Crisp calibration ticks
    for (let i = 0; i <= 12; i++) {
      const a = Math.PI * 0.78 + (i / 12) * Math.PI * 1.44;
      const major = i % 3 === 0;
      const r0 = major ? 74 : 84;
      const r1 = 104;
      ctx.strokeStyle = PALETTE.inkDark;
      ctx.lineWidth = major ? 4 : 2;
      ctx.beginPath();
      ctx.moveTo(128 + Math.cos(a) * r0, 128 + Math.sin(a) * r0);
      ctx.lineTo(128 + Math.cos(a) * r1, 128 + Math.sin(a) * r1);
      ctx.stroke();
    }

    // Center "hPa" micro-text
    ctx.fillStyle = PALETTE.inkDark;
    ctx.font = "600 22px monospace";
    ctx.textAlign = "center";
    ctx.fillText("hPa", 128, 186);

    const dialTex = new THREE.CanvasTexture(dc);
    dialTex.colorSpace = THREE.SRGBColorSpace;
    const dial = new THREE.Mesh(
      new THREE.CircleGeometry(0.39, 32),
      new THREE.MeshStandardMaterial({ map: dialTex, roughness: 0.78 })
    );
    dial.position.set(0, 0, 0.074);
    g.add(dial);

    // Pivoting indicator needle
    const needlePivot = new THREE.Group();
    needlePivot.position.set(0, 0, 0.092);
    const needleMesh = new THREE.Mesh(
      new THREE.BoxGeometry(0.026, 0.29, 0.014),
      new THREE.MeshStandardMaterial({ color: accentHex, roughness: 0.4 })
    );
    needleMesh.position.set(0, 0.11, 0);
    needlePivot.add(needleMesh);

    const cap = new THREE.Mesh(new THREE.CylinderGeometry(0.044, 0.044, 0.025, 16), matBrass);
    cap.rotation.x = Math.PI * 0.5;
    needlePivot.add(cap);
    g.add(needlePivot);

    return { group: g, needlePivot };
  }

  // Mounted on foreground museum instrument plane (z = +0.55) so airflow ribbons glide cleanly BEHIND the dials!
  const upperGauge = createManometer(PALETTE.lowPressure, -1);
  upperGauge.group.position.set(1.18, 2.38, 0.55);
  chamberStage.add(upperGauge.group);

  const lowerGauge = createManometer(PALETTE.highPressure, 1);
  lowerGauge.group.position.set(-1.28, -1.16, 0.55);
  chamberStage.add(lowerGauge.group);

  // =========================================================================
  // FOREGROUND NATIVE TRANSITION: Brass Wind-Tunnel Calibration Louvers
  // =========================================================================
  const louverGroup = new THREE.Group();
  louverGroup.position.set(0, 0.3, STAGE.z.louvers);
  root.add(louverGroup);

  const louvers = [];
  const slatCount = 9;
  const slatW = 0.72;
  const slatGeo = new THREE.BoxGeometry(slatW, 14.0, 0.045);
  const slatTrimGeo = new THREE.BoxGeometry(0.04, 14.0, 0.056);

  for (let i = 0; i < slatCount; i++) {
    const slatPivot = new THREE.Group();
    const sx = lerp(-2.75, 2.75, i / (slatCount - 1));
    slatPivot.position.set(sx, 0, 0);

    const panel = new THREE.Mesh(slatGeo, i % 2 === 0 ? matSlate : matCreamPaper);
    const trimL = new THREE.Mesh(slatTrimGeo, matBrass);
    trimL.position.set(-slatW * 0.48, 0, 0);
    const trimR = new THREE.Mesh(slatTrimGeo, matBrass);
    trimR.position.set(slatW * 0.48, 0, 0);
    slatPivot.add(panel, trimL, trimR);
    louverGroup.add(slatPivot);
    louvers.push({ pivot: slatPivot, idx: i });
  }

  function updateOutdoor({
    visible = true,
    t = 0,
    runwayDist = 0,
    altitude = 0,
    aircraftX = 0,
  } = {}) {
    outdoorStage.visible = visible;
    if (!visible) return;

    // Scroll runway dashed markings proportionally to ground travel distance
    runwayTex.offset.x = -(runwayDist * 0.14) % 1;

    // Scroll runway edge markers along +X (aircraft moves -X)
    for (const m of markers) {
      const span = 16;
      const wrapped = (((m.baseX + runwayDist * 1.15 + 8) % span) + span) % span - 8;
      m.group.position.x = wrapped;
    }

    // Parallax clouds drift smoothly left -> right (+X)
    for (const c of clouds) {
      const span = 12.5;
      const drift = t * 0.25 * c.speed + runwayDist * 0.12 * c.speed;
      const wrappedX = (((c.baseX + drift + 6.25) % span) + span) % span - 6.25;
      c.mesh.position.x = wrappedX;
    }

    // Ground stays planted at world Y; contact shadow follows aircraft X and softens/shrinks with altitude
    const altFade = clamp(1 - altitude / 2.6, 0, 1);
    contactShadow.position.x = aircraftX;
    contactShadow.scale.set(lerp(0.62, 1.0, altFade), lerp(0.55, 1.0, altFade), 1);
    contactShadowMat.opacity = altFade * 0.85;
  }

  function updateChamber({
    visible = false,
    gaugesReveal = 0, // 0..1 pop/slide-in of brass manometers
    upperPressureDelta = 0, // 0 = neutral (straight up), -1 = low pressure (swings left/CCW)
    lowerPressureDelta = 0, // 0 = neutral, +1 = high pressure (swings right/CW)
  } = {}) {
    chamberStage.visible = visible;
    if (!visible) return;

    const gVis = gaugesReveal > 0.02;
    upperGauge.group.visible = gVis;
    lowerGauge.group.visible = gVis;
    if (gVis) {
      const s = clamp(gaugesReveal, 0.001, 1);
      upperGauge.group.scale.setScalar(s);
      lowerGauge.group.scale.setScalar(s);
      // Needle rotation: +Z is CCW (left = low pressure), -Z is CW (right = high pressure)
      upperGauge.needlePivot.rotation.z = -upperPressureDelta * 1.42;
      lowerGauge.needlePivot.rotation.z = -lowerPressureDelta * 1.42;
    }
  }

  /**
   * louverClose in [0, 1]: 0 = completely open (invisible), 1 = completely closed solid brass/cardstock curtain.
   */
  function updateLouvers(louverClose = 0) {
    const active = louverClose > 0.01;
    louverGroup.visible = active;
    if (!active) return;

    for (const lv of louvers) {
      // Staggered wave across slats for crisp mechanical shutter feel
      const stagger = (lv.idx / (slatCount - 1)) * 0.24;
      const local = clamp((louverClose * 1.24 - stagger) / 1.0, 0, 1);
      // At local=0 rotated 90deg edge-on; at local=1 rotated 0deg flat facing camera
      lv.pivot.rotation.y = (1 - local) * (Math.PI * 0.5);
    }
  }

  return { root, outdoorStage, chamberStage, upperGauge, lowerGauge, updateOutdoor, updateChamber, updateLouvers };
}
