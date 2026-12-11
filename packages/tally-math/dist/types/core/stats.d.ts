import { type Rational } from "./rational";
import { type Value } from "./real";
type In = number | string | Rational;
/** 足し算（2 つ以上でもよい） */
export declare function plus(...xs: In[]): Rational;
/** 引き算 a − b */
export declare const minus: (a: In, b: In) => Rational;
/** 掛け算（2 つ以上でもよい） */
export declare function times(...xs: In[]): Rational;
/** 割り算 a ÷ b（b＝0 は止める） */
export declare const over: (a: In, b: In) => Rational;
/** 合計 Σx */
export declare function sum(xs: readonly In[]): Rational;
/** 平均 x̄＝Σx÷n */
export declare function mean(xs: readonly In[]): Rational;
/** 重み付き平均 Σwx÷Σw（重みは 0 以上、合計は正） */
export declare function weightedMean(xs: readonly In[], ws: readonly In[]): Rational;
/** 中央値 */
export declare function median(xs: readonly In[]): Rational;
/** 四分位数（半分ずつの中央値）。n≧2 */
export declare function quartiles(xs: readonly In[]): {
    q1: Rational;
    q2: Rational;
    q3: Rational;
};
/**
 * p 分位点（決め方：1＋p(n−1) 番目を、前後の値で直線に補間する）。0≦p≦1。
 * 同じ決め方の道具：Excel の QUARTILE.INC・PERCENTILE.INC、R の quantile（type 7。既定）、NumPy の percentile（既定の linear）、
 * Python の statistics.quantiles(method="inclusive")（登録簿の tools。Python の statistics とは見本の生成で照らす）。
 * 四分位数（quartiles：半分ずつの中央値）とは別の決め方で、同じデータでも値が違うことがある。
 */
export declare function quantile(xs: readonly In[], p: In): Rational;
/** 最頻値（いちばん多く出る値。並ぶときは全部を小さい順に返す） */
export declare function modes(xs: readonly In[]): Rational[];
/** 範囲（最大−最小） */
export declare function range(xs: readonly In[]): Rational;
/** 偏差平方和 Σ(x−x̄)² */
export declare function sumSq(xs: readonly In[]): Rational;
/** データの分散（n で割る） */
export declare function dataVar(xs: readonly In[]): Rational;
/** 不偏分散（n−1 で割る）。n≧2 */
export declare function unbiasedVar(xs: readonly In[]): Rational;
/** データの標準偏差（データの分散の平方根） */
export declare const dataSd: (xs: readonly In[]) => Value;
/** 不偏分散の平方根 s */
export declare const sampleSd: (xs: readonly In[]) => Value;
/** 変動係数 s÷x̄（s は不偏分散の平方根）。平均が正のときだけ */
export declare function cv(xs: readonly In[]): Value;
/** 幾何平均 (Πx)^(1/n)。値はすべて正 */
export declare function geometricMean(xs: readonly In[]): Value;
/** 調和平均 n÷Σ(1/x)。値はすべて正 */
export declare function harmonicMean(xs: readonly In[]): Rational;
/** 個数 n */
export declare function count(xs: readonly In[]): Rational;
/** 最大（空のデータは止める） */
export declare function max(xs: readonly In[]): Rational;
/** 最小（空のデータは止める） */
export declare function min(xs: readonly In[]): Rational;
/** 絶対値 */
export declare const absolute: (x: In) => Rational;
/** 切り捨て ⌊x⌋（その数以下の最大の整数） */
export declare function floor(x: In): Rational;
/** 切り上げ ⌈x⌉（その数以上の最小の整数） */
export declare function ceil(x: In): Rational;
/** 整数の商 ⌊a÷b⌋（b＝0 は止める。Python の // と同じ向き：負の無限大へ） */
export declare const floorDiv: (a: In, b: In) => Rational;
/** 余り a − b·⌊a÷b⌋（b＝0 は止める。符号は b と同じ。Python の % と同じ） */
export declare const mod: (a: In, b: In) => Rational;
/** 積 Πx（空の積は 1） */
export declare function product(xs: readonly In[]): Rational;
/** 各要素に k を足した並び */
export declare function addEach(xs: readonly In[], k: In): Rational[];
/** 各要素を k で割った並び（k＝0 は止める） */
export declare function divEach(xs: readonly In[], k: In): Rational[];
/** 小さい順に並べ直した並び（同じ値はそのまま並べる） */
export declare function sortAsc(xs: readonly In[]): Rational[];
/** 累積和（前から足していった並び） */
export declare function cumsum(xs: readonly In[]): Rational[];
/** i 番目（0 から数える。範囲の外は止める） */
export declare function at(xs: readonly In[], i: In): Rational;
/**
 * 階級に分けて数える（左を含み右を含まない：lo＋k·w 以上 lo＋(k＋1)·w 未満）。階級は lo から、いちばん大きい値を含む階級まで作る。
 * w は正。lo より小さい値があれば止める（数えられない値を黙って落とさない）。
 */
export declare function countBinsLeftClosed(xs: readonly In[], lo: In, w: In): Rational[];
/**
 * 度数の並びから、中央の位置（(n＋1)÷2 番目の切り捨てと切り上げ）が入る段階の番号（0 から）を 2 つ返す。
 * 2 つが同じなら中央はその段階、違えば 2 つの段階の間。度数は 0 以上の整数で、合計は正。
 */
export declare function countsMedianPositions(counts: readonly In[]): [Rational, Rational];
/**
 * 最頻値（どの値も 1 回ずつなら「無し」として空の並びを返す。並ぶときは全部を小さい順に）。
 * modes（全部が 1 回ずつなら全部を返す）とは、全部が 1 回ずつのときの決め方だけが違う。教科書の代表値のラボはこちら。
 */
export declare function modesRepeated(xs: readonly In[]): Rational[];
/** 刈り込み平均：小さい順に並べ、両端から ⌊n·p⌋ 個ずつ除いた残りの平均（0≦p＜1/2） */
export declare function trimmedMean(xs: readonly In[], p: In): Rational;
/** a 以上 b 未満の個数（左を含み右を含まない） */
export declare function countInRangeLeftClosed(xs: readonly In[], a: In, b: In): Rational;
/** b 未満の個数 */
export declare function countBelow(xs: readonly In[], b: In): Rational;
/** 各要素に k を掛けた並び */
export declare function mulEach(xs: readonly In[], k: In): Rational[];
export {};
