// Tally の数学の芯の約束の一覧（promises/core.json）の形の決まり（正しさの確かめではない）。
// 想定する故障：芯の関数と約束の一覧が食い違う（約束の無い関数・関数の無い約束）／約束の文を変えたのに fingerprint を作り直さない
// （関所は fingerprint で証明が今の約束のものかを見るので、古いまま通ってしまう）。
import { createHash } from "node:crypto";
import { expect, it } from "vitest";
import list from "../promises/core.json";
import { core, OPS, present } from "../src";

type P = { id: string; definition: string; convention?: string; domain: string; accuracy: string; fingerprint: string };
const promises = list.promises as P[];
const fnNames = (ns: object, prefix: string) =>
  Object.keys(ns)
    .filter((k) => typeof (ns as Record<string, unknown>)[k] === "function")
    .map((k) => `${prefix}.${k}`);

it("芯と見せ方の関数は全部約束があり、約束は全部関数がある", () => {
  expect(promises.map((p) => p.id).sort()).toEqual([...fnNames(core, "core"), ...fnNames(present, "present")].sort());
});

it("fingerprint は約束の文（id・定義・決め方・定義域・精度を改行でつないだもの）の sha256 の先頭 16 字", () => {
  for (const p of promises) {
    const text = [p.id, p.definition, p.convention ?? "", p.domain, p.accuracy].join("\n");
    expect(createHash("sha256").update(text).digest("hex").slice(0, 16), p.id).toBe(p.fingerprint);
  }
});

it("対応表の演算は、どれも約束の一覧にある約束を名乗る", () => {
  const ids = new Set(promises.map((p) => p.id));
  for (const [name, op] of Object.entries(OPS)) if (op) expect(ids.has(op.promise), `${name} → ${op.promise}`).toBe(true);
});
