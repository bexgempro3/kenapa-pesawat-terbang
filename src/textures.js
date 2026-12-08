import * as THREE from "three";
import { mulberry32 } from "./math.js";
import { PALETTE } from "./config.js";

function makeCanvas(w, h) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c;
}

function finalizeTex(canvas, { repeatX = 1, repeatY = 1, srgb = true } = {}) {
  const tex = new THREE.CanvasTexture(canvas);
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeatX, repeatY);
  tex.colorSpace = srgb ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.anisotropy = 4;
  tex.needsUpdate = true;
  return tex;
}

function hexToRgb(hex) {
  const c = new THREE.Color(hex);
  return { r: Math.round(c.r * 255), g: Math.round(c.g * 255), b: Math.round(c.b * 255) };
}

/**
 * Tactile 350gsm cotton cardstock texture set (map + roughnessMap + bumpMap).
 */
export function createCardstockSet(baseHex = PALETTE.paperCream, seed = 101, repeat = 2) {
  const size = 512;
  const rng = mulberry32(seed);
  const { r, g, b } = hexToRgb(baseHex);

  const colC = makeCanvas(size, size);
  const colCtx = colC.getContext("2d");
  colCtx.fillStyle = baseHex;
  colCtx.fillRect(0, 0, size, size);

  const bmpC = makeCanvas(size, size);
  const bmpCtx = bmpC.getContext("2d");
  bmpCtx.fillStyle = "#808080";
  bmpCtx.fillRect(0, 0, size, size);

  const rghC = makeCanvas(size, size);
  const rghCtx = rghC.getContext("2d");
  rghCtx.fillStyle = "#e6e6e6"; // ~0.90 matte paper roughness
  rghCtx.fillRect(0, 0, size, size);

  // Soft cloudy paper pulp mottling
  for (let i = 0; i < 420; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const rad = 14 + rng() * 44;
    const delta = (rng() - 0.5) * 10;
    colCtx.fillStyle = `rgba(${Math.max(0, Math.min(255, r + delta))},${Math.max(0, Math.min(255, g + delta))},${Math.max(0, Math.min(255, b + delta))},0.12)`;
    colCtx.beginPath();
    colCtx.arc(x, y, rad, 0, Math.PI * 2);
    colCtx.fill();

    const bv = Math.round(128 + delta * 1.8);
    bmpCtx.fillStyle = `rgba(${bv},${bv},${bv},0.16)`;
    bmpCtx.beginPath();
    bmpCtx.arc(x, y, rad * 0.7, 0, Math.PI * 2);
    bmpCtx.fill();
  }

  // Fine cotton rag micro-fibers
  for (let i = 0; i < 1600; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const len = 4 + rng() * 14;
    const ang = rng() * Math.PI * 2;
    const light = rng() > 0.5;
    colCtx.strokeStyle = light ? "rgba(255,252,246,0.16)" : "rgba(95,86,74,0.09)";
    colCtx.lineWidth = 0.7 + rng() * 0.8;
    colCtx.beginPath();
    colCtx.moveTo(x, y);
    colCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    colCtx.stroke();

    bmpCtx.strokeStyle = light ? "rgba(180,180,180,0.22)" : "rgba(85,85,85,0.20)";
    bmpCtx.lineWidth = 0.8;
    bmpCtx.beginPath();
    bmpCtx.moveTo(x, y);
    bmpCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    bmpCtx.stroke();

    const rv = light ? 222 : 244;
    rghCtx.strokeStyle = `rgba(${rv},${rv},${rv},0.25)`;
    rghCtx.beginPath();
    rghCtx.moveTo(x, y);
    rghCtx.lineTo(x + Math.cos(ang) * len, y + Math.sin(ang) * len);
    rghCtx.stroke();
  }

  return {
    map: finalizeTex(colC, { repeatX: repeat, repeatY: repeat, srgb: true }),
    bumpMap: finalizeTex(bmpC, { repeatX: repeat, repeatY: repeat, srgb: false }),
    roughnessMap: finalizeTex(rghC, { repeatX: repeat, repeatY: repeat, srgb: false }),
  };
}

/**
 * Riveted matte aviation aluminum skin with brushed grain & recessed panel lines.
 */
export function createAluminumSet(baseHex = PALETTE.aluminum, seed = 202) {
  const size = 512;
  const rng = mulberry32(seed);

  const colC = makeCanvas(size, size);
  const colCtx = colC.getContext("2d");
  colCtx.fillStyle = baseHex;
  colCtx.fillRect(0, 0, size, size);

  const bmpC = makeCanvas(size, size);
  const bmpCtx = bmpC.getContext("2d");
  bmpCtx.fillStyle = "#808080";
  bmpCtx.fillRect(0, 0, size, size);

  const rghC = makeCanvas(size, size);
  const rghCtx = rghC.getContext("2d");
  rghCtx.fillStyle = "#888888"; // ~0.53 matte-satin brushed finish
  rghCtx.fillRect(0, 0, size, size);

  // Subtle horizontal brushed sheen streaks
  for (let i = 0; i < 1400; i++) {
    const y = rng() * size;
    const x = rng() * size;
    const w = 24 + rng() * 140;
    const light = rng() > 0.48;
    colCtx.fillStyle = light ? "rgba(255,253,248,0.08)" : "rgba(60,68,78,0.055)";
    colCtx.fillRect(x, y, w, 1.2);
    rghCtx.fillStyle = light ? "rgba(112,112,112,0.16)" : "rgba(156,156,156,0.16)";
    rghCtx.fillRect(x, y, w, 1.4);
  }

  // Panel seams & rivet rows
  const seamXs = [128, 256, 384];
  const seamYs = [170, 342];

  colCtx.strokeStyle = "rgba(44,54,66,0.22)";
  colCtx.lineWidth = 1.5;
  bmpCtx.strokeStyle = "rgba(38,38,38,0.75)";
  bmpCtx.lineWidth = 2.0;

  for (const sx of seamXs) {
    colCtx.beginPath();
    colCtx.moveTo(sx, 0);
    colCtx.lineTo(sx, size);
    colCtx.stroke();
    bmpCtx.beginPath();
    bmpCtx.moveTo(sx, 0);
    bmpCtx.lineTo(sx, size);
    bmpCtx.stroke();

    // Rivet lines flanking panel seam
    for (let y = 10; y < size; y += 22) {
      for (const off of [-7, 7]) {
        colCtx.fillStyle = "rgba(40,48,58,0.24)";
        colCtx.beginPath();
        colCtx.arc(sx + off, y, 2.0, 0, Math.PI * 2);
        colCtx.fill();

        colCtx.fillStyle = "rgba(255,255,255,0.35)";
        colCtx.beginPath();
        colCtx.arc(sx + off - 0.7, y - 0.7, 1.0, 0, Math.PI * 2);
        colCtx.fill();

        bmpCtx.fillStyle = "#c8c8c8";
        bmpCtx.beginPath();
        bmpCtx.arc(sx + off, y, 2.2, 0, Math.PI * 2);
        bmpCtx.fill();
      }
    }
  }

  for (const sy of seamYs) {
    colCtx.beginPath();
    colCtx.moveTo(0, sy);
    colCtx.lineTo(size, sy);
    colCtx.stroke();
    bmpCtx.beginPath();
    bmpCtx.moveTo(0, sy);
    bmpCtx.lineTo(size, sy);
    bmpCtx.stroke();
  }

  return {
    map: finalizeTex(colC, { repeatX: 1, repeatY: 1, srgb: true }),
    bumpMap: finalizeTex(bmpC, { repeatX: 1, repeatY: 1, srgb: false }),
    roughnessMap: finalizeTex(rghC, { repeatX: 1, repeatY: 1, srgb: false }),
  };
}

/**
 * Laminated birch / balsa model-making wood for cutaway airfoil ribs.
 */
export function createBirchWoodSet(seed = 303) {
  const size = 512;
  const rng = mulberry32(seed);

  const colC = makeCanvas(size, size);
  const colCtx = colC.getContext("2d");
  colCtx.fillStyle = PALETTE.birchWood;
  colCtx.fillRect(0, 0, size, size);

  const bmpC = makeCanvas(size, size);
  const bmpCtx = bmpC.getContext("2d");
  bmpCtx.fillStyle = "#808080";
  bmpCtx.fillRect(0, 0, size, size);

  // Subtle wavy wood grain bands
  for (let y = 0; y < size; y += 3) {
    const wave = Math.sin(y * 0.045) * 8 + Math.sin(y * 0.13) * 3;
    const tone = (Math.sin((y + wave) * 0.18) + 1) * 0.5;
    colCtx.fillStyle = tone > 0.5 ? "rgba(155,120,76,0.13)" : "rgba(248,236,214,0.11)";
    colCtx.fillRect(0, y, size, 3);
    const bv = Math.round(115 + tone * 26);
    bmpCtx.fillStyle = `rgb(${bv},${bv},${bv})`;
    bmpCtx.fillRect(0, y, size, 2);
  }

  for (let i = 0; i < 650; i++) {
    const x = rng() * size;
    const y = rng() * size;
    const w = 18 + rng() * 90;
    colCtx.fillStyle = rng() > 0.5 ? "rgba(130,98,58,0.10)" : "rgba(252,242,224,0.09)";
    colCtx.fillRect(x, y, w, 1.3);
  }

  return {
    map: finalizeTex(colC, { repeatX: 1, repeatY: 1, srgb: true }),
    bumpMap: finalizeTex(bmpC, { repeatX: 1, repeatY: 1, srgb: false }),
  };
}

/**
 * Satin machined brass texture for louvers, pins, and gauges.
 */
export function createBrassSet(seed = 404) {
  const size = 256;
  const rng = mulberry32(seed);
  const colC = makeCanvas(size, size);
  const colCtx = colC.getContext("2d");
  colCtx.fillStyle = PALETTE.brass;
  colCtx.fillRect(0, 0, size, size);

  const rghC = makeCanvas(size, size);
  const rghCtx = rghC.getContext("2d");
  rghCtx.fillStyle = "#525252"; // ~0.32 satin brass
  rghCtx.fillRect(0, 0, size, size);

  for (let i = 0; i < 500; i++) {
    const y = rng() * size;
    colCtx.fillStyle = rng() > 0.5 ? "rgba(255,236,180,0.10)" : "rgba(85,62,22,0.08)";
    colCtx.fillRect(0, y, size, 1.2);
    rghCtx.fillStyle = rng() > 0.5 ? "rgba(68,68,68,0.22)" : "rgba(104,104,104,0.22)";
    rghCtx.fillRect(0, y, size, 1.2);
  }

  return {
    map: finalizeTex(colC, { repeatX: 1, repeatY: 1, srgb: true }),
    roughnessMap: finalizeTex(rghC, { repeatX: 1, repeatY: 1, srgb: false }),
  };
}

/**
 * Tactile slate-paper runway strip texture with crisp dashed centerline & shoulder rules.
 */
export function createRunwayPaperSet(seed = 505) {
  const w = 1024;
  const h = 256;
  const rng = mulberry32(seed);

  const colC = makeCanvas(w, h);
  const ctx = colC.getContext("2d");
  ctx.fillStyle = PALETTE.runwaySlate;
  ctx.fillRect(0, 0, w, h);

  // Subtle paper pulp grain across asphalt cardstock
  for (let i = 0; i < 2400; i++) {
    const x = rng() * w;
    const y = rng() * h;
    ctx.fillStyle = rng() > 0.5 ? "rgba(255,250,242,0.045)" : "rgba(18,26,34,0.08)";
    ctx.fillRect(x, y, 2 + rng() * 6, 1.4);
  }

  // Crisp aviation shoulder stripes
  ctx.fillStyle = "rgba(243,237,226,0.82)";
  ctx.fillRect(0, 18, w, 6);
  ctx.fillRect(0, h - 24, w, 6);

  // Subtle tick marks along edge
  ctx.fillStyle = "rgba(243,237,226,0.35)";
  for (let x = 0; x < w; x += 64) {
    ctx.fillRect(x, 32, 4, 14);
    ctx.fillRect(x, h - 46, 4, 14);
  }

  // Centerline dashes
  ctx.fillStyle = PALETTE.runwayMark;
  for (let x = 24; x < w; x += 128) {
    ctx.fillRect(x, h * 0.5 - 6, 72, 12);
  }

  return {
    map: finalizeTex(colC, { repeatX: 4, repeatY: 1, srgb: true }),
  };
}

/**
 * Wind-tunnel Prussian slate drafting chamber backing with fine engraved grid.
 */
export function createChamberGridTexture(seed = 606) {
  const w = 1024;
  const h = 1024;
  const rng = mulberry32(seed);
  const c = makeCanvas(w, h);
  const ctx = c.getContext("2d");

  const grad = ctx.createRadialGradient(w * 0.5, h * 0.44, 60, w * 0.5, h * 0.48, w * 0.72);
  grad.addColorStop(0, "#273D51");
  grad.addColorStop(0.62, "#1D2F40");
  grad.addColorStop(1, "#14212E");
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Subtle paper/blueprint grain
  for (let i = 0; i < 3200; i++) {
    const x = rng() * w;
    const y = rng() * h;
    ctx.fillStyle = rng() > 0.5 ? "rgba(220,235,248,0.025)" : "rgba(8,14,20,0.04)";
    ctx.fillRect(x, y, 2 + rng() * 5, 1.5);
  }

  // Fine technical millimeter grid
  ctx.strokeStyle = "rgba(186, 212, 232, 0.065)";
  ctx.lineWidth = 1;
  for (let i = 0; i <= w; i += 32) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, h);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(w, i);
    ctx.stroke();
  }

  // Major 128px drafting lines
  ctx.strokeStyle = "rgba(184, 146, 74, 0.14)";
  ctx.lineWidth = 1.5;
  for (let i = 0; i <= w; i += 128) {
    ctx.beginPath();
    ctx.moveTo(i, 0);
    ctx.lineTo(i, h);
    ctx.stroke();
    ctx.beginPath();
    ctx.moveTo(0, i);
    ctx.lineTo(w, i);
    ctx.stroke();
  }

  // Subtle calibration crosshair ticks
  ctx.strokeStyle = "rgba(212, 179, 106, 0.28)";
  ctx.lineWidth = 1.5;
  for (let x = 128; x < w; x += 256) {
    for (let y = 128; y < h; y += 256) {
      ctx.beginPath();
      ctx.moveTo(x - 8, y);
      ctx.lineTo(x + 8, y);
      ctx.moveTo(x, y - 8);
      ctx.lineTo(x, y + 8);
      ctx.stroke();
    }
  }

  return finalizeTex(c, { repeatX: 1, repeatY: 1, srgb: true });
}

/**
 * Sunlit layered cotton-paper daylight sky gradient backdrop.
 */
export function createSkyBackdropTexture(seed = 707) {
  const w = 512;
  const h = 1024;
  const rng = mulberry32(seed);
  const c = makeCanvas(w, h);
  const ctx = c.getContext("2d");

  const grad = ctx.createLinearGradient(0, 0, 0, h);
  grad.addColorStop(0.0, "#B8CEE0");
  grad.addColorStop(0.32, PALETTE.skyMid);
  grad.addColorStop(0.68, "#EAE6DD");
  grad.addColorStop(1.0, PALETTE.skyHorizon);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, w, h);

  // Soft sunlit glow upper-left
  const sun = ctx.createRadialGradient(w * 0.25, h * 0.20, 10, w * 0.25, h * 0.20, w * 0.9);
  sun.addColorStop(0, "rgba(255, 249, 236, 0.42)");
  sun.addColorStop(1, "rgba(255, 249, 236, 0.0)");
  ctx.fillStyle = sun;
  ctx.fillRect(0, 0, w, h);

  // Subtle archival paper fibers so sky feels tactile, never banded digital gradient
  for (let i = 0; i < 2500; i++) {
    const x = rng() * w;
    const y = rng() * h;
    ctx.fillStyle = rng() > 0.5 ? "rgba(255,253,248,0.08)" : "rgba(95,112,128,0.035)";
    ctx.fillRect(x, y, 2 + rng() * 10, 1.2);
  }

  return finalizeTex(c, { repeatX: 1, repeatY: 1, srgb: true });
}
