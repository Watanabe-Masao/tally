// 基本の計算：合計・平均・割合・増減・データの散らばり。すべて有理数で計算する（四則で閉じる値は誤差なし）。
// 決め方が何通りもある計算（分散・四分位数・分位点・最頻値）は、関数ごとに 1 つの決め方にし、その名前と外の道具との対応を
// 登録簿（registry/calc-registry.json の convention・tools）に書く。どの使う側（教材など）がどれを使うかは、使う側の対応表に書く。
// 定義域の外（空のデータ・0 で割る・負の数の幾何平均など）は、理由を付けて RangeError で止める（勝手に NaN や 0 を返さない）。
// 定義域は数学の条件だけ。量の意味から来る条件（割合のもとにする量は正、など）はエンジンに置かない。使う側の意味の台帳（式の契約）が持ち、
// 契約を評価するときに確かめる（渡辺さん 2026-12-10「意味は教材側に置く。意味の台帳はその教材で使う計算式の契約」）。
// 割合・百分率・増減率・指数は、エンジンでは割り算・掛け算・引き算で、意味の付いた関数を持たない。

import { add, cmp, div, mul, ONE, pow, q, rational, sub, toFraction, ZERO, type Rational } from "./rational";
import { root, sqrt, type Value } from "./real";

type In = number | string | Rational;
const all = (xs: readonly In[]) => {
  if (!Array.isArray(xs)) throw new RangeError("データは並び（配列）で渡す");
  return xs.map(q);
};
function need(xs: readonly unknown[], n: number, what: string) {
  if (!Array.isArray(xs)) throw new RangeError("データは並び（配列）で渡す");
  if (xs.length < n) throw new RangeError(`${what}は ${n} 個以上のデータで決まる（今 ${xs.length} 個）`);
}

/** 足し算（2 つ以上でもよい） */
export function plus(...xs: In[]): Rational {
  return all(xs).reduce(add, ZERO);
}
/** 引き算 a − b */
export const minus = (a: In, b: In) => sub(q(a), q(b));
/** 掛け算（2 つ以上でもよい） */
export function times(...xs: In[]): Rational {
  return all(xs).reduce(mul, ONE);
}
/** 割り算 a ÷ b（b＝0 は止める） */
export const over = (a: In, b: In) => div(q(a), q(b));

/** 合計 Σx */
export function sum(xs: readonly In[]): Rational {
  return all(xs).reduce(add, ZERO);
}

/** 平均 x̄＝Σx÷n */
export function mean(xs: readonly In[]): Rational {
  need(xs, 1, "平均");
  return div(sum(xs), rational(BigInt(xs.length)));
}

/** 重み付き平均 Σwx÷Σw（重みは 0 以上、合計は正） */
export function weightedMean(xs: readonly In[], ws: readonly In[]): Rational {
  need(xs, 1, "重み付き平均");
  if (xs.length !== ws.length) throw new RangeError(`値と重みの数が違う（値 ${xs.length}・重み ${ws.length}）`);
  const w = all(ws);
  if (w.some((v) => v.n < 0n)) throw new RangeError("重みは 0 以上");
  const tw = w.reduce(add, ZERO);
  if (tw.n === 0n) throw new RangeError("重みの合計が 0 なので決まらない");
  return div(
    all(xs).reduce((s, x, i) => add(s, mul(x, w[i]!)), ZERO),
    tw,
  );
}

const sorted = (xs: readonly Rational[]) => [...xs].sort(cmp);
const midOfSorted = (s: readonly Rational[]) => {
  const n = s.length;
  return n % 2 ? s[(n - 1) / 2]! : div(add(s[n / 2 - 1]!, s[n / 2]!), rational(2n));
};

/** 中央値 */
export function median(xs: readonly In[]): Rational {
  need(xs, 1, "中央値");
  return midOfSorted(sorted(all(xs)));
}

/** 四分位数（半分ずつの中央値）。n≧2 */
export function quartiles(xs: readonly In[]): { q1: Rational; q2: Rational; q3: Rational } {
  need(xs, 2, "四分位数");
  const s = sorted(all(xs)),
    n = s.length,
    h = Math.floor(n / 2);
  return { q1: midOfSorted(s.slice(0, h)), q2: midOfSorted(s), q3: midOfSorted(s.slice(n - h)) };
}

/**
 * p 分位点（決め方：1＋p(n−1) 番目を、前後の値で直線に補間する）。0≦p≦1。
 * 同じ決め方の道具：Excel の QUARTILE.INC・PERCENTILE.INC、R の quantile（type 7。既定）、NumPy の percentile（既定の linear）、
 * Python の statistics.quantiles(method="inclusive")（登録簿の tools。Python の statistics とは見本の生成で照らす）。
 * 四分位数（quartiles：半分ずつの中央値）とは別の決め方で、同じデータでも値が違うことがある。
 */
export function quantile(xs: readonly In[], p: In): Rational {
  need(xs, 1, "分位点");
  const pp = q(p);
  if (cmp(pp, ZERO) < 0 || cmp(pp, ONE) > 0) throw new RangeError("分位点の p は 0 以上 1 以下");
  const s = sorted(all(xs));
  // 位置 h＝p(n−1)（0 始まり）。整数部分 k と端数 f で、s[k]＋f(s[k＋1]−s[k])
  const h = mul(pp, rational(BigInt(s.length - 1)));
  const k = h.n / h.d;
  const f = sub(h, rational(k));
  const lo = s[Number(k)]!;
  if (f.n === 0n) return lo;
  return add(lo, mul(f, sub(s[Number(k) + 1]!, lo)));
}

/** 最頻値（いちばん多く出る値。並ぶときは全部を小さい順に返す） */
export function modes(xs: readonly In[]): Rational[] {
  need(xs, 1, "最頻値");
  const count = new Map<string, { v: Rational; c: number }>();
  for (const v of all(xs)) {
    const k = `${v.n}/${v.d}`;
    const e = count.get(k);
    if (e) e.c++;
    else count.set(k, { v, c: 1 });
  }
  const top = Math.max(...[...count.values()].map((e) => e.c));
  return sorted([...count.values()].filter((e) => e.c === top).map((e) => e.v));
}

/** 範囲（最大−最小） */
export function range(xs: readonly In[]): Rational {
  need(xs, 1, "範囲");
  const s = sorted(all(xs));
  return sub(s[s.length - 1]!, s[0]!);
}

/** 偏差平方和 Σ(x−x̄)² */
export function sumSq(xs: readonly In[]): Rational {
  need(xs, 1, "偏差平方和");
  const m = mean(xs);
  return all(xs).reduce((s, x) => add(s, pow(sub(x, m), 2)), ZERO);
}

/** データの分散（n で割る） */
export function dataVar(xs: readonly In[]): Rational {
  need(xs, 1, "データの分散");
  return div(sumSq(xs), rational(BigInt(xs.length)));
}

/** 不偏分散（n−1 で割る）。n≧2 */
export function unbiasedVar(xs: readonly In[]): Rational {
  need(xs, 2, "不偏分散");
  return div(sumSq(xs), rational(BigInt(xs.length - 1)));
}

/** データの標準偏差（データの分散の平方根） */
export const dataSd = (xs: readonly In[]): Value => sqrt(dataVar(xs));
/** 不偏分散の平方根 s */
export const sampleSd = (xs: readonly In[]): Value => sqrt(unbiasedVar(xs));

/** 変動係数 s÷x̄（s は不偏分散の平方根）。平均が正のときだけ */
export function cv(xs: readonly In[]): Value {
  const m = mean(xs);
  if (m.n <= 0n) throw new RangeError("変動係数は平均が正のときだけ決まる");
  // s/x̄ = √(s²/x̄²)
  return sqrt(div(unbiasedVar(xs), pow(m, 2)));
}

/** 幾何平均 (Πx)^(1/n)。値はすべて正 */
export function geometricMean(xs: readonly In[]): Value {
  need(xs, 1, "幾何平均");
  const v = all(xs);
  if (v.some((x) => x.n <= 0n)) throw new RangeError("幾何平均は値がすべて正のときだけ決まる");
  return root(v.reduce(mul, ONE), v.length);
}

/** 調和平均 n÷Σ(1/x)。値はすべて正 */
export function harmonicMean(xs: readonly In[]): Rational {
  need(xs, 1, "調和平均");
  const v = all(xs);
  if (v.some((x) => x.n <= 0n)) throw new RangeError("調和平均は値がすべて正のときだけ決まる");
  return div(
    rational(BigInt(v.length)),
    v.reduce((s, x) => add(s, div(ONE, x)), ZERO),
  );
}

// 並び・整数の道具（2026-12-10。教材の数の式が使う：個数・最大・最小・切り捨て・切り上げ・整数の商と余り・絶対値）。どれもちょうど（有理数）。
/** 個数 n */
export function count(xs: readonly In[]): Rational {
  return rational(BigInt(all(xs).length));
}
/** 最大（空のデータは止める） */
export function max(xs: readonly In[]): Rational {
  need(xs, 1, "最大");
  return sorted(all(xs))[xs.length - 1]!;
}
/** 最小（空のデータは止める） */
export function min(xs: readonly In[]): Rational {
  need(xs, 1, "最小");
  return sorted(all(xs))[0]!;
}
/** 絶対値 */
export const absolute = (x: In): Rational => {
  const v = q(x);
  return v.n < 0n ? sub(ZERO, v) : v;
};
/** 切り捨て ⌊x⌋（その数以下の最大の整数） */
export function floor(x: In): Rational {
  const v = q(x);
  const t = v.n / v.d; // BigInt の割り算は 0 に向かって切る
  return rational(v.n < 0n && t * v.d !== v.n ? t - 1n : t);
}
/** 切り上げ ⌈x⌉（その数以上の最小の整数） */
export function ceil(x: In): Rational {
  const v = q(x);
  const t = v.n / v.d;
  return rational(v.n > 0n && t * v.d !== v.n ? t + 1n : t);
}
/** 整数の商 ⌊a÷b⌋（b＝0 は止める。Python の // と同じ向き：負の無限大へ） */
export const floorDiv = (a: In, b: In): Rational => floor(div(q(a), q(b)));
/** 余り a − b·⌊a÷b⌋（b＝0 は止める。符号は b と同じ。Python の % と同じ） */
export const mod = (a: In, b: In): Rational => sub(q(a), mul(q(b), floorDiv(a, b)));

// 並びの基本（2026-12-11。教科書の動く図の 9 つのモードで要るもの：積・各要素への足し算と割り算・累積和・何番目か・階級の数え・度数からの中央の位置）。
// どれもちょうど（有理数）で、意味を持たない（何の並びかは使う側が決める）。
/** 積 Πx（空の積は 1） */
export function product(xs: readonly In[]): Rational {
  return all(xs).reduce(mul, ONE);
}
/** 各要素に k を足した並び */
export function addEach(xs: readonly In[], k: In): Rational[] {
  const kk = q(k);
  return all(xs).map((x) => add(x, kk));
}
/** 各要素を k で割った並び（k＝0 は止める） */
export function divEach(xs: readonly In[], k: In): Rational[] {
  const kk = q(k);
  return all(xs).map((x) => div(x, kk));
}
/** 小さい順に並べ直した並び（同じ値はそのまま並べる） */
export function sortAsc(xs: readonly In[]): Rational[] {
  return sorted(all(xs));
}
/** 累積和（前から足していった並び） */
export function cumsum(xs: readonly In[]): Rational[] {
  let s = ZERO;
  return all(xs).map((x) => (s = add(s, x)));
}
/** i 番目（0 から数える。範囲の外は止める） */
export function at(xs: readonly In[], i: In): Rational {
  const v = all(xs);
  const k = q(i);
  if (k.d !== 1n || k.n < 0n || k.n >= BigInt(v.length)) throw new RangeError(`何番目かは 0 以上 ${v.length - 1} 以下の整数：${toFraction(k)}`);
  return v[Number(k.n)]!;
}
/**
 * 階級に分けて数える（左を含み右を含まない：lo＋k·w 以上 lo＋(k＋1)·w 未満）。階級は lo から、いちばん大きい値を含む階級まで作る。
 * w は正。lo より小さい値があれば止める（数えられない値を黙って落とさない）。
 */
export function countBinsLeftClosed(xs: readonly In[], lo: In, w: In): Rational[] {
  need(xs, 1, "階級の度数");
  const v = all(xs);
  const l = q(lo), ww = q(w);
  if (ww.n <= 0n) throw new RangeError("階級の幅は正");
  if (v.some((x) => cmp(x, l) < 0)) throw new RangeError("最初の階級の下の端より小さい値がある");
  const k = (x: Rational) => Number(floor(div(sub(x, l), ww)).n);
  const n = k(sorted(v)[v.length - 1]!) + 1;
  const out = Array.from({ length: n }, () => 0n);
  for (const x of v) out[k(x)]! += 1n;
  return out.map((c) => rational(c));
}
/**
 * 度数の並びから、中央の位置（(n＋1)÷2 番目の切り捨てと切り上げ）が入る段階の番号（0 から）を 2 つ返す。
 * 2 つが同じなら中央はその段階、違えば 2 つの段階の間。度数は 0 以上の整数で、合計は正。
 */
export function countsMedianPositions(counts: readonly In[]): [Rational, Rational] {
  const c = all(counts);
  if (c.some((x) => x.d !== 1n || x.n < 0n)) throw new RangeError("度数は 0 以上の整数");
  const n = c.reduce((s, x) => s + x.n, 0n);
  if (n === 0n) throw new RangeError("度数の合計が 0");
  const pos = (r: bigint) => {
    let cum = 0n;
    for (let i = 0; i < c.length; i++) {
      cum += c[i]!.n;
      if (cum >= r) return rational(BigInt(i));
    }
    throw new RangeError("届かない");
  };
  return [pos((n + 1n) / 2n), pos((n + 2n) / 2n)];
}
/**
 * 最頻値（どの値も 1 回ずつなら「無し」として空の並びを返す。並ぶときは全部を小さい順に）。
 * modes（全部が 1 回ずつなら全部を返す）とは、全部が 1 回ずつのときの決め方だけが違う。教科書の代表値のラボはこちら。
 */
export function modesRepeated(xs: readonly In[]): Rational[] {
  const v = all(xs);
  const m = modes(v);
  // 最頻値の度数が 1（どの値も 1 回ずつ）なら無し。値が 1 つだけのときも 1 回ずつなので無し
  const top = v.filter((x) => cmp(x, m[0]!) === 0).length;
  return top < 2 ? [] : m;
}
/** 刈り込み平均：小さい順に並べ、両端から ⌊n·p⌋ 個ずつ除いた残りの平均（0≦p＜1/2） */
export function trimmedMean(xs: readonly In[], p: In): Rational {
  need(xs, 1, "刈り込み平均");
  const pp = q(p);
  if (cmp(pp, ZERO) < 0 || cmp(mul(pp, rational(2n)), ONE) >= 0) throw new RangeError("刈り込みの割合 p は 0 以上 1/2 未満");
  const s = sorted(all(xs));
  const k = Number(floor(mul(rational(BigInt(s.length)), pp)).n);
  return mean(s.slice(k, s.length - k));
}
/** a 以上 b 未満の個数（左を含み右を含まない） */
export function countInRangeLeftClosed(xs: readonly In[], a: In, b: In): Rational {
  const lo = q(a), hi = q(b);
  if (cmp(lo, hi) > 0) throw new RangeError("区間の下の端が上の端より大きい");
  return rational(BigInt(all(xs).filter((x) => cmp(x, lo) >= 0 && cmp(x, hi) < 0).length));
}
/** b 未満の個数 */
export function countBelow(xs: readonly In[], b: In): Rational {
  const hi = q(b);
  return rational(BigInt(all(xs).filter((x) => cmp(x, hi) < 0).length));
}
/** 各要素に k を掛けた並び */
export function mulEach(xs: readonly In[], k: In): Rational[] {
  const kk = q(k);
  return all(xs).map((x) => mul(x, kk));
}
