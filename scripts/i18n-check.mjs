// Lists every t("…") / tr("…") / msg("…") text in the code that has no English or Portuguese translation yet,
// and translations whose Spanish text no longer appears in the code. Usage: npm run i18n:check [-- --json]
import { readFileSync, readdirSync, statSync } from "node:fs";
import { join } from "node:path";

const ROOTS = ["components", "routes", "lib"];
const CALL = /\b(?:t|tr|msg)\(\s*"((?:[^"\\]|\\.)*)"/g;

function walk(dir, out = []) {
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) walk(p, out);
    else if (/\.(tsx?|jsx?)$/.test(name) && !p.includes(join("lib", "i18n"))) out.push(p);
  }
  return out;
}

function dictKeys(file) {
  const src = readFileSync(file, "utf8");
  const keys = new Set();
  for (const m of src.matchAll(/^\s*"((?:[^"\\]|\\.)*)"\s*:/gm)) keys.add(JSON.parse(`"${m[1]}"`));
  return keys;
}

const used = new Map();
for (const root of ROOTS) {
  for (const file of walk(root)) {
    for (const m of readFileSync(file, "utf8").matchAll(CALL)) {
      const text = JSON.parse(`"${m[1]}"`);
      if (!used.has(text)) used.set(text, file);
    }
  }
}

const result = {};
for (const lang of ["en", "pt"]) {
  const have = dictKeys(join("lib", "i18n", `${lang}.ts`));
  result[lang] = {
    missing: [...used.keys()].filter((k) => !have.has(k)),
    unused: [...have].filter((k) => !used.has(k)),
  };
}

if (process.argv.includes("--json")) {
  console.log(JSON.stringify(result, null, 2));
} else {
  console.log(`${used.size} textos traducibles en el código.`);
  for (const [lang, r] of Object.entries(result)) {
    console.log(`\n${lang}: ${r.missing.length} sin traducir, ${r.unused.length} traducciones que ya no se usan`);
    for (const k of r.missing.slice(0, 40)) console.log(`  - ${JSON.stringify(k)}  (${used.get(k)})`);
    if (r.missing.length > 40) console.log(`  … y ${r.missing.length - 40} más`);
  }
}
process.exitCode = result.en.missing.length || result.pt.missing.length ? 1 : 0;
