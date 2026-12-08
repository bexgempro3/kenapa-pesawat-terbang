#!/usr/bin/env node
/**
 * Download all CC0 SFX listed in audio/sfx-manifest.json via scripts/sfx.mjs.
 */
import * as fs from "node:fs";
import * as path from "node:path";
import { execFileSync } from "node:child_process";

const manifestPath = path.resolve(process.argv[2] || "audio/sfx-manifest.json");
if (!fs.existsSync(manifestPath)) {
  console.log("No audio/sfx-manifest.json found; skipping CC0 fetch.");
  process.exit(0);
}

const items = JSON.parse(fs.readFileSync(manifestPath, "utf8"));
for (const item of items) {
  const outPath = path.resolve(item.out);
  if (fs.existsSync(outPath) && fs.statSync(outPath).size > 1024) {
    console.log(`Cached SFX: ${item.out}`);
    continue;
  }
  const args = [path.resolve("scripts/sfx.mjs"), "get"];
  if (item.url) {
    args.push("--url", item.url);
  } else if (item.query) {
    args.push(item.query);
    if (item.pick != null) args.push("--pick", String(item.pick));
  }
  args.push("--out", item.out);
  if (item.trim) args.push("--trim", item.trim);
  console.log(`Fetching SFX -> ${item.out}`);
  try {
    execFileSync("node", args, { stdio: "inherit" });
  } catch (err) {
    if (item.optional) {
      console.warn(`Optional SFX failed (${item.out}): ${err.message}`);
    } else {
      throw err;
    }
  }
}
