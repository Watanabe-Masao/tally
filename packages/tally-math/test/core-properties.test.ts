// 計算エンジンの芯の性質（2026-12-10）。独立な見本（calc-oracle）は決まった例を照らす。こちらは任意のデータで成り立つべき性質を照らす。
// 想定する故障：浮動小数が混ざって四則の決まりが崩れる・平均や分散の定義の取り違え・丸めが半分の幅を超える・桁がそろわない・
//   定義域の外で黙って数を返す。
// 見つけ方：fast-check で 10 進の数（整数と小数第 3 位まで）を作り、等式はちょうど（有理数の一致）で確かめる。
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { core as calc, present } from "../src";

fc.configureGlobal({ seed: 20261210 }); // 札の確かめ・壊し方の記録が走らせるたびに変わらないよう、種を固定する

const F = calc.toFraction;
// 10 進の数：−10000〜10000 を 10^0〜10^3 で割った値（文字列で渡す＝書いたとおりの値）
const decimal = fc
  .tuple(fc.integer({ min: -10000, max: 10000 }), fc.integer({ min: 0, max: 3 }))
  .map(([v, p]) => (p ? (v / 10 ** p).toFixed(p) : String(v)));
const positive = fc
  .tuple(fc.integer({ min: 1, max: 10000 }), fc.integer({ min: 0, max: 3 }))
  .map(([v, p]) => (p ? (v / 10 ** p).toFixed(p) : String(v)));
const data = fc.array(decimal, { minLength: 1, maxLength: 15 });
const data2 = fc.array(decimal, { minLength: 2, maxLength: 15 });
const R = calc.q;

describe("四則は有理数の決まりどおり（浮動小数の誤差が入らない）", () => {
  it("足し算は入れ替え・組み替えても同じ。0.1＋0.2＝0.3", () => {
    expect(F(calc.plus("0.1", "0.2"))).toBe("3/10");
    expect(F(calc.plus(0.1, 0.2))).toBe("3/10"); // number は書いたとおりの 10 進で読む
    fc.assert(
      fc.property(decimal, decimal, decimal, (a, b, c) => {
        expect(calc.eq(calc.plus(a, b), calc.plus(b, a))).toBe(true);
        expect(calc.eq(calc.plus(calc.plus(a, b), c), calc.plus(a, calc.plus(b, c)))).toBe(true);
      }),
    );
  });
  it("掛け算は足し算に分配する。割り算は掛け算で戻る", () => {
    fc.assert(
      fc.property(decimal, decimal, positive, (a, b, c) => {
        expect(calc.eq(calc.times(a, calc.plus(b, c)), calc.plus(calc.times(a, b), calc.times(a, c)))).toBe(true);
        expect(calc.eq(calc.times(calc.over(a, c), c), R(a))).toBe(true);
      }),
    );
  });
});

describe("四則の値を決める法則（単位元・逆元。一定のずれや取り違えも見つける）", () => {
  it("a＋0＝a・a−a＝0・a×1＝a・a÷a＝1・a¹＝a・a⁰＝1（足し算・掛け算の道具も同じ）", () => {
    fc.assert(
      fc.property(decimal.filter((a) => calc.sign(calc.q(a)) !== 0), (a) => {
        const x = R(a);
        expect(F(calc.add(x, calc.ZERO))).toBe(F(x));
        expect(F(calc.sub(x, x))).toBe("0");
        expect(F(calc.mul(x, calc.ONE))).toBe(F(x));
        expect(F(calc.div(x, x))).toBe("1");
        expect(F(calc.pow(x, 1))).toBe(F(x));
        expect(F(calc.pow(x, 0))).toBe("1");
        expect(F(calc.plus(a, 0))).toBe(F(x));
        expect(F(calc.minus(a, a))).toBe("0");
        expect(F(calc.times(a, 1))).toBe(F(x));
        expect(F(calc.over(a, a))).toBe("1");
        expect(F(calc.rational(x.n, x.d))).toBe(F(x));
      }),
    );
  });
  it("足し算・掛け算の道具は 3 つ以上でも全部を使う（2 つずつの計算と同じ）", () => {
    fc.assert(
      fc.property(fc.array(decimal, { minLength: 3, maxLength: 7 }), (xs) => {
        const rs = xs.map(R);
        expect(F(calc.plus(...xs))).toBe(F(rs.reduce(calc.add, calc.ZERO)));
        expect(F(calc.times(...xs))).toBe(F(rs.reduce(calc.mul, calc.ONE)));
      }),
    );
  });
});

describe("画面に渡す近い値（toNumber）は最も近い number", () => {
  // 想定する故障：2 進の 53 ビットで切り捨てる・偶数への丸めを誤る。整数どうしの割り算 a/b は JavaScript でも最も近い number なので、それと比べる
  it("整数どうしの比 a/b（|a|・|b|＜2^53）は、JavaScript の a / b と同じ number", () => {
    const big = fc.integer({ min: -(2 ** 53) + 1, max: 2 ** 53 - 1 });
    fc.assert(
      fc.property(big, big.filter((b) => b !== 0), (a, b) => {
        expect(calc.toNumber(calc.rational(BigInt(a), BigInt(b)))).toBe(a / b);
      }),
      { numRuns: 500 },
    );
  });
});

describe("大小と等号（比べる道具）", () => {
  it("反対称・推移・数の大小と一致。等号は大小が 0 のときだけ。符号は 0 との大小", () => {
    const int = fc.integer({ min: -100000, max: 100000 });
    fc.assert(
      fc.property(int, int, int, (a, b, c) => {
        const [x, y, z] = [a, b, c].map((v) => calc.q(v)) as [ReturnType<typeof R>, ReturnType<typeof R>, ReturnType<typeof R>];
        expect(calc.cmp(x, y)).toBe(Math.sign(a - b));
        expect(calc.cmp(x, y)).toBe(-calc.cmp(y, x) || 0);
        if (calc.cmp(x, y) <= 0 && calc.cmp(y, z) <= 0) expect(calc.cmp(x, z)).toBeLessThanOrEqual(0);
        expect(calc.eq(x, y)).toBe(a === b);
        expect(calc.sign(x)).toBe(Math.sign(a));
      }),
    );
  });
  it("分数どうしの等号と大小：a/b と c/d は ad＝bc のときだけ等しい（分子だけ・分母だけ同じでも等しくない）", () => {
    const small = fc.integer({ min: -60, max: 60 });
    const pos = fc.integer({ min: 1, max: 60 });
    fc.assert(
      fc.property(small, pos, small, pos, (a, b, c, d) => {
        const x = calc.over(a, b),
          y = calc.over(c, d);
        expect(calc.eq(x, y)).toBe(a * d === b * c);
        expect(calc.cmp(x, y)).toBe(Math.sign(a * d - b * c));
      }),
    );
    expect(calc.eq(calc.over(1, 2), calc.over(1, 3))).toBe(false);
    expect(calc.eq(calc.over(1, 3), calc.over(2, 3))).toBe(false);
  });
  it("根と有理数の大小：b≧0 なら radicand と bⁿ の大小、b＜0 なら根のほうが大きい", () => {
    fc.assert(
      fc.property(fc.integer({ min: 2, max: 10000 }), fc.integer({ min: -200, max: 200 }), (r, b) => {
        const x = calc.sqrt(calc.q(r));
        const want = b < 0 ? 1 : Math.sign(r - b * b);
        expect(calc.compareToRational(x, calc.q(b))).toBe(want);
      }),
    );
  });
});

describe("統計量の性質", () => {
  it("偏差の和はちょうど 0。合計＝平均×n", () => {
    fc.assert(
      fc.property(data, (xs) => {
        const m = calc.mean(xs);
        expect(calc.eq(xs.reduce((s, x) => calc.add(s, calc.sub(R(x), m)), calc.ZERO), calc.ZERO)).toBe(true);
        expect(calc.eq(calc.sum(xs), calc.times(m, xs.length))).toBe(true);
      }),
    );
  });
  // 想定する故障：計算が一定だけずれている・倍率を取り違える。「c を足しても分散は同じ」のような関係は、一定のずれがあっても成り立つので、
  // 倍率 a≠1 の変換で値を決める（a·m＋b と m＋δ が等しくなるのは a＝1 のときだけ）。2026-12-10 の札の確かめで分かった。
  it("aX＋b（a＞0・a≠1）：合計・平均・中央値・四分位・分位点・最頻値・重み付き平均は決まった動き、分散は a² 倍、範囲・調和平均・幾何平均は a 倍。変動係数は定義どおりの根", () => {
    const scale = positive.filter((a) => a !== "1" && a !== "1.0" && calc.cmp(calc.q(a), calc.ONE) !== 0);
    fc.assert(
      fc.property(data2, scale, decimal, (xs, a, b) => {
        const A = R(a),
          B = R(b),
          n = xs.length;
        const ys = xs.map((x) => calc.plus(calc.times(x, A), B));
        const lin = (m: ReturnType<typeof R>) => calc.plus(calc.times(m, A), B);
        const same = (x: ReturnType<typeof R>, y: ReturnType<typeof R>) => expect(F(x)).toBe(F(y));
        same(calc.sum(ys), calc.plus(calc.times(calc.sum(xs), A), calc.times(B, n)));
        same(calc.mean(ys), lin(calc.mean(xs)));
        same(calc.median(ys), lin(calc.median(xs)));
        const qx = calc.quartiles(xs),
          qy = calc.quartiles(ys);
        same(qy.q1, lin(qx.q1));
        same(qy.q2, lin(qx.q2));
        same(qy.q3, lin(qx.q3));
        same(calc.quantile(ys, "0.3"), lin(calc.quantile(xs, "0.3")));
        expect(calc.modes(ys).map(F)).toEqual(calc.modes(xs).map(lin).map(F));
        const w = xs.map((_, i) => String(i + 1));
        same(calc.weightedMean(ys, w), lin(calc.weightedMean(xs, w)));
        same(calc.range(ys), calc.times(calc.range(xs), A));
        same(calc.sumSq(ys), calc.times(calc.sumSq(xs), A, A));
        same(calc.dataVar(ys), calc.times(calc.dataVar(xs), A, A));
        same(calc.unbiasedVar(ys), calc.times(calc.unbiasedVar(xs), A, A));
        // 標準偏差は根なので、根の中身どうし（a² 倍）を 30 桁の切り捨てで比べる
        const at30 = (r: ReturnType<typeof calc.sqrt>) => calc.truncateAt(r, 30).int;
        expect(at30(calc.dataSd(ys))).toBe(at30(calc.sqrt(calc.times(calc.dataVar(xs), A, A))));
        expect(at30(calc.sampleSd(ys))).toBe(at30(calc.sqrt(calc.times(calc.unbiasedVar(xs), A, A))));
        const pos = xs.map((x) => calc.plus(calc.times(calc.q(x), calc.sign(calc.q(x)) < 0 ? -1 : 1), 1)); // 正のデータ
        const posA = pos.map((x) => calc.times(x, A));
        same(calc.harmonicMean(posA), calc.times(calc.harmonicMean(pos), A));
        // 変動係数は s÷x̄。定義どおりの根（不偏分散÷平均²）と同じ値
        expect(at30(calc.cv(pos))).toBe(at30(calc.sqrt(calc.div(calc.unbiasedVar(pos), calc.pow(calc.mean(pos), 2)))));
        expect(at30(calc.geometricMean(posA))).toBe(
          at30(calc.root(calc.times(calc.pow(A, pos.length), pos.reduce((s, x) => calc.times(s, x), calc.ONE)), pos.length)),
        );
      }),
      { numRuns: 60 },
    );
  });
  it("並べ替えても同じ：合計・平均・分散・偏差平方和・範囲・中央値・分位点・最頻値・調和平均・重み付き平均（重みもいっしょに並べ替える）", () => {
    fc.assert(
      fc.property(data2, fc.integer({ min: 1, max: 1000 }), (xs, seed) => {
        const idx = xs.map((_, i) => i).sort((i, j) => ((i * 7919 + seed) % 101) - ((j * 7919 + seed) % 101));
        const ys = idx.map((i) => xs[i]!);
        const w = xs.map((_, i) => String(i + 1));
        const wy = idx.map((i) => w[i]!);
        for (const f of [calc.sum, calc.mean, calc.dataVar, calc.unbiasedVar, calc.sumSq, calc.range, calc.median] as const)
          expect(F(f(ys))).toBe(F(f(xs)));
        expect(F(calc.quantile(ys, "0.3"))).toBe(F(calc.quantile(xs, "0.3")));
        expect(calc.modes(ys).map(F)).toEqual(calc.modes(xs).map(F));
        expect(F(calc.weightedMean(ys, wy))).toBe(F(calc.weightedMean(xs, w)));
        const pos = xs.map((x) => calc.plus(calc.times(calc.q(x), calc.sign(calc.q(x)) < 0 ? -1 : 1), 1));
        expect(F(calc.harmonicMean(idx.map((i) => pos[i]!)))).toBe(F(calc.harmonicMean(pos)));
      }),
    );
  });
  it("重み付き平均：重みが全部同じなら平均。重みを何倍しても同じ", () => {
    fc.assert(
      fc.property(data, positive, positive, (xs, w, k) => {
        expect(F(calc.weightedMean(xs, xs.map(() => w)))).toBe(F(calc.mean(xs)));
        const ws = xs.map((_, i) => calc.plus(w, i));
        expect(F(calc.weightedMean(xs, ws.map((v) => calc.times(v, k))))).toBe(F(calc.weightedMean(xs, ws)));
      }),
    );
  });

  it("不偏分散×(n−1)＝データの分散×n＝偏差平方和。分散は 0 以上", () => {
    fc.assert(
      fc.property(data2, (xs) => {
        const n = xs.length;
        expect(calc.eq(calc.times(calc.unbiasedVar(xs), n - 1), calc.sumSq(xs))).toBe(true);
        expect(calc.eq(calc.times(calc.dataVar(xs), n), calc.sumSq(xs))).toBe(true);
        expect(calc.sign(calc.dataVar(xs))).toBeGreaterThanOrEqual(0);
      }),
    );
  });
  it("最小≦第1四分位≦中央値≦第3四分位≦最大。並べ替えても変わらない", () => {
    fc.assert(
      fc.property(data2, (xs) => {
        const s = [...xs].map(R).sort(calc.cmp);
        const { q1, q2, q3 } = calc.quartiles(xs);
        const chain = [s[0]!, q1, q2, q3, s[s.length - 1]!];
        for (let i = 1; i < chain.length; i++) expect(calc.cmp(chain[i - 1]!, chain[i]!)).toBeLessThanOrEqual(0);
        expect(calc.eq(calc.median([...xs].reverse()), q2)).toBe(true);
      }),
    );
  });
  it("正のデータでは 調和平均≦幾何平均≦平均（等号はすべて同じ値のとき）", () => {
    fc.assert(
      fc.property(fc.array(positive, { minLength: 1, maxLength: 8 }), (xs) => {
        const h = calc.harmonicMean(xs),
          m = calc.mean(xs),
          g = calc.geometricMean(xs);
        expect(calc.compareToRational(g, h)).toBeGreaterThanOrEqual(0);
        expect(calc.compareToRational(g, m)).toBeLessThanOrEqual(0);
      }),
      { numRuns: 60 },
    );
  });

});

describe("丸め", () => {
  it("丸めた値は決まった桁の文字列で、元との差は半単位以内。ちょうど表せるときだけ approx が false", () => {
    fc.assert(
      fc.property(decimal, positive, fc.integer({ min: 0, max: 4 }), (a, b, d) => {
        const x = calc.over(a, b);
        const r = present.fixed(x, d);
        expect(r.text).toMatch(d ? new RegExp(`^-?\\d+\\.\\d{${d}}$`) : /^-?\d+$/);
        const diff = calc.sub(r.value, x);
        const half = calc.over(1, calc.times(2, calc.pow(calc.q(10), d)));
        expect(calc.cmp(diff.n < 0n ? calc.sub(calc.ZERO, diff) : diff, half)).toBeLessThanOrEqual(0);
        expect(r.approx).toBe(!calc.eq(r.value, x));
      }),
    );
  });
  it("平方根の丸め：丸めた値の前後半単位の 2 乗が、元の数を挟む", () => {
    fc.assert(
      fc.property(positive, fc.integer({ min: 0, max: 4 }), (a, d) => {
        const r = present.fixed(calc.sqrt(R(a)), d);
        const half = calc.over(1, calc.times(2, calc.pow(calc.q(10), d)));
        // 下の端が負になるとき（√0.1 を 0 桁で 0 にする など）は 0 で切る：2 乗すると大小が逆になるため
        const lo0 = calc.sub(r.value, half),
          lo = calc.sign(lo0) < 0 ? calc.ZERO : lo0,
          hi = calc.plus(r.value, half);
        expect(calc.cmp(calc.times(lo, lo), R(a))).toBeLessThanOrEqual(0);
        expect(calc.cmp(calc.times(hi, hi), R(a))).toBeGreaterThanOrEqual(0);
      }),
    );
  });
});

describe("定義域の外は理由を付けて止める（数を作らない）", () => {
  it.each([
    ["0 で割る", () => calc.over(1, 0), /0 で割れない/],
    ["空の平均", () => calc.mean([]), /1 個以上/],
    ["1 個の不偏分散", () => calc.unbiasedVar(["3"]), /2 個以上/],
    ["負を含む幾何平均", () => calc.geometricMean(["-1", "4"]), /すべて正/],
    ["平均 0 の変動係数", () => calc.cv(["-1", "1"]), /平均が正/],
    ["0 で割る（割り算の道具）", () => calc.div(calc.ONE, calc.ZERO), /0 で割れない/],
    ["有限でない数", () => calc.q(Number.NaN), /有限の数でない/],
    ["読めない文字列", () => calc.q("１２"), /読めない/],
    ["丸めの桁が範囲外", () => present.fixed(1, 21), /0〜20/],
    ["値と重みの数が違う", () => calc.weightedMean([1, 2], [1]), /数が違う/],
  ])("%s", (_name, f, msg) => {
    expect(f).toThrow(RangeError);
    expect(f).toThrow(msg);
  });
});
