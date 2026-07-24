// package-xpi.js
// Packt den Inhalt von dist/ als installierbare .xpi (= ZIP mit anderer
// Endung) für Thunderbird. Nutzt Node's eingebautes zlib nicht direkt,
// sondern ruft das System-"zip"-Kommando auf, um Ordnerstrukturen simpel
// beizubehalten.

const { execSync } = require("child_process");
const path = require("path");
const fs = require("fs");

const DIST = path.join(__dirname, "..", "dist");
const OUT_DIR = path.join(__dirname, "..", "web-ext-artifacts");
const pkg = require("../package.json");

if (!fs.existsSync(DIST)) {
  console.error("dist/ fehlt - bitte zuerst 'npm run build' ausführen.");
  process.exit(1);
}

fs.mkdirSync(OUT_DIR, { recursive: true });
const outFile = path.join(OUT_DIR, `msgraph4thunderbird-${pkg.version}.xpi`);

if (fs.existsSync(outFile)) fs.unlinkSync(outFile);

execSync(`cd "${DIST}" && zip -r -X "${outFile}" .`, { stdio: "inherit" });
console.log(`Paket erstellt: ${outFile}`);
