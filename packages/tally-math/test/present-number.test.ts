// 見せ方のエンジン：数の書き方の決まり（2026-12-10）。計算の正しさは calc-*.test.ts が守る。ここは「決まりどおりに見せるか」と
// 「見せるために値を変えないか」を守る。
// 想定する故障：末尾の 0 を落とす（桁がそろわず表示が揺れる）・印を付けすぎる／付け忘れる・−0 を書く・丸めた値を計算に戻す。
// 見つけ方：決まりごとの例と、任意の値での性質（fast-check）。
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { core as calc, present } from "../src";

fc.configureGlobal({ seed: 20261210 }); // 記録が走らせるたびに変わらないよう、種を固定する

describe("数の書き方の決まり", () => {
  it("末尾の 0 を残す：桁がそろう（6.500・6.000・0.050）", () => {
    expect(["6.5", "6", "0.05"].map((x) => present.fixed(x, 3).text)).toEqual(["6.500", "6.000", "0.050"]);
  });
  it("並べた数は、値が違っても同じ桁数（表示が揺れない）", () => {
    fc.assert(
      fc.property(
        fc.array(fc.integer({ min: 0, max: 99999 }), { minLength: 2, maxLength: 8 }),
        fc.integer({ min: 0, max: 4 }),
        (ns, d) => {
          const texts = ns.map((n) => present.fixed(calc.over(n, 7), d).text);
          const decimals = new Set(texts.map((t) => (t.split(".")[1] ?? "").length));
          expect([...decimals]).toEqual([d]);
        },
      ),
    );
  });
  it("印は、丸めで値が変わったときだけ（ちょうどの値には付けない）", () => {
    expect(present.number("6.5", 3)).toBe("6.500");
    expect(present.number(calc.over(80, 13), 3)).toBe("≈6.154");
    expect(present.number(calc.sqrt(calc.q(2)), 2)).toBe("≈1.41");
    expect(present.number(calc.sqrt(calc.q("2.25")), 2)).toBe("1.50");
    expect(present.number(calc.over(1, 3), 2, "約")).toBe("約0.33");
  });
  it("−0 を書かない", () => {
    expect(present.fixed("-0.004", 2).text).toBe("0.00");
    expect(present.fixed("-0", 1).text).toBe("0.0");
  });
});

describe("見せるために値を変えない（教材品質基準 M14）", () => {
  it("書いた文字列を読み戻すと、計算エンジンの丸めた値と同じ。元の値との差は半単位以内", () => {
    fc.assert(
      fc.property(
        fc.integer({ min: -100000, max: 100000 }),
        fc.integer({ min: 1, max: 999 }),
        fc.integer({ min: 0, max: 6 }),
        (a, b, d) => {
          const x = calc.over(a, b);
          const s = present.fixed(x, d);
          expect(calc.eq(calc.q(s.text), calc.roundHalfUp(x, d).value)).toBe(true);
          const diff = calc.sub(calc.q(s.text), x);
          const half = calc.over(1, calc.times(2, calc.pow(calc.q(10), d)));
          expect(calc.cmp(diff.n < 0n ? calc.sub(calc.ZERO, diff) : diff, half)).toBeLessThanOrEqual(0);
        },
      ),
    );
  });
  it("見せ方は渡した値を書き換えない", () => {
    const x = calc.q("2.675");
    present.fixed(x, 2);
    expect(calc.toFraction(x)).toBe("107/40");
  });
});
