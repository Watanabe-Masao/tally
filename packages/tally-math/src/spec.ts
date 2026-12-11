// 骨格（tally）の契約の評価に渡す、数学の芯の対応表（CoreSpec）：木の演算の名前 → 芯の約束の id と実装。
// 使う側から Core に入る唯一の入口。木を流れる値（Datum）は、値（Value）か、ちょうどの値の並び（データ）。
// 演算の名前は教材の式の木（knowledge-net の formulaNode）の名前に合わせ、データの要約は芯の関数の名前のまま。
// null は「まだ芯に無い演算」：評価すると理由を付けて止まる（数えて増やさない。0 になったら移し替えが終わり）。
import type { contract } from "@tally/tally";
import * as core from "./core";
import type { Rational } from "./core/rational";
import type { Value } from "./core/real";

export type Datum = Value | readonly Value[];
type Op = { readonly promise: string; readonly apply: (args: readonly Datum[]) => Datum; readonly quantity?: contract.QuantityRule } | null;

const isList = (x: Datum): x is readonly Value[] => Array.isArray(x);
function arity(args: readonly Datum[], n: number, name: string) {
  if (args.length !== n) throw new RangeError(`${name} は ${n} 個の値を取る（今 ${args.length} 個）`);
}
/** ちょうどの有理数として取り出す（根・近い値・並びは止める）。 */
function q1(x: Datum, name: string): Rational {
  if (isList(x)) throw new RangeError(`${name} は数を取る（並びが来た）`);
  if (x.kind !== "exact") throw new RangeError(`${name} はちょうどの数を取る（${x.kind === "root" ? "根" : "近い値"}が来た）`);
  return x.value;
}
function list(x: Datum, name: string): Rational[] {
  if (!isList(x)) throw new RangeError(`${name} は並び（データ）を取る`);
  return x.map((v) => q1(v, name));
}
function int(x: Datum, name: string): number {
  const r = q1(x, name);
  if (r.d !== 1n || r.n > BigInt(Number.MAX_SAFE_INTEGER) || r.n < -BigInt(Number.MAX_SAFE_INTEGER))
    throw new RangeError(`${name} は整数を取る`);
  return Number(r.n);
}
const E = (r: Rational): Value => core.exact(r);
const value = (x: Datum, name: string): Value => {
  if (isList(x)) throw new RangeError(`${name} は数を取る（並びが来た）`);
  return x;
};

const two = (promise: string, name: string, f: (a: Rational, b: Rational) => Rational): Op => ({
  promise,
  apply: (a) => (arity(a, 2, name), E(f(q1(a[0]!, name), q1(a[1]!, name)))),
});
const one = (promise: string, name: string, f: (a: Rational) => Rational): Op => ({
  promise,
  apply: (a) => (arity(a, 1, name), E(f(q1(a[0]!, name)))),
});
const data = (promise: string, name: string, f: (xs: Rational[]) => Rational | Value): Op => ({
  promise,
  apply: (a) => {
    arity(a, 1, name);
    const r = f(list(a[0]!, name));
    return "kind" in r ? r : E(r);
  },
});

/** 並びとちょうどの数 1 つを取り、並びを返す演算。 */
const listOut = (promise: string, name: string, f: (xs: Rational[], k: Rational) => Rational[]): Op => ({
  promise,
  apply: (a) => (arity(a, 2, name), f(list(a[0]!, name), q1(a[1]!, name)).map(E)),
});

/** 大小：片方がちょうどの数なら、もう片方は根・近い値でもよい（近い値が境目をまたげば芯が止める）。 */
const compare = (name: string, f: (c: number) => boolean): Op => ({
  promise: "core.compareToRational",
  apply: (a) => {
    arity(a, 2, name);
    const x = value(a[0]!, name), y = value(a[1]!, name);
    let c: number;
    if (y.kind === "exact") c = core.compareToRational(x, y.value);
    else if (x.kind === "exact") c = -core.compareToRational(y, x.value);
    else throw new RangeError(`${name} は、片方がちょうどの数のときだけ比べる`);
    return E(core.q(f(c) ? 1 : 0));
  },
});

/** 演算が量をどう変えるか（骨格の量の確かめが使う）。無い演算（pow・floorDiv・mod）の結果は「分からない」。
 * 率の合計・平均は止める（meanOf・sumOf）。重み付き平均・幾何平均は率にも使えるので止めない。 */
const QUANTITY: Readonly<Record<string, contract.QuantityRule>> = {"add": "same", "sub": "same", "mul": "mul", "div": "div", "neg": "keep", "sqrt": "sqrt", "abs": "keep", "floor": "keep", "ceil": "keep", "round": "keep", "sum": "sumOf", "count": "pure", "mean": "meanOf", "median": "keep", "max": "keep", "min": "keep", "range": "keep", "sumSq": "varOf", "dataVar": "varOf", "unbiasedVar": "varOf", "dataSd": "keep", "sampleSd": "keep", "cv": "pure", "geometricMean": "keep", "harmonicMean": "keep", "quantile": "keep", "weightedMean": "keep", "eq": "compare", "ne": "compare", "lt": "compare", "le": "compare", "gt": "compare", "ge": "compare"};

const BASE: Readonly<Record<string, Op>> = {
  // 四則（根は掛け算・割り算で閉じる。足し算・引き算はちょうどの数だけ）
  add: { promise: "core.addV", apply: (a) => (arity(a, 2, "add"), core.addV(value(a[0]!, "add"), value(a[1]!, "add"))) },
  sub: { promise: "core.subV", apply: (a) => (arity(a, 2, "sub"), core.subV(value(a[0]!, "sub"), value(a[1]!, "sub"))) },
  mul: { promise: "core.mulV", apply: (a) => (arity(a, 2, "mul"), core.mulV(value(a[0]!, "mul"), value(a[1]!, "mul"))) },
  div: { promise: "core.divV", apply: (a) => (arity(a, 2, "div"), core.divV(value(a[0]!, "div"), value(a[1]!, "div"))) },
  neg: { promise: "core.mulV", apply: (a) => (arity(a, 1, "neg"), core.mulV(core.exact(core.q(-1)), value(a[0]!, "neg"))) },
  pow: {
    promise: "core.pow",
    apply: (a) => (arity(a, 2, "pow"), E(core.pow(q1(a[0]!, "pow"), int(a[1]!, "pow の指数")))),
  },
  sqrt: { promise: "core.sqrt", apply: (a) => (arity(a, 1, "sqrt"), core.sqrt(q1(a[0]!, "sqrt"))) },
  abs: one("core.absolute", "abs", core.absolute),
  floor: one("core.floor", "floor", core.floor),
  ceil: one("core.ceil", "ceil", core.ceil),
  floorDiv: two("core.floorDiv", "floorDiv", core.floorDiv),
  mod: two("core.mod", "mod", core.mod),
  round: {
    promise: "core.roundHalfUp",
    apply: (a) => (arity(a, 2, "round"), E(core.roundHalfUp(value(a[0]!, "round"), int(a[1]!, "round の桁")).value)),
  },
  // データの要約
  sum: data("core.sum", "sum", core.sum),
  count: data("core.count", "count", core.count),
  mean: data("core.mean", "mean", core.mean),
  median: data("core.median", "median", core.median),
  max: data("core.max", "max", core.max),
  min: data("core.min", "min", core.min),
  range: data("core.range", "range", core.range),
  sumSq: data("core.sumSq", "sumSq", core.sumSq),
  dataVar: data("core.dataVar", "dataVar", core.dataVar),
  unbiasedVar: data("core.unbiasedVar", "unbiasedVar", core.unbiasedVar),
  dataSd: data("core.dataSd", "dataSd", core.dataSd),
  sampleSd: data("core.sampleSd", "sampleSd", core.sampleSd),
  cv: data("core.cv", "cv", core.cv),
  geometricMean: data("core.geometricMean", "geometricMean", core.geometricMean),
  harmonicMean: data("core.harmonicMean", "harmonicMean", core.harmonicMean),
  quantile: {
    promise: "core.quantile",
    apply: (a) => (arity(a, 2, "quantile"), E(core.quantile(list(a[0]!, "quantile"), q1(a[1]!, "quantile の p")))),
  },
  weightedMean: {
    promise: "core.weightedMean",
    apply: (a) => (arity(a, 2, "weightedMean"), E(core.weightedMean(list(a[0]!, "weightedMean"), list(a[1]!, "weightedMean の重み")))),
  },
  // 並びの基本と、教科書の動く図のための関数（2026-12-11）
  product: data("core.product", "product", core.product),
  addEach: listOut("core.addEach", "addEach", (xs, k) => core.addEach(xs, k)),
  divEach: listOut("core.divEach", "divEach", (xs, k) => core.divEach(xs, k)),
  mulEach: listOut("core.mulEach", "mulEach", (xs, k) => core.mulEach(xs, k)),
  countInRange: {
    promise: "core.countInRangeLeftClosed",
    apply: (a) => (arity(a, 3, "countInRange"), E(core.countInRangeLeftClosed(list(a[0]!, "countInRange"), q1(a[1]!, "countInRange の下の端"), q1(a[2]!, "countInRange の上の端")))),
  },
  countBelow: { promise: "core.countBelow", apply: (a) => (arity(a, 2, "countBelow"), E(core.countBelow(list(a[0]!, "countBelow"), q1(a[1]!, "countBelow の端")))) },
  sort: { promise: "core.sortAsc", apply: (a) => (arity(a, 1, "sort"), core.sortAsc(list(a[0]!, "sort")).map(E)) },
  cumsum: { promise: "core.cumsum", apply: (a) => (arity(a, 1, "cumsum"), core.cumsum(list(a[0]!, "cumsum")).map(E)) },
  at: { promise: "core.at", apply: (a) => (arity(a, 2, "at"), E(core.at(list(a[0]!, "at"), q1(a[1]!, "at の番号")))) },
  countBins: {
    promise: "core.countBinsLeftClosed",
    apply: (a) => (arity(a, 3, "countBins"), core.countBinsLeftClosed(list(a[0]!, "countBins"), q1(a[1]!, "countBins の下の端"), q1(a[2]!, "countBins の幅")).map(E)),
  },
  countsMedian: { promise: "core.countsMedianPositions", apply: (a) => (arity(a, 1, "countsMedian"), core.countsMedianPositions(list(a[0]!, "countsMedian")).map(E)) },
  modes: { promise: "core.modes", apply: (a) => (arity(a, 1, "modes"), core.modes(list(a[0]!, "modes")).map(E)) },
  modesRepeated: { promise: "core.modesRepeated", apply: (a) => (arity(a, 1, "modesRepeated"), core.modesRepeated(list(a[0]!, "modesRepeated")).map(E)) },
  quartiles: {
    promise: "core.quartiles",
    apply: (a) => {
      arity(a, 1, "quartiles");
      const r = core.quartiles(list(a[0]!, "quartiles"));
      return [r.q1, r.q2, r.q3].map(E);
    },
  },
  trimmedMean: { promise: "core.trimmedMean", apply: (a) => (arity(a, 2, "trimmedMean"), E(core.trimmedMean(list(a[0]!, "trimmedMean"), q1(a[1]!, "trimmedMean の割合")))) },
  // 大小（場合分けの if に使う。真は 1・偽は 0 のちょうどの数）
  eq: compare("eq", (c) => c === 0),
  ne: compare("ne", (c) => c !== 0),
  lt: compare("lt", (c) => c < 0),
  le: compare("le", (c) => c <= 0),
  gt: compare("gt", (c) => c > 0),
  ge: compare("ge", (c) => c >= 0),
  // 教材の式の木にある名前で、まだ芯に無いもの
  prod: null,
  int: null,
  fn: null,
};

export const OPS: Readonly<Record<string, Op>> = Object.fromEntries(
  Object.entries(BASE).map(([k, op]) => [k, op && QUANTITY[k] ? { ...op, quantity: QUANTITY[k] } : op]),
);

export const CORE_ID = "tally-math";
export const CORE_VERSION = "0.1.0";

/** 数を書いた文字を、浮動小数を経ずに芯の値にする（並びは要素ごと）。 */
function fromData(d: string | readonly string[]): Datum {
  if (Array.isArray(d)) return d.map((s) => core.exact(core.q(s)));
  if (typeof d !== "string") throw new RangeError("データは数を書いた文字か、その並び");
  return core.exact(core.q(d));
}
function inDomain(v: Datum, d: contract.Range): boolean {
  const ok = (x: Value) => {
    const lo = d.min === undefined ? 1 : core.compareToRational(x, core.q(d.min));
    const hi = d.max === undefined ? -1 : core.compareToRational(x, core.q(d.max));
    return (d.minOpen ? lo > 0 : lo >= 0) && (d.maxOpen ? hi < 0 : hi <= 0);
  };
  return isList(v) ? v.every(ok) : ok(v);
}

/** 場合分けの if：ちょうどの 1 は真、ちょうどの 0 は偽。それ以外（2・根・並びなど）は止める（真偽の取り違えを黙って通さない）。 */
function isTrue(v: Datum): boolean {
  if (isList(v) || v.kind !== "exact" || v.value.d !== 1n || (v.value.n !== 0n && v.value.n !== 1n))
    throw new RangeError("場合分けの if は、大小の演算（eq・lt など）の結果（1 か 0）にする");
  return v.value.n === 1n;
}

/** 骨格の評価（contract.evaluate・evaluateAll）に渡す芯の約束。 */
export const SPEC: contract.CoreSpec<Datum> = { id: CORE_ID, version: CORE_VERSION, ops: OPS, fromData, inDomain, isTrue };
