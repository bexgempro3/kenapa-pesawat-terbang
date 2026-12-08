import * as THREE from "three";
import { HEIGHT, PALETTE, WIDTH } from "./config.js";
import { clamp, lerp } from "./math.js";

/**
 * Parse WebVTT cues once at init so rendered cinema subtitles match audio/subtitles.vtt verbatim.
 */
export function parseVtt(text) {
  const cues = [];
  const blocks = String(text || "").replace(/\r/g, "").split(/\n\n+/);
  const toSec = (s) => {
    const m = s.trim().match(/(?:(\d+):)?(\d+):(\d+(?:\.\d+)?)/);
    if (!m) return 0;
    return Number(m[1] || 0) * 3600 + Number(m[2]) * 60 + Number(m[3]);
  };
  for (const b of blocks) {
    const lines = b.split("\n").map((l) => l.trim()).filter(Boolean);
    const arrowIdx = lines.findIndex((l) => l.includes("-->"));
    if (arrowIdx < 0) continue;
    const [a, c] = lines[arrowIdx].split("-->");
    const caption = lines.slice(arrowIdx + 1).join(" ").trim();
    if (!caption) continue;
    cues.push({ start: toSec(a), end: toSec(c), text: caption });
  }
  return cues;
}

function wrapText(ctx, text, maxW) {
  const words = text.split(/\s+/);
  const lines = [];
  let cur = "";
  for (const w of words) {
    const test = cur ? `${cur} ${w}` : w;
    if (ctx.measureText(test).width > maxW && cur) {
      lines.push(cur);
      cur = w;
    } else {
      cur = test;
    }
  }
  if (cur) lines.push(cur);
  return lines;
}

/**
 * Medium-native Swiss aviation drafting 2D overlay:
 * - World-pinned force vectors, angle-of-attack protractor lines, and pressure callouts
 * - Integrated editorial opening title & unboxed cinema subtitles (y = 79% vertical safe area)
 * - Optional ?qa=1 timestamp badge for Contact-Sheet VTT verification
 */
export function createOverlay2D(canvas, vttCues, { qaMode = false } = {}) {
  const ctx = canvas.getContext("2d");
  const projVec = new THREE.Vector3();

  function projectObj(obj, camera) {
    obj.getWorldPosition(projVec);
    projVec.project(camera);
    return {
      x: (projVec.x * 0.5 + 0.5) * WIDTH,
      y: (-projVec.y * 0.5 + 0.5) * HEIGHT,
    };
  }

  function drawVectorArrow(x0, y0, x1, y1, color, alpha, { width = 5, head = 16, dashed = false } = {}) {
    if (alpha <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.strokeStyle = color;
    ctx.fillStyle = color;
    ctx.lineWidth = width;
    ctx.lineCap = "round";
    if (dashed) ctx.setLineDash([8, 6]);

    const dx = x1 - x0;
    const dy = y1 - y0;
    const len = Math.hypot(dx, dy);
    if (len < 6) {
      ctx.restore();
      return;
    }
    const ux = dx / len;
    const uy = dy / len;

    // Anchor brass dot at tail
    ctx.beginPath();
    ctx.arc(x0, y0, 4.5, 0, Math.PI * 2);
    ctx.fill();

    // Shaft stopping slightly before tip
    ctx.beginPath();
    ctx.moveTo(x0, y0);
    ctx.lineTo(x1 - ux * head * 0.65, y1 - uy * head * 0.65);
    ctx.stroke();

    // Crisp triangular drafting arrowhead
    ctx.setLineDash([]);
    ctx.beginPath();
    ctx.moveTo(x1, y1);
    ctx.lineTo(x1 - ux * head - uy * head * 0.52, y1 - uy * head + ux * head * 0.52);
    ctx.lineTo(x1 - ux * head + uy * head * 0.52, y1 - uy * head - ux * head * 0.52);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  function drawDraftingTag(x, y, title, subtitle, color, darkBg, alpha, align = "center") {
    if (alpha <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);
    ctx.textAlign = align;
    ctx.textBaseline = "middle";

    // Subtle unboxed legibility feather (matches STYLE.md — zero SaaS pill cards!)
    ctx.shadowColor = darkBg ? "rgba(14,24,34,0.85)" : "rgba(244,239,230,0.92)";
    ctx.shadowBlur = 10;

    ctx.font = '700 20px "IBM Plex Mono", monospace';
    ctx.fillStyle = color;
    ctx.fillText(title, x, y);

    if (subtitle) {
      ctx.font = '600 15px "Plus Jakarta Sans", sans-serif';
      ctx.fillStyle = darkBg ? "rgba(250,246,238,0.88)" : "rgba(24,37,50,0.82)";
      ctx.fillText(subtitle, x, y + 23);
    }
    ctx.restore();
  }

  function drawLeaderCallout(ax, ay, lx, ly, title, subtitle, color, darkBg, alpha) {
    if (alpha <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);

    // Anchor dot + thin hairline elbow
    ctx.fillStyle = PALETTE.brass;
    ctx.beginPath();
    ctx.arc(ax, ay, 4.5, 0, Math.PI * 2);
    ctx.fill();

    ctx.strokeStyle = darkBg ? "rgba(212,179,106,0.85)" : "rgba(24,37,50,0.55)";
    ctx.lineWidth = 1.6;
    ctx.beginPath();
    ctx.moveTo(ax, ay);
    ctx.lineTo(lx, ly);
    const dir = lx >= ax ? 1 : -1;
    ctx.lineTo(lx + dir * 24, ly);
    ctx.stroke();

    const align = dir > 0 ? "left" : "right";
    drawDraftingTag(lx + dir * 30, ly - 5, title, subtitle, color, darkBg, alpha, align);
    ctx.restore();
  }

  function drawTitleCard(alpha) {
    if (alpha <= 0.01) return;
    ctx.save();
    ctx.globalAlpha = clamp(alpha, 0, 1);
    const liftY = (1 - alpha) * -18;

    // Fine Swiss hairline rules framed cleanly in upper sky plane
    ctx.strokeStyle = "rgba(24, 37, 50, 0.28)";
    ctx.lineWidth = 1.4;
    ctx.beginPath();
    ctx.moveTo(116, 152 + liftY);
    ctx.lineTo(604, 152 + liftY);
    ctx.moveTo(116, 310 + liftY);
    ctx.lineTo(604, 310 + liftY);
    ctx.stroke();

    // Small vermilion index mark
    ctx.fillStyle = PALETTE.vermilion;
    ctx.fillRect(342, 148 + liftY, 36, 5);

    ctx.textAlign = "center";
    ctx.textBaseline = "middle";
    ctx.fillStyle = PALETTE.inkDark;
    ctx.font = '800 44px "Plus Jakarta Sans", sans-serif';
    ctx.fillText("KENAPA PESAWAT", WIDTH * 0.5, 206 + liftY);
    ctx.fillText("BISA TERBANG?", WIDTH * 0.5, 258 + liftY);

    ctx.font = '600 14px "IBM Plex Mono", monospace';
    ctx.fillStyle = "rgba(24, 37, 50, 0.65)";
    ctx.fillText("ATLAS AERODINAMIKA 2.5D  •  GAYA ANGKAT", WIDTH * 0.5, 336 + liftY);
    ctx.restore();
  }

  function drawSubtitle(t, darkBg) {
    // Keep subtitle readable cleanly within its cue span (+0.22s tail grace without colliding next cue)
    const cue = vttCues.find((c, i) => {
      const nextStart = i + 1 < vttCues.length ? vttCues[i + 1].start : 9999;
      const tail = Math.min(c.end + 0.20, nextStart - 0.04);
      return t >= c.start && t <= tail;
    });
    if (!cue) return;

    const fadeIn = clamp((t - cue.start) / 0.12, 0, 1);
    const fadeOut = clamp((cue.end + 0.20 - t) / 0.14, 0, 1);
    const alpha = Math.min(fadeIn, fadeOut);
    if (alpha <= 0.01) return;

    ctx.save();
    ctx.globalAlpha = alpha;
    ctx.font = '700 28px "Plus Jakarta Sans", sans-serif';
    ctx.textAlign = "center";
    ctx.textBaseline = "middle";

    const lines = wrapText(ctx, cue.text, WIDTH - 108);
    const lineH = 38;
    // Vertical 9:16 safe lower margin (y = 79% -> 1012px, safely above Reels/Shorts bottom UI!)
    const baseY = HEIGHT * 0.79 - ((lines.length - 1) * lineH) * 0.5;

    for (let i = 0; i < lines.length; i++) {
      const ly = baseY + i * lineH;
      // Unboxed high-contrast cinema lettering (clean outline halo, zero SaaS box!)
      ctx.lineJoin = "round";
      ctx.lineWidth = 7;
      ctx.strokeStyle = darkBg ? "rgba(18, 30, 42, 0.88)" : "rgba(244, 239, 230, 0.94)";
      ctx.strokeText(lines[i], WIDTH * 0.5, ly);

      ctx.fillStyle = darkBg ? PALETTE.inkLight : PALETTE.inkDark;
      ctx.fillText(lines[i], WIDTH * 0.5, ly);
    }
    ctx.restore();
  }

  function render(state, camera, aircraftAnchors, airfoilAnchors, stageGauges) {
    ctx.clearRect(0, 0, WIDTH, HEIGHT);
    const ov = state.overlays;
    const darkBg = ov.darkBg;

    // 1. Opening Title (S1)
    drawTitleCard(ov.titleAlpha);

    // 2. S1 — Weight Vector (300 TON) anchored cleanly under aircraft belly with generous gap above subtitle
    if (ov.weightVec > 0.01 && state.aircraft.visible) {
      const c = projectObj(aircraftAnchors.center, camera);
      const len = 112 * ov.weightVec;
      drawVectorArrow(c.x, c.y + 46, c.x, c.y + 46 + len, PALETTE.vermilion, ov.weightVec, { width: 6, head: 18 });
      drawDraftingTag(c.x, c.y + 72 + len, "BERAT · 300 TON", "Gaya Gravitasi (Weight)", PALETTE.vermilion, false, ov.weightVec);
    }

    // 3. S2 — Thrust (left) vs Drag (right) placed cleanly inside vertical 9:16 margins (above fuselage)
    if (ov.thrustVec > 0.01 && state.aircraft.visible) {
      const nose = projectObj(aircraftAnchors.nose, camera);
      const len = 136 * ov.thrustVec;
      const yA = nose.y - 122;
      const xStart = clamp(nose.x + 150, 210, WIDTH - 140);
      drawVectorArrow(xStart, yA, xStart - len, yA, PALETTE.vermilion, ov.thrustVec, { width: 6, head: 18 });
      drawDraftingTag(xStart - len * 0.5, yA - 44, "THRUST", "Dorongan Mesin Jet", PALETTE.vermilion, false, ov.thrustVec);
    }
    if (ov.dragVec > 0.01 && state.aircraft.visible) {
      const tail = projectObj(aircraftAnchors.tail, camera);
      const len = 104 * ov.dragVec;
      const yA = tail.y - 178;
      const xStart = clamp(tail.x - 165, 360, WIDTH - 165);
      drawVectorArrow(xStart, yA, xStart + len, yA, PALETTE.slateDark, ov.dragVec * 0.90, { width: 4.5, head: 15, dashed: true });
      drawDraftingTag(xStart + len * 0.45, yA - 42, "DRAG", "Hambatan Udara", PALETTE.slateDark, false, ov.dragVec * 0.92);
    }

    // 4. S3 — Airfoil Camber & Angle of Attack Protractor Etching
    if (ov.camberLabel > 0.01 && state.airfoil.visible) {
      const top = projectObj(airfoilAnchors.upperMid, camera);
      drawLeaderCallout(top.x, top.y - 10, top.x + 36, top.y - 108, "PERMUKAAN MELENGKUNG", "Profil NACA 2412", PALETTE.lowPressureLight, true, ov.camberLabel);
    }
    if (ov.aoaArc > 0.01 && state.airfoil.visible) {
      const piv = projectObj(airfoilAnchors.pivot, camera);
      const te = projectObj(airfoilAnchors.trailingEdge, camera);
      ctx.save();
      ctx.globalAlpha = ov.aoaArc;
      // Horizontal airflow reference hairline
      ctx.strokeStyle = "rgba(250,246,238,0.45)";
      ctx.setLineDash([6, 6]);
      ctx.lineWidth = 1.6;
      ctx.beginPath();
      ctx.moveTo(piv.x - 115, piv.y);
      ctx.lineTo(te.x + 48, piv.y);
      ctx.stroke();

      // Chord line following tilted airfoil
      ctx.setLineDash([]);
      ctx.strokeStyle = PALETTE.brassBright;
      ctx.lineWidth = 2.2;
      ctx.beginPath();
      ctx.moveTo(piv.x, piv.y);
      ctx.lineTo(te.x + 28, te.y);
      ctx.stroke();

      // Angle arc
      const ang = Math.atan2(te.y - piv.y, te.x - piv.x);
      ctx.beginPath();
      ctx.arc(piv.x, piv.y, 138, 0, ang, false);
      ctx.stroke();
      ctx.restore();

      drawDraftingTag(
        piv.x + 178,
        piv.y + 84,
        `SUDUT SERANG α = ${ov.aoaDeg.toFixed(1)}°`,
        "Angle of Attack",
        PALETTE.brassBright,
        true,
        ov.aoaArc
      );
    }

    // 5. S4 — Signature Shot: Downwash (Action) + Lift (Reaction) + Pressure Gauges (zero overlap & zero clipping!)
    if (ov.downwashVec > 0.01 && state.airfoil.visible) {
      const te = projectObj(airfoilAnchors.trailingEdge, camera);
      const len = 132 * ov.downwashVec;
      const sx = Math.min(te.x + 8, WIDTH - 92);
      const ex = Math.min(sx + 48, WIDTH - 44);
      drawVectorArrow(sx, te.y + 12, ex, te.y + 12 + len, PALETTE.highPressure, ov.downwashVec, { width: 6, head: 18 });
      drawDraftingTag(WIDTH - 40, te.y + len + 48, "DOWNWASH", "Udara Dibelokkan ke Bawah", "#F07B59", true, ov.downwashVec, "right");
    }
    if (ov.reactionLiftVec > 0.01 && state.airfoil.visible) {
      const top = projectObj(airfoilAnchors.upperMid, camera);
      const len = 152 * ov.reactionLiftVec;
      const lx = Math.max(175, top.x - 36);
      drawVectorArrow(lx, top.y - 18, lx, top.y - 18 - len, PALETTE.lowPressureLight, ov.reactionLiftVec, { width: 7, head: 20 });
      drawDraftingTag(lx, top.y - 58 - len, "GAYA ANGKAT (LIFT)", "Reaksi Dorong ke Atas", "#7AD0EE", true, ov.reactionLiftVec);
    }
    if (ov.lowPressLabel > 0.01 && state.airfoil.visible) {
      const gUp = projectObj(stageGauges.upperGauge.group, camera);
      drawDraftingTag(gUp.x - 10, gUp.y - 122, "TEKANAN RENDAH", "Aliran Atas Lebih Cepat", "#7AD0EE", true, ov.lowPressLabel, "center");
    }
    if (ov.highPressLabel > 0.01 && state.airfoil.visible) {
      const gLo = projectObj(stageGauges.lowerGauge.group, camera);
      // Placed cleanly to the right of lower brass gauge and clear of vertical brass rail & y=79% subtitle!
      drawDraftingTag(gLo.x + 114, gLo.y - 8, "TEKANAN TINGGI", "Menyangga dari Bawah", "#F07B59", true, ov.highPressLabel, "left");
    }

    // 6. S5 — Flap Callout (clear in open sky above wing, zero tail overlap) & Lift > Weight Balance on Liftoff
    if (ov.flapLabel > 0.01 && state.aircraft.visible) {
      const fl = projectObj(aircraftAnchors.flapTip, camera);
      drawLeaderCallout(fl.x, fl.y, fl.x - 54, fl.y - 168, "FLAP TURUN 24°", "Memperdalam Lengkungan", PALETTE.vermilion, false, ov.flapLabel);
    }
    if (ov.takeoffBalance > 0.01 && state.aircraft.visible) {
      const c = projectObj(aircraftAnchors.center, camera);
      const wLen = 104 * ov.takeoffBalance;
      const lLen = 104 * ov.liftRatio * ov.takeoffBalance;
      drawVectorArrow(c.x, c.y - 46, c.x, c.y - 46 - lLen, PALETTE.lowPressure, ov.takeoffBalance, { width: 7, head: 20 });
      drawDraftingTag(c.x, c.y - 80 - lLen, "LIFT", "Melampaui Berat", PALETTE.lowPressure, false, ov.takeoffBalance);

      drawVectorArrow(c.x, c.y + 52, c.x, c.y + 52 + wLen, PALETTE.vermilion, ov.takeoffBalance * 0.85, { width: 5, head: 15, dashed: true });
      drawDraftingTag(c.x, c.y + 80 + wLen, "WEIGHT", null, PALETTE.vermilion, false, ov.takeoffBalance * 0.85);
    }

    // 7. S6 — Crisp closing editorial sign-off hairline
    if (ov.outroCaption > 0.01) {
      ctx.save();
      ctx.globalAlpha = ov.outroCaption * 0.88;
      ctx.strokeStyle = "rgba(24, 37, 50, 0.34)";
      ctx.lineWidth = 1.4;
      ctx.beginPath();
      ctx.moveTo(190, 148);
      ctx.lineTo(530, 148);
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.font = '700 16px "IBM Plex Mono", monospace';
      ctx.fillStyle = PALETTE.inkDark;
      ctx.fillText("AKSI KE BAWAH  →  REAKSI KE ATAS", WIDTH * 0.5, 174);
      ctx.restore();
    }

    // 8. Unboxed Cinema Subtitles (always clear of hero action at y = 79%)
    drawSubtitle(state.t, darkBg);

    // 9. Optional ?qa=1 Timestamp Stamp for Contact-Sheet VTT Sync Audit
    if (qaMode) {
      ctx.save();
      ctx.fillStyle = "rgba(20, 30, 40, 0.78)";
      ctx.fillRect(WIDTH - 168, 18, 150, 36);
      ctx.fillStyle = "#FAF6EE";
      ctx.font = '600 17px "IBM Plex Mono", monospace';
      ctx.textAlign = "right";
      ctx.textBaseline = "middle";
      ctx.fillText(`t=${state.t.toFixed(2)}s ${state.shot}`, WIDTH - 28, 36);
      ctx.restore();
    }
  }

  return { render };
}
