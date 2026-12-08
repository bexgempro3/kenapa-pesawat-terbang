#!/usr/bin/env node
/**
 * Render a disjoint frame range [start, end) to an H.264 MP4 chunk using Playwright + FFmpeg.
 * Designed for parallel GitHub Actions matrix chunk rendering and lossless `-f concat -c copy` merge.
 */

import * as fs from "node:fs";
import * as path from "node:path";
import { spawn } from "node:child_process";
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

async function main() {
  const { flags, pos } = parseArgs(process.argv.slice(2));
  if (!pos.length) {
    console.error("Usage: node render-chunk.mjs <filmDir> --start N --end M --out chunk.mp4 [--fps 24] [--size 720x1280] [--crf 22] [--preset fast] [--angle swiftshader]");
    process.exit(2);
  }

  const filmDir = path.resolve(pos[0]);
  const start = Number(flags.start);
  const end = Number(flags.end);
  const fps = Number(flags.fps || 24);
  const crf = String(flags.crf ?? 22);
  const preset = String(flags.preset || "fast");
  const { width, height } = parseSize(flags.size || "720x1280");
  const outPath = path.resolve(flags.out || path.join(filmDir, "out/chunks/chunk.mp4"));

  if (!Number.isInteger(start) || !Number.isInteger(end) || start < 0 || end <= start) {
    throw new Error(`Invalid frame range [${start}, ${end})`);
  }

  fs.mkdirSync(path.dirname(outPath), { recursive: true });
  const playwright = loadPlaywright(filmDir);
  const srv = await startServer(filmDir);
  const ctx = await openFilmPage(playwright, srv.url, {
    width,
    height,
    angle: flags.angle,
    query: flags.q || "",
  });

  const ff = spawn(
    "ffmpeg",
    [
      "-y",
      "-loglevel", "error",
      "-f", "image2pipe",
      "-framerate", String(fps),
      "-c:v", "mjpeg",
      "-i", "-",
      "-c:v", "libx264",
      "-preset", preset,
      "-crf", crf,
      "-pix_fmt", "yuv420p",
      "-r", String(fps),
      "-video_track_timescale", String(fps * 1000),
      "-movflags", "+faststart",
      outPath,
    ],
    { stdio: ["pipe", "inherit", "inherit"] }
  );

  let ffErr = null;
  const closed = new Promise((resolve) => {
    ff.on("error", (e) => {
      ffErr = e;
      resolve(-1);
    });
    ff.on("close", resolve);
  });
  ff.stdin.on("error", () => {
    ffErr ??= new Error("ffmpeg stdin closed early");
  });

  const t0 = Date.now();
  const count = end - start;
  console.log(`Chunk [${start}, ${end}) = ${count} frames @ ${fps}fps (${width}x${height}) -> ${path.relative(process.cwd(), outPath)}`);

  try {
    for (let f = start; f < end && !ffErr; f++) {
      await ctx.page.evaluate(async (sec) => {
        await window.render(sec);
      }, f / fps);

      if (ctx.getFatal()) throw ctx.getFatal();

      const buf = await ctx.page.screenshot({ type: "jpeg", quality: 95 });
      if (ffErr) break;
      if (!ff.stdin.write(buf)) {
        await Promise.race([new Promise((r) => ff.stdin.once("drain", r)), closed]);
      }

      const done = f - start + 1;
      if (done % 24 === 0 || f === end - 1) {
        const lost = await ctx.glLost();
        if (lost) throw new Error(`WebGL context lost (${lost}) at frame ${f}`);
        const sec = ((Date.now() - t0) / 1000).toFixed(1);
        console.log(`  frame ${done}/${count} (t=${(f / fps).toFixed(2)}s, ${sec}s elapsed)`);
      }
    }
  } finally {
    ff.stdin.end();
    const code = await closed;
    await ctx.close();
    await srv.close();
    if (ffErr || code !== 0) {
      throw ffErr || new Error(`ffmpeg exited with code ${code}`);
    }
  }

  const kb = (fs.statSync(outPath).size / 1024).toFixed(1);
  console.log(`Chunk done (${kb} KB, ${((Date.now() - t0) / 1000).toFixed(1)}s)`);
}

main().catch((err) => {
  console.error(`Error: ${err.message}`);
  process.exit(1);
});
