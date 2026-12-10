// 関数の一覧の全部の ID を、独立な見本（test/fixtures/catalog-oracle.json）と照らす（保証の 1 段目を一覧の全部へ。2026-12-11）。
// 確かめる対象：callData の答え（ちょうどの数・根の混ざる数の小数第 20 位まで（見せ方の上限）・並び・断るか）。
// 想定する故障：決め方の取り違え（階級の端・四分位数・最頻値・刈り込みの個数・丸めの向き）、断るべき入力で値を返す／返すべき入力で断る、
//   ちょうどの数になるはずが近い値になる、ID を足したのに見本が無い。
// 見つけ方：見本は Tally のコードを読まずに定義の文から Python（fractions・decimal・statistics）で作った。既存の catalog.test.ts は旧ラボ（浮動小数）との一致で、こちらは厳密な見本。
// 見本の無い ID があれば止める（新しい ID を足したら、見本も足す）。
import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { CATALOG, callData, core, present, type Datum } from "../src";

type Ans = string | { approx: string } | { refused: true } | Ans[];
const doc = JSON.parse(readFileSync(new URL("./fixtures/catalog-oracle.json", import.meta.url), "utf8")) as {
  digits: number;
  ids: string[];
  cases: { id: string; args: (string | string[])[]; answer: Ans }[];
};

function same(got: Datum, want: Ans, where: string) {
  if (Array.isArray(want)) {
    expect(Array.isArray(got), `${where}：並びのはず`).toBe(true);
    const g = got as Datum[];
    expect(g.length, `${where}：並びの長さ`).toBe(want.length);
    want.forEach((w, i) => same(g[i]!, w, `${where}[${i}]`));
    return;
  }
  expect(Array.isArray(got), `${where}：数のはず`).toBe(false);
  const v = got as core.Value;
  if (typeof want === "string") {
    expect(v.kind, `${where}：ちょうどの数のはず`).toBe("exact");
    expect(core.toFraction((v as { value: core.Rational }).value), where).toBe(want);
    return;
  }
  if ("approx" in want) {
    expect(v.kind, `${where}：見本は有理数でない（ちょうどになるのはおかしい）`).not.toBe("exact");
    expect(present.fixed(v, doc.digits).text, where).toBe(want.approx);
  }
}

describe("一覧の全部の ID：独立な見本とちょうど一致する", () => {
  it("一覧の全部の ID に見本があり、見本の ID は全部一覧にある", () => {
    expect([...doc.ids].sort()).toEqual(CATALOG.map((e) => e.id).sort());
    for (const id of doc.ids) expect(doc.cases.filter((c) => c.id === id).length, id).toBeGreaterThanOrEqual(20);
  });
  for (const id of doc.ids) {
    it(id, () => {
      for (const c of doc.cases.filter((x) => x.id === id)) {
        const r = callData(c.id, c.args);
        const where = `${c.id}(${JSON.stringify(c.args)})`;
        if (typeof c.answer === "object" && !Array.isArray(c.answer) && "refused" in c.answer) {
          expect(r.ok, `${where}：断るはず${r.ok ? "" : ""}`).toBe(false);
          continue;
        }
        expect(r.ok, `${where}：${r.ok ? "" : r.reason}`).toBe(true);
        if (r.ok) same(r.value, c.answer, where);
      }
    });
  }
});
