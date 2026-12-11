// 計算エンジンの芯（src/calc）を独立な見本と照らす（2026-12-10。計算エンジンの決まり）。
// 確かめる対象：合計・平均・中央値・四分位数・最頻値・範囲・偏差平方和・分散（n と n−1）・標準偏差・変動係数・幾何平均・調和平均・
//   四則・割合・百分率・増減率・指数と、その四捨五入（0〜4 桁の文字列と「丸めで値が変わったか」）。
// 想定する故障：浮動小数の誤差（0.1＋0.2）、丸めの境目で反対に転ぶ（2.675・−2.5）、分散の n と n−1 の取り違え、四分位数の決め方の違い、
//   根を浮動小数で取って 1 桁ずれる、「≈」の付け忘れ・付けすぎ、末尾の 0 を落とす。
// 見つけ方：期待値は packages/tally-math/scripts/core_oracle.py が Python の Fraction と Decimal で、このエンジンとは別に求めた値（fixtures/reference.json）。
//   有理数は "分子/分母" の文字列でちょうど一致、丸めは文字列と approx がちょうど一致（誤差の幅を設けない）。
// 既存のテストとの違い：oracle.test.ts は確率分布の式の木を照らす。こちらは足し算からの基本の計算と丸めを照らす。
import { describe, expect, it } from "vitest";
import ref from "./fixtures/reference.json";
import { core as calc, present } from "../src";

type Rd = Record<string, { text: string; approx: boolean }>;
type DS = { id: string; xs: string[]; rounded: Record<string, Rd>; modes: string[]; [k: string]: unknown };
const F = calc.toFraction;

const REAL: Record<string, (xs: string[]) => calc.Value> = {
  mean: (xs) => calc.exact(calc.mean(xs)),
  dataSd: (xs) => calc.dataSd(xs),
  sampleSd: (xs) => calc.sampleSd(xs),
  cv: (xs) => calc.cv(xs),
  geometricMean: (xs) => calc.geometricMean(xs),
  harmonicMean: (xs) => calc.exact(calc.harmonicMean(xs)),
};

describe("計算エンジンの芯：独立な見本とちょうど一致する", () => {
  for (const d of ref.datasets as DS[]) {
    it(`データ ${d.id}（${d.xs.length} 個）`, () => {
      const xs = d.xs;
      expect(F(calc.sum(xs))).toBe(d.sum);
      expect(F(calc.mean(xs))).toBe(d.mean);
      expect(F(calc.weightedMean(xs, d.weights as string[]))).toBe(d.weightedMean);
      expect(F(calc.median(xs))).toBe(d.median);
      expect(F(calc.range(xs))).toBe(d.range);
      expect(calc.modes(xs).map(F)).toEqual(d.modes);
      expect(F(calc.sumSq(xs))).toBe(d.sumSq);
      expect(F(calc.dataVar(xs))).toBe(d.dataVar);
      if (xs.length >= 2) {
        const qs = calc.quartiles(xs);
        expect([F(qs.q1), F(qs.q3)]).toEqual([d.q1, d.q3]);
        expect(F(calc.unbiasedVar(xs))).toBe(d.unbiasedVar);
      }
      if ("harmonicMean" in d) expect(F(calc.harmonicMean(xs))).toBe(d.harmonicMean);
      for (const [p, want] of Object.entries(d.quantile as Record<string, string>)) {
        const [a, b = "1"] = p.split("/");
        expect(F(calc.quantile(xs, calc.rational(BigInt(a!), BigInt(b)))), `p＝${p} の分位点`).toBe(want);
      }
      for (const [name, byDigits] of Object.entries(d.rounded)) {
        const v = REAL[name]!(xs);
        for (const [digits, want] of Object.entries(byDigits)) {
          const got = present.fixed(v, Number(digits));
          expect({ text: got.text, approx: got.approx }, `${name} を ${digits} 桁`).toEqual(want);
        }
      }
    });
  }

  it("2 つの数の四則・割合・百分率・増減率・指数", () => {
    for (const p of ref.pairs as Array<
      Record<string, unknown> & { a: string; b: string; rounded: Record<string, Rd> }
    >) {
      const w = `${p.a} と ${p.b}`;
      expect(F(calc.plus(p.a, p.b)), w).toBe(p.plus);
      expect(F(calc.minus(p.a, p.b)), w).toBe(p.minus);
      expect(F(calc.times(p.a, p.b)), w).toBe(p.times);
      expect(F(calc.over(p.a, p.b)), w).toBe(p.over);
      for (const [name, byDigits] of Object.entries(p.rounded)) {
        // over100：a÷b×100（百分率の形の数。丸めの境目が 0.5 に来やすい）
        const v = name === "over" ? calc.over(p.a, p.b) : calc.times(calc.over(p.a, p.b), 100);
        for (const [digits, want] of Object.entries(byDigits)) {
          const got = present.fixed(v, Number(digits));
          expect({ text: got.text, approx: got.approx }, `${w} の ${name} を ${digits} 桁`).toEqual(want);
        }
      }
    }
  });

  it("丸めの境目（浮動小数では反対に転ぶ数・ちょうど半分）", () => {
    for (const r of ref.rounding as Array<{ x: string; rounded: Rd }>) {
      for (const [digits, want] of Object.entries(r.rounded)) {
        const got = present.fixed(r.x, Number(digits));
        expect({ text: got.text, approx: got.approx }, `${r.x} を ${digits} 桁`).toEqual(want);
      }
    }
  });

  it("根の境目：四捨五入の境目のすぐ上・すぐ下（10^-12〜10^-40）と、桁の大きい・小さい数（浮動小数の根では見分けられない）", () => {
    for (const r of ref.roots as Array<{ radicand: string; n: number; note: string; rounded: Rd }>) {
      const [a, b = "1"] = r.radicand.split("/");
      const v = calc.root(calc.rational(BigInt(a!), BigInt(b)), r.n);
      for (const [digits, want] of Object.entries(r.rounded)) {
        const got = present.fixed(v, Number(digits));
        expect({ text: got.text, approx: got.approx }, `${r.note}：${r.n} 乗根を ${digits} 桁`).toEqual(want);
      }
    }
  });

  it("整数の n 乗根：二分探索で求めた見本とちょうど一致（0・1・2^64 の前後・80 桁まで）", () => {
    for (const r of ref.iroots as Array<{ x: string; n: number; root: string }>)
      expect(calc.iroot(BigInt(r.x), r.n), `${r.x} の ${r.n} 乗根`).toBe(BigInt(r.root));
  });
  it("外の道具との一致：見本を作るとき、Python の statistics（平均・中央値・最頻値・分散と標準偏差の 2 通り・調和平均・幾何平均・分位点）と丸め（round・ROUND_HALF_UP）と照らしてある", () => {
    // 見本の生成（packages/tally-math/scripts/core_oracle.py）は、標準ライブラリと一致しなければ止まる。照らした関数の名前が見本に残っていることを確かめる
    const all = new Set((ref.datasets as DS[]).flatMap((d) => (d.tools as string[] | undefined) ?? []));
    for (const t of [
      "statistics.mean",
      "statistics.median",
      "statistics.multimode",
      "statistics.pvariance",
      "statistics.variance",
      "statistics.harmonic_mean",
      "statistics.quantiles(inclusive, n=4)",
      "statistics.quantiles(inclusive, n=10)",
      "statistics.stdev≈sampleSd",
      "statistics.pstdev≈dataSd",
      "statistics.geometric_mean≈geometricMean",
    ])
      expect(all.has(t), t).toBe(true);
    // 照らすのは見本を作るときだけなので、CI は npm run check の中で packages/tally-math/scripts/core_oracle.py --check を走らせ、見本が今の script のものかを確かめる
    expect(ref.rounding_tools).toEqual([
      "Python.round()は偶数丸め（2.5→2）で、四捨五入と一致しない",
      "decimal.ROUND_HALF_UPは四捨五入と一致する",
    ]);
  });

  it("見本は十分に広い（データ 50 件以上・根の境目 80 件以上・端の例を含む）", () => {
    // 見本が小さくなって、照らしているつもりで何も照らしていない、を防ぐ
    expect(ref.datasets.length).toBeGreaterThanOrEqual(50);
    expect(ref.roots.length).toBeGreaterThanOrEqual(80);
    expect(ref.datasets.map((d) => d.id)).toEqual(
      expect.arrayContaining(["all-same", "zeros", "tiny", "huge", "outlier", "long", "exp-string"]),
    );
    expect(ref.rounding.map((r) => r.x)).toEqual(expect.arrayContaining(["2.675", "1.005", "-2.5", "0.125"]));
    expect(
      (ref.datasets as DS[]).some((d) => "geometricMean" in d.rounded && !d.rounded.geometricMean!["2"]!.approx),
    ).toBe(true);
  });
});
