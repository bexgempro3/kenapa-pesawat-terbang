#!/usr/bin/env node
/**
 * Render still frames or FFmpeg Contact Sheets from an index.html film
 * (window.READY, window.render(t), optional window.renderAsset(asset, view))
 * inside a single Playwright browser session.
 *
 * Usage:
 *   # Plan JSON mode (Look-Dev / Asset QA / Scene & Motion QA)
 *   node still.mjs <filmDir> --plan out/qa/plan.json [--only scenes,motion] [--size 1280x720] [--angle backend]
 *
 *   # Direct CLI mode
 *   node still.mjs <filmDir> [t1 t2 ...] [--range a:b:step] [--count N]
 *     [--size 1280x720] [--scale 0.5] [--quality 90]
 *     [--out out/qa/frames] [--sheet out/qa/contact.jpg] [--cols 3]
 *     [--q key=val] [--angle metal|gl|vulkan|swiftshader|swangle|default]
 */

import * as fs from "node:fs";
import * as os from "node:os";
import * as path from "node:path";
import { execFileSync } from "node:child_process";
import { loadPlaywright, openFilmPage, parseSize, startServer } from "./_page.mjs";

function parseArgs(argv) {
  const flags = {};
  const pos = [];
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a.startsWith("--")) {
      const k = a.slice(2);
      const next = argv[i + 1];
      const isBool = !next || next.startsWith("--");
      flags[k] = isBool ? true : next;
      if (!isBool) i++;
    } else {
      pos.push(a);
    }
  }
  return { flags, pos };
}

function expandRange(spec) {
  const parts = String(spec).split(":").map(Number);
  if (parts.length !== 3 || parts.some((n) => !Number.isFinite(n)) || parts[2] <= 0 || parts[1] < parts[0]) {
    throw new Error(`Invalid range "${spec}" (use start:end:step, e.g. 12:13:0.20)`);
  }
  const [a, b, step] = parts;
  const out = [];
  for (let t = a; t <= b + 1e-6; t += step) out.push(Number(t.toFixed(3)));
  return out;
}

function expandCount(count, dur) {
  const n = Number(count);
  if (!Number.isInteger(n) || n < 1) throw new Error("count must be a positive integer");
  if (!Number.isFinite(dur) || dur <= 0) throw new Error("count requires window.DUR > 0 on the page");
  if (n === 1) return [Number((dur * 0.5).toFixed(3))];
  const start = dur * 0.05;
  const span = dur * 0.87;
  return Array.from({ length: n }, (_, i) => Number((start + (span * i) / (n - 1)).toFixed(3)));
}

function validateTimes(arr, label) {
  const nums = arr.map(Number);
  if (nums.some((n) => !Number.isFinite(n) || n < 0)) {
    throw new Error(`Invalid timestamp in ${label}: values must be non-negative numbers.`);
  }
  return nums;
}

function sanitizeSlug(str) {
  return String(str).replace(/[^a-zA-Z0-9_-]+/g, "_").replace(/^_+|_+$/g, "") || "frame";
}

export function loadPlanJobs(planPath, onlyFlag) {
  const raw = JSON.parse(fs.readFileSync(planPath, "utf8"));
  const onlySet = onlyFlag
    ? new Set(String(onlyFlag).split(",").map((s) => s.trim()).filter(Boolean))
    : null;
  const jobs = [];

  for (const [section, val] of Object.entries(raw)) {
    if (section === "size" || section === "quality" || !val || typeof val !== "object") continue;
    if (onlySet && !onlySet.has(section)) continue;
    const entries = Array.isArray(val) ? val : [val];
    entries.forEach((item, idx) => {
      if (!item || typeof item !== "object" || Array.isArray(item)) {
        throw new Error(`Invalid entry in section "${section}" at index ${idx}`);
      }
      const name = entries.length > 1 ? `${section}[${idx}]` : section;
      jobs.push({
        name,
        asset: item.asset || null,
        views: Array.isArray(item.views) ? item.views.map(String) : null,
        frames: Array.isArray(item.frames) ? item.frames : null,
        range: item.range || null,
        count: item.count || null,
        sheet: item.sheet || null,
        out: item.out || (!item.sheet ? `out/qa/${section}` : null),
        scale: item.scale,
        cols: item.cols,
        query: item.query ?? item.q ?? "",
      });
    });
  }

  if (!jobs.length) {
    throw new Error(
      onlySet
        ? `No matching sections (${[...onlySet].join(", ")}) in ${planPath}`
        : `No render sections found in ${planPath}`
    );
  }
  return { size: raw.size, quality: raw.quality, jobs };
}

function stitchSheet(tmpDir, count, outFile, { width, scale = 0.5, cols }) {
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  const c = cols ? Math.max(1, Number(cols)) : count <= 4 ? 2 : 3;
  const r = Math.ceil(count / c);
  const tileW = Math.max(160, Math.round((width * Number(scale)) / 2) * 2);
  const pattern = path.join(tmpDir, "f_%03d.jpg");

  execFileSync(
    "ffmpeg",
    [
      "-y",
      "-loglevel",
      "error",
      "-start_number",
      "0",
      "-i",
      pattern,
      "-vf",
      `scale=${tileW}:-1,tile=${c}x${r}:margin=4:padding=4:color=0x111111`,
      "-q:v",
      "4",
      outFile,
    ],
    { stdio: "inherit" }
  );
  console.log(`Sheet (${c}x${r}, ${count} tiles) -> ${path.relative(process.cwd(), outFile)}`);
}

async function runJob(ctx, job, { filmDir, width, quality }) {
  const sheetFile = job.sheet ? path.resolve(filmDir, job.sheet) : null;
  const outDir = job.out ? path.resolve(filmDir, job.out) : null;
  if (outDir && !sheetFile) fs.mkdirSync(outDir, { recursive: true });

  const isAssetMode = Boolean(job.asset || job.views?.length);
  let steps = [];

  if (isAssetMode) {
    if (!job.asset || !job.views?.length) {
      throw new Error(`Section "${job.name}" using asset mode must specify both "asset" and non-empty "views".`);
    }
    const hasFn = await ctx.page.evaluate(() => typeof window.renderAsset === "function");
    if (!hasFn) {
      throw new Error(`Section "${job.name}" requires window.renderAsset(asset, view) to be defined in index.html.`);
    }
    steps = job.views.map((view) => ({
      kind: "asset",
      asset: job.asset,
      view,
      label: `${job.asset}:${view}`,
      fileSlug: `${sanitizeSlug(job.asset)}_${sanitizeSlug(view)}`,
    }));
  } else {
    const times = [];
    if (job.frames?.length) times.push(...validateTimes(job.frames, job.name));
    if (job.range) times.push(...expandRange(job.range));
    if (job.count) {
      const dur = await ctx.page.evaluate(() => Number(window.DUR));
      times.push(...expandCount(job.count, dur));
    }
    if (!times.length) {
      throw new Error(`Provide "frames", "range", or "count" for "${job.name}".`);
    }
    steps = times.map((t) => ({
      kind: "frame",
      t,
      label: `t=${t.toFixed(2)}s`,
      fileSlug: `t_${t.toFixed(2).replace(".", "_")}s`,
    }));
  }

  const tmpDir = sheetFile ? fs.mkdtempSync(path.join(os.tmpdir(), "cinecode-sheet-")) : null;
  try {
    for (let i = 0; i < steps.length; i++) {
      const s = steps[i];
      const t0 = Date.now();
      if (s.kind === "asset") {
        await ctx.page.evaluate(async ({ asset, view }) => {
          await window.renderAsset(asset, view);
        }, { asset: s.asset, view: s.view });
      } else {
        await ctx.page.evaluate(async (sec) => {
          await window.render(sec);
        }, s.t);
      }
      if (ctx.getFatal()) throw ctx.getFatal();

      const file = sheetFile
        ? path.join(tmpDir, `f_${String(i).padStart(3, "0")}.jpg`)
        : path.join(outDir, `${s.fileSlug}.jpg`);
      await ctx.page.screenshot({ path: file, type: "jpeg", quality });

      const lost = await ctx.glLost();
      if (lost) throw new Error(`WebGL context lost (${lost}) at ${s.label}. Try --angle swiftshader.`);

      const outInfo = sheetFile ? "" : ` -> ${path.relative(process.cwd(), file)}`;
      console.log(`[${job.name}] #${i} ${s.label}${outInfo} (${Date.now() - t0}ms)`);
    }

    if (sheetFile) {
      stitchSheet(tmpDir, steps.length, sheetFile, {
        width,
        scale: job.scale ?? 0.5,
        cols: job.cols,
      });
    }
  } finally {
    if (tmpDir) fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

async function main() {
  const { flags, pos } = parseArgs(process.argv.slice(2));
  if (flags.help || !pos.length) {
    console.log(
      "Usage:\n" +
        "  node still.mjs <filmDir> --plan out/qa/plan.json [--only scenes,motion] [--size 1280x720] [--angle backend]\n" +
        "  node still.mjs <filmDir> [t1 t2 ...] [--range a:b:step] [--count N] [--size 1280x720] [--scale 0.5] [--out dir] [--sheet out.jpg] [--cols N] [--q key=val] [--angle backend]"
    );
    process.exit(flags.help ? 0 : 2);
  }

  const filmDir = path.resolve(pos[0]);
  let sizeStr = flags.size || "1280x720";
  let quality = Number(flags.quality || 90);
  let jobs = [];

  if (flags.plan) {
    const loaded = loadPlanJobs(path.resolve(flags.plan), flags.only);
    if (!flags.size && loaded.size) sizeStr = loaded.size;
    if (!flags.quality && loaded.quality) quality = Number(loaded.quality);
    jobs = loaded.jobs;
  } else {
    const explicitTimes = pos.slice(1).map(Number);
    if (explicitTimes.some((n) => !Number.isFinite(n) || n < 0)) {
      throw new Error("Timestamps must be non-negative numbers in seconds.");
    }
    jobs = [
      {
        name: "still",
        asset: null,
        views: null,
        frames: explicitTimes.length ? explicitTimes : null,
        range: flags.range || null,
        count: flags.count || null,
        sheet: flags.sheet ? path.resolve(flags.sheet) : null,
        out: !flags.sheet ? path.resolve(flags.out || path.join(filmDir, "out/qa/frames")) : null,
        scale: flags.scale,
        cols: flags.cols,
        query: flags.q || "",
      },
    ];
  }

  const { width, height } = parseSize(sizeStr);
  quality = Math.max(10, Math.min(100, quality));

  const playwright = loadPlaywright(filmDir);
  const srv = await startServer(filmDir);
  let ctx = null;
  let activeQuery = null;

  try {
    for (const job of jobs) {
      const q = String(job.query || "");
      if (!ctx || activeQuery !== q) {
        if (ctx) await ctx.close();
        ctx = await openFilmPage(playwright, srv.url, {
          width,
          height,
          angle: flags.angle,
          query: q,
          quiet: activeQuery !== null,
        });
        activeQuery = q;
      }
      await runJob(ctx, job, { filmDir, width, quality });
    }
  } finally {
    if (ctx) await ctx.close();
    await srv.close();
  }
}

const isDirect = process.argv[1] && path.resolve(process.argv[1]) === path.resolve(new URL(import.meta.url).pathname);
if (isDirect) {
  main().catch((err) => {
    console.error(`Error: ${err.message}`);
    process.exit(1);
  });
}
