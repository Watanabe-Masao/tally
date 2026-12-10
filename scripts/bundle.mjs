// 使う側と Assure が読む束を作る：packages/<包み>/dist/<包み>.mjs（ESM・依存を中に含む）と、型の宣言 dist/types と <包み>.d.mts（.mjs の型）。
//   node scripts/bundle.mjs          作り直して書く
//   node scripts/bundle.mjs --check  今の元から作った束が、コミットした束と同じか（違えば止める）
import { build } from "rolldown";
import { execFileSync } from "node:child_process";
import { cpSync, existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync, mkdirSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, relative } from "node:path";

const PKGS = ["tally", "tally-math"];
const check = process.argv.includes("--check");
const HEAD = (p) => `// 生成物：packages/${p}/src から scripts/bundle.mjs で作る。手で直さない（npm run bundle）\n`;

function files(dir) {
  return readdirSync(dir).flatMap((f) => (statSync(join(dir, f)).isDirectory() ? files(join(dir, f)) : [join(dir, f)]));
}

let bad = 0;
for (const p of PKGS) {
  const out = mkdtempSync(join(tmpdir(), "tally-"));
  try {
    const r = await build({ input: `packages/${p}/bundle/${p}.ts`, output: { format: "esm" }, write: false, logLevel: "silent" });
    writeFileSync(join(out, `${p}.mjs`), HEAD(p) + r.output[0].code);
    execFileSync("npx", ["tsc", "-p", `packages/${p}/tsconfig.json`, "--noEmit", "false", "--declaration", "--emitDeclarationOnly", "--rootDir", `packages/${p}/src`, "--outDir", join(out, "types")], { stdio: "inherit" });
    writeFileSync(join(out, `${p}.d.mts`), `${HEAD(p)}export * from "./types/index";\n`);
    const dist = `packages/${p}/dist`;
    if (check) {
      for (const f of files(out)) {
        const rel = relative(out, f), have = join(dist, rel);
        if (!existsSync(have) || readFileSync(have, "utf8") !== readFileSync(f, "utf8")) { console.error(`✗ ${have} が元と違う（npm run bundle）`); bad++; }
      }
    } else {
      rmSync(dist, { recursive: true, force: true });
      mkdirSync(dist, { recursive: true });
      cpSync(out, dist, { recursive: true });
      console.log(`${dist}/${p}.mjs ${readFileSync(join(dist, `${p}.mjs`), "utf8").length} 字`);
    }
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
}
if (bad) process.exit(1);
if (check) console.log("✓ 束は元と同じ");
