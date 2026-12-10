// Tally の数学の芯の形の決まり（正しさの確かめではない。正しさは Tally の外の Assure が確かめる）。
// Core（src/core）と Present（src/present）の境目（2026-12-10、渡辺さん「計算エンジンと、それをどのように使うかのエンジンは分けて考える」）。
// 確かめる対象：向きが片方だけ（present は calc を使い、calc は present を読まない）・見せ方が自分で計算しない（浮動小数の丸めや算術を持たない）。
// 想定する故障：計算の側が表示の都合（桁・印）を持ち込む／見せ方の側が toFixed や Math.round で別の丸めをする。
// 見つけ方：src/core と src/present のファイルの import と、見せ方の中の数の操作を読む。
import { readdirSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { describe, expect, it } from "vitest";

const SRC = join(__dirname, "..", "src");
const filesIn = (dir: string) =>
  readdirSync(join(SRC, dir))
    .filter((f: string) => f.endsWith(".ts"))
    .map((f: string) => join(SRC, dir, f));
const imports = (p: string) => [...readFileSync(p, "utf8").matchAll(/from\s+["']([^"']+)["']/g)].map((m) => m[1]!);
const code = (p: string) =>
  readFileSync(p, "utf8")
    .replace(/\/\/.*$/gm, "")
    .replace(/\/\*[\s\S]*?\*\//g, "");

describe("計算と見せ方の境目", () => {
  it("計算エンジンは見せ方を読まない（calc の中から present を import しない）", () => {
    for (const p of filesIn("core")) for (const s of imports(p)) expect(s, `${p} → ${s}`).not.toMatch(/present/);
  });
  it("芯は骨格（@tally/tally の型だけ）と、任せたライブラリ（fraction.js）のほかは読まない", () => {
    const allowed = /^\.\.?\/|^fraction\.js$/;
    for (const d of ["core", "present"]) for (const p of filesIn(d)) for (const s of imports(p)) expect(s, `${p} → ${s}`).toMatch(allowed);
  });
  it("見せ方は計算エンジンだけを読む（calc 以外の計算の部品を直に読まない）", () => {
    for (const p of filesIn("present"))
      for (const s of imports(p)) expect(s, `${p} → ${s}`).toMatch(/^\.\.\/core\/|^\.\//);
  });
  it("見せ方は自分で丸め・計算をしない（toFixed・toPrecision・Math.・parseFloat・Number( を使わない）", () => {
    for (const p of filesIn("present"))
      expect(code(p), p).not.toMatch(/toFixed\(|toPrecision\(|Math\.|parseFloat\(|Number\(/);
  });
});

describe("対応表（src/spec.ts）", () => {
  // 想定する故障：芯が骨格の実装（評価の仕組み）を読み、骨格と芯の向きが両方になる／対応表が約束の一覧に無い id を名乗る（台帳の via が宙に浮く）。
  it("骨格からは型だけを読む（import type）。ほかは芯の中の相対の import だけ", () => {
    const src = readFileSync(join(SRC, "spec.ts"), "utf8");
    for (const m of src.matchAll(/^import\s+(type\s+)?[^;]*?from\s+"([^"]+)"/gm)) {
      if (m[2] === "@tally/tally") expect(m[1], "骨格は import type で読む").toBeTruthy();
      else expect(m[2]).toMatch(/^\.\//);
    }
  });
});

