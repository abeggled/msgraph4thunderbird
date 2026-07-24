// build.js
// Einfaches Build-Skript auf Basis von esbuild. Bündelt die ES-Module aus
// src/background und src/options zu je einer Bundle-Datei (Thunderbird
// WebExtensions unterstützen keine nativen ES-Module in background scripts).

const esbuild = require("esbuild");
const fs = require("fs");
const path = require("path");

const watch = process.argv.includes("--watch");
const SRC = path.join(__dirname, "src");
const DIST = path.join(__dirname, "dist");

const entries = [
  { in: "background/background.js", out: "background/background.bundle.js" },
  { in: "options/options.js", out: "options/options.bundle.js" },
];

function copyStatic() {
  const staticFiles = [
    "manifest.json",
    "options/options.html",
    "options/options.css",
  ];
  for (const rel of staticFiles) {
    const from = path.join(SRC, rel);
    const to = path.join(DIST, rel);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.copyFileSync(from, to);
  }

  const iconsSrc = path.join(SRC, "icons");
  const iconsDist = path.join(DIST, "icons");
  fs.mkdirSync(iconsDist, { recursive: true });
  if (fs.existsSync(iconsSrc)) {
    for (const file of fs.readdirSync(iconsSrc)) {
      fs.copyFileSync(path.join(iconsSrc, file), path.join(iconsDist, file));
    }
  }
}

async function build() {
  copyStatic();

  const ctx = await esbuild.context({
    entryPoints: entries.map((e) => path.join(SRC, e.in)),
    outbase: SRC,
    outdir: DIST,
    entryNames: "[dir]/[name].bundle",
    bundle: true,
    format: "iife",
    target: "firefox115",
    sourcemap: true,
    logLevel: "info",
  });

  if (watch) {
    await ctx.watch();
    console.log("Watching for changes…");
  } else {
    await ctx.rebuild();
    await ctx.dispose();
    console.log(`Build fertig -> ${DIST}`);
  }
}

build().catch((err) => {
  console.error(err);
  process.exit(1);
});
