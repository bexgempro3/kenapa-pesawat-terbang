import * as THREE from "three";
import { EffectComposer } from "three/addons/postprocessing/EffectComposer.js";
import { RenderPass } from "three/addons/postprocessing/RenderPass.js";
import { GTAOPass } from "three/addons/postprocessing/GTAOPass.js";
import { OutputPass } from "three/addons/postprocessing/OutputPass.js";

import { HEIGHT, PALETTE, STAGE, WIDTH } from "./config.js";
import {
  createAluminumSet,
  createBirchWoodSet,
  createBrassSet,
  createCardstockSet,
  createChamberGridTexture,
  createRunwayPaperSet,
  createSkyBackdropTexture,
} from "./textures.js";
import { createAircraft } from "./assets/aircraft.js";
import { createAirfoil } from "./assets/airfoil.js";
import { createAirflowSystem } from "./assets/airflow.js";
import { createStages } from "./assets/stage.js";
import { DUR, EV, evalTimeline } from "./timeline.js";
import { createOverlay2D, parseVtt } from "./overlay2d.js";

/**
 * Build a custom daylight aviation studio environment dome baked via PMREMGenerator
 * so brushed aluminum, satin brass, and matte paper receive natural reflections & fill.
 */
function buildStudioEnvironment(renderer) {
  const pmrem = new THREE.PMREMGenerator(renderer);
  const envScene = new THREE.Scene();

  // Soft daylight sky-to-parchment dome
  const domeGeo = new THREE.SphereGeometry(20, 24, 16);
  const domeMat = new THREE.ShaderMaterial({
    side: THREE.BackSide,
    uniforms: {
      topColor: { value: new THREE.Color("#DCE8F2") },
      midColor: { value: new THREE.Color("#F4EFE6") },
      botColor: { value: new THREE.Color("#B8AEA0") },
    },
    vertexShader: `
      varying vec3 vPos;
      void main() {
        vPos = position;
        gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
      }
    `,
    fragmentShader: `
      uniform vec3 topColor;
      uniform vec3 midColor;
      uniform vec3 botColor;
      varying vec3 vPos;
      void main() {
        float h = normalize(vPos).y;
        vec3 col = h >= 0.0 ? mix(midColor, topColor, pow(h, 0.7)) : mix(midColor, botColor, pow(-h, 0.8));
        gl_FragColor = vec4(col, 1.0);
      }
    `,
  });
  envScene.add(new THREE.Mesh(domeGeo, domeMat));

  // Two motivated studio softboxes for crisp brass & aluminum rim speculars
  const sb1 = new THREE.Mesh(
    new THREE.PlaneGeometry(8, 5),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(2.2, 2.1, 1.95), side: THREE.DoubleSide })
  );
  sb1.position.set(-7, 9, 8);
  sb1.lookAt(0, 0, 0);
  envScene.add(sb1);

  const sb2 = new THREE.Mesh(
    new THREE.PlaneGeometry(7, 4),
    new THREE.MeshBasicMaterial({ color: new THREE.Color(1.25, 1.45, 1.7), side: THREE.DoubleSide })
  );
  sb2.position.set(9, 4, 6);
  sb2.lookAt(0, 0, 0);
  envScene.add(sb2);

  const rt = pmrem.fromScene(envScene, 0.04);
  pmrem.dispose();
  return rt.texture;
}

async function init() {
  const params = new URLSearchParams(window.location.search);
  const qaMode = params.get("qa") === "1";

  // Wait for self-hosted fonts + load VTT captions
  await document.fonts.ready;
  let vttText = "";
  try {
    const res = await fetch("./audio/subtitles.vtt");
    if (res.ok) vttText = await res.text();
  } catch (err) {
    console.warn("Could not load subtitles.vtt:", err);
  }
  const vttCues = parseVtt(vttText);

  const glCanvas = document.getElementById("gl");
  const hudCanvas = document.getElementById("hud");
  glCanvas.width = WIDTH;
  glCanvas.height = HEIGHT;
  hudCanvas.width = WIDTH;
  hudCanvas.height = HEIGHT;

  // 1. WebGL2 Renderer + Studio IBL + HDR MSAA Post-Processing Pipeline (per STYLE.md §2)
  const renderer = new THREE.WebGLRenderer({
    canvas: glCanvas,
    antialias: true,
    powerPreference: "high-performance",
    preserveDrawingBuffer: true,
  });
  renderer.setSize(WIDTH, HEIGHT, false);
  renderer.setPixelRatio(1);
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.04;
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFSoftShadowMap;

  const scene = new THREE.Scene();
  scene.background = new THREE.Color(PALETTE.skyMid);
  scene.environment = buildStudioEnvironment(renderer);

  const camera = new THREE.PerspectiveCamera(32, WIDTH / HEIGHT, 0.1, 60);
  camera.position.set(0, 0, 13.5);

  // Studio Daylight Lighting Rig (1 primary soft-shadow directional key + 1 cool sky rim/fill)
  const hemi = new THREE.HemisphereLight("#EBF2F8", "#C8BEB0", 0.55);
  scene.add(hemi);

  const keyLight = new THREE.DirectionalLight("#FFF6E8", 2.05);
  keyLight.position.set(-4.8, 8.8, 9.6);
  keyLight.castShadow = true;
  keyLight.shadow.mapSize.set(2048, 2048);
  keyLight.shadow.camera.near = 1.5;
  keyLight.shadow.camera.far = 26;
  keyLight.shadow.camera.left = -6.5;
  keyLight.shadow.camera.right = 6.5;
  keyLight.shadow.camera.top = 7.5;
  keyLight.shadow.camera.bottom = -5.5;
  keyLight.shadow.bias = -0.0004;
  keyLight.shadow.normalBias = 0.022;
  scene.add(keyLight);

  const rimLight = new THREE.DirectionalLight("#B7D4EC", 0.68);
  rimLight.position.set(6.5, 3.2, 5.0);
  scene.add(rimLight);

  // WebGL2 HDR MSAA RenderTarget -> RenderPass -> GTAOPass -> OutputPass
  const rt = new THREE.WebGLRenderTarget(WIDTH, HEIGHT, {
    type: THREE.HalfFloatType,
    samples: 4,
  });
  const composer = new EffectComposer(renderer, rt);
  const renderPass = new RenderPass(scene, camera);
  composer.addPass(renderPass);

  const gtaoPass = new GTAOPass(scene, camera, WIDTH, HEIGHT);
  gtaoPass.output = GTAOPass.OUTPUT.Default;
  gtaoPass.updateGtaoMaterial({
    radius: 0.42,
    distanceExponent: 1.4,
    thickness: 0.9,
    scale: 1.05,
    samples: 12,
  });
  gtaoPass.updatePdMaterial({
    lumaPhi: 8,
    depthPhi: 2,
    normalPhi: 3,
    radius: 4,
    rings: 2,
    samples: 12,
  });
  composer.addPass(gtaoPass);
  composer.addPass(new OutputPass());

  // 2. Pre-bake all procedural PBR textures once
  const texSets = {
    cardstockCream: createCardstockSet(PALETTE.paperCream, 101, 2),
    cardstockWhite: createCardstockSet("#FAF7F1", 107, 2),
    aluminum: createAluminumSet(PALETTE.aluminum, 202),
    birch: createBirchWoodSet(303),
    brass: createBrassSet(404),
    runway: createRunwayPaperSet(505),
    chamberGrid: createChamberGridTexture(606),
    skyBackdrop: createSkyBackdropTexture(707),
  };

  // 3. Instantiate all modular 2.5D hero assets & stages
  const stages = createStages(texSets);
  const aircraft = createAircraft(texSets);
  const airfoil = createAirfoil(texSets);
  const airflow = createAirflowSystem();
  scene.add(stages.root, aircraft.root, airfoil.root, airflow.root);

  // Neutral studio turntable platform (used ONLY inside window.renderAsset for Asset QA sheets)
  const assetStudio = new THREE.Group();
  assetStudio.visible = false;
  const studioFloor = new THREE.Mesh(
    new THREE.CylinderGeometry(3.2, 3.2, 0.08, 48),
    new THREE.MeshStandardMaterial({ color: "#EAE4DA", roughness: 0.88 })
  );
  studioFloor.position.set(0, STAGE.groundY - 0.04, 0);
  studioFloor.receiveShadow = true;
  assetStudio.add(studioFloor);
  scene.add(assetStudio);

  const overlay = createOverlay2D(hudCanvas, vttCues, { qaMode });

  // =========================================================================
  // Pure Order-Independent Renderer: window.render(t)
  // =========================================================================
  function renderFrame(rawT) {
    assetStudio.visible = false;
    const st = evalTimeline(rawT);

    // Update background anchor color
    scene.background.set(st.inChamber ? PALETTE.chamberBg : PALETTE.skyMid);

    // Update stages
    stages.updateOutdoor({
      visible: !st.inChamber,
      t: st.t,
      runwayDist: st.stage.runwayDist,
      altitude: st.aircraft.altitude,
      aircraftX: st.aircraft.x,
    });
    stages.updateChamber({
      visible: st.inChamber,
      gaugesReveal: st.stage.gaugesReveal,
      upperPressureDelta: st.stage.upperPressureDelta,
      lowerPressureDelta: st.stage.lowerPressureDelta,
    });
    stages.updateLouvers(st.louverClose);

    // Update hero aircraft
    aircraft.root.visible = st.aircraft.visible;
    if (st.aircraft.visible) {
      aircraft.update(st.aircraft);
    }

    // Update hero NACA 2412 airfoil
    airfoil.root.visible = st.airfoil.visible;
    if (st.airfoil.visible) {
      airfoil.update(st.airfoil);
    }

    // Update 2.5D airflow systems
    airflow.updateTunnel({
      visible: st.airflow.tunnelVisible,
      t: st.t,
      flowOpacity: st.airflow.flowOpacity,
      speed: st.airflow.speed,
      aoaRad: st.airfoil.aoaRad,
      flapRad: st.airfoil.flapRad,
      liftOffset: st.airfoil.liftOffset,
      pressureColorStrength: st.airflow.pressureColorStrength,
      downwashEmphasis: st.airflow.downwashEmphasis,
    });
    airflow.updateOutdoor({
      visible: st.airflow.outdoorVisible,
      t: st.t,
      aircraftX: st.aircraft.x,
      aircraftY: STAGE.groundY + 0.58 + st.aircraft.altitude,
      pitchRad: st.aircraft.pitchRad,
      thrust: st.airflow.thrust,
      airSpeed: st.airflow.airSpeed,
      vortexStrength: st.airflow.vortexStrength,
      downwashVis: st.airflow.downwashVis,
    });

    // Update camera + follow shadow frustum smoothly during sky climb
    camera.fov = st.camera.fov;
    camera.position.set(st.camera.x, st.camera.y, st.camera.z);
    camera.lookAt(st.camera.lookX, st.camera.lookY, 0);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);

    const focusY = st.inChamber ? 0.3 : st.aircraft.altitude * 0.85;
    keyLight.position.set(-4.8, 8.8 + focusY, 9.6);
    keyLight.target.position.set(0, focusY, 0);
    keyLight.target.updateMatrixWorld();

    // Render 3D WebGL2 HDR MSAA + GTAO -> sRGB
    composer.render();

    // Render synchronized Canvas 2D overlay (diegetic vectors + VTT subtitles)
    overlay.render(st, camera, aircraft.anchors, airfoil.anchors, {
      upperGauge: stages.upperGauge,
      lowerGauge: stages.lowerGauge,
    });
  }

  // =========================================================================
  // Neutral-Light Asset QA Viewer: window.renderAsset(asset, view)
  // =========================================================================
  function renderAsset(assetName, viewName = "three-quarter") {
    stages.outdoorStage.visible = false;
    stages.chamberStage.visible = false;
    stages.updateLouvers(0);
    airflow.updateTunnel({ visible: false });
    airflow.updateOutdoor({ visible: false });
    assetStudio.visible = true;
    scene.background.set("#E4DFD6");

    const ctx2d = hudCanvas.getContext("2d");
    ctx2d.clearRect(0, 0, WIDTH, HEIGHT);

    const isAircraft = assetName === "aircraft";
    aircraft.root.visible = isAircraft;
    airfoil.root.visible = !isAircraft;

    let targetY = -1.0;
    if (isAircraft) {
      aircraft.update({
        x: 0,
        altitude: 0,
        pitchRad: 0,
        flapRad: viewName === "detail" ? 0.36 : 0.0,
        gearRetract: 0,
        fanAngle: 0.4,
      });
      studioFloor.position.set(0, STAGE.groundY - 0.04, 0);
      targetY = -1.05;
    } else {
      airfoil.update({
        aoaRad: 0.14,
        flapRad: viewName === "detail" ? 0.30 : 0.0,
        peel: viewName === "front" ? 0.0 : viewName === "detail" ? 0.72 : 0.55,
        liftOffset: 0,
        camberGlow: 0,
      });
      studioFloor.position.set(0, STAGE.airfoilCenterY - 0.95, 0);
      targetY = STAGE.airfoilCenterY;
    }

    const camPresets = {
      front: { pos: [-5.8, targetY + 0.35, 3.6], look: [0, targetY, 0], fov: 32 },
      "three-quarter": { pos: [-3.4, targetY + 1.15, 9.8], look: [0, targetY, 0], fov: 32 },
      side: { pos: [0.0, targetY + 0.15, 11.4], look: [0, targetY, 0], fov: 31 },
      detail: isAircraft
        ? { pos: [-1.1, targetY - 0.1, 4.9], look: [-0.15, targetY - 0.15, 0.35], fov: 30 }
        : { pos: [-1.6, targetY + 0.45, 6.2], look: [0.05, targetY, 0.1], fov: 30 },
    };
    const p = camPresets[viewName] || camPresets["three-quarter"];
    camera.fov = p.fov;
    camera.position.set(...p.pos);
    camera.lookAt(...p.look);
    camera.updateProjectionMatrix();

    keyLight.position.set(-4.5, 8.5, 9.5);
    keyLight.target.position.set(0, targetY, 0);
    keyLight.target.updateMatrixWorld();

    composer.render();

    // Small neutral studio caption for Asset QA sheet readability
    ctx2d.fillStyle = "rgba(24,37,50,0.78)";
    ctx2d.fillRect(24, 24, 286, 40);
    ctx2d.fillStyle = "#FAF6EE";
    ctx2d.font = '600 18px "IBM Plex Mono", monospace';
    ctx2d.fillText(`${assetName.toUpperCase()} · ${viewName}`, 40, 50);
  }

  // Expose strict Cinecode Page Contract
  window.DUR = DUR;
  window.EV = EV;
  window.render = renderFrame;
  window.renderAsset = renderAsset;

  // Render initial frame at t=0 so browser preview is never blank
  renderFrame(0);
  window.READY = true;
}

init().catch((err) => {
  console.error("Film init error:", err);
  throw err;
});
