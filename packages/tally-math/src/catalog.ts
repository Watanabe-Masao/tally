// 関数の一覧（ID。2026-12-11。設計の文書「ID」）：純粋関数（P-…）と複合関数（C-…）。Assure は ID で呼ぶ（call）。
// ID の形は決めたが、最初の版を出すまでは中身を動かしてよい（仮。外部レビュー 3）。
// 純粋関数と、今は芯のコードで書いている複合関数は op（spec.ts の対応表の名前）で結ぶ。新しい複合関数は tree で、ID の組み合わせとして書く
//（純粋関数だけでできていることが見て分かり、どの ID が変わるとどこに響くかを一覧から追える）。
// 断り方：call は投げない。値か、断った理由を返す（純粋関数の約束：入力に対して出力を返す。断りも出力）。
import { exact, q } from "./core";
import { OPS, type Datum } from "./spec";

/** 複合関数の木：ID の呼び出し・引数・数。 */
export type Node = { readonly call: string; readonly args: readonly Node[] } | { readonly param: string } | { readonly num: string };

export type Entry = {
  readonly id: string;
  readonly kind: "pure" | "composite";
  /** 引数の名前（順番どおり） */
  readonly params: readonly string[];
  /** 何の値か（数学の定義。意味の名前は付けない） */
  readonly definition: string;
  readonly impl: { readonly op: string } | { readonly tree: Node };
};

const P = (id: string, op: string, params: string[], definition: string): Entry => ({ id, kind: "pure", params, definition, impl: { op } });
const Cop = (id: string, op: string, params: string[], definition: string): Entry => ({ id, kind: "composite", params, definition, impl: { op } });
const Ct = (id: string, params: string[], definition: string, tree: Node): Entry => ({ id, kind: "composite", params, definition, impl: { tree } });
const c = (call: string, ...args: Node[]): Node => ({ call, args });
const p = (param: string): Node => ({ param });
const n = (num: string): Node => ({ num });

export const CATALOG: readonly Entry[] = [
  // ---- 純粋関数（それ以上分けない物）
  P("P-ADD", "add", ["a", "b"], "a＋b（根が混ざれば近い値）"),
  P("P-SUB", "sub", ["a", "b"], "a−b（根が混ざれば近い値）"),
  P("P-MUL", "mul", ["a", "b"], "a×b"),
  P("P-DIV", "div", ["a", "b"], "a÷b（b＝0 は断る）"),
  P("P-NEG", "neg", ["a"], "−a"),
  P("P-POW-INT", "pow", ["a", "k"], "a の k 乗（k は整数）"),
  P("P-SQRT", "sqrt", ["a"], "a の正の平方根（a≧0）"),
  P("P-ABS", "abs", ["a"], "|a|"),
  P("P-FLOOR", "floor", ["a"], "a 以下の最大の整数"),
  P("P-CEIL", "ceil", ["a"], "a 以上の最小の整数"),
  P("P-FLOOR-DIV", "floorDiv", ["a", "b"], "⌊a÷b⌋"),
  P("P-MOD", "mod", ["a", "b"], "a−b·⌊a÷b⌋"),
  P("P-ROUND-HALF-AWAY-FROM-ZERO", "round", ["a", "digits"], "小数第 digits 位への四捨五入（ちょうど半分は 0 から遠い方へ。digits は 0〜20 の整数）"),
  P("P-EQ", "eq", ["a", "b"], "a＝b なら 1、でなければ 0"),
  P("P-LT", "lt", ["a", "b"], "a＜b なら 1、でなければ 0"),
  P("P-LE", "le", ["a", "b"], "a≦b なら 1、でなければ 0"),
  P("P-SUM", "sum", ["xs"], "並びの合計 Σx"),
  P("P-COUNT", "count", ["xs"], "並びの個数 n"),
  P("P-PRODUCT", "product", ["xs"], "並びの積 Πx（空なら 1）"),
  P("P-MAX", "max", ["xs"], "並びの最大"),
  P("P-MIN", "min", ["xs"], "並びの最小"),
  P("P-AT", "at", ["xs", "i"], "並びの i 番目（0 から）"),
  P("P-ADD-EACH", "addEach", ["xs", "k"], "各要素に k を足した並び"),
  P("P-DIV-EACH", "divEach", ["xs", "k"], "各要素を k で割った並び"),
  P("P-MUL-EACH", "mulEach", ["xs", "k"], "各要素に k を掛けた並び"),
  P("P-COUNT-IN-RANGE-LEFT-CLOSED", "countInRange", ["xs", "a", "b"], "a 以上 b 未満の個数"),
  P("P-COUNT-BELOW", "countBelow", ["xs", "b"], "b 未満の個数"),
  P("P-SORT-ASC", "sort", ["xs"], "小さい順に並べ直した並び（順位の何番目かは P-AT で取り出す）"),
  P("P-CUMSUM", "cumsum", ["xs"], "累積和の並び"),
  P("P-COUNT-BINS-LEFT-CLOSED", "countBins", ["xs", "lo", "w"], "lo＋k·w 以上 lo＋(k＋1)·w 未満に入る個数の並び（lo から最大の値を含む階級まで）"),
  P("P-COUNTS-MEDIAN-POSITIONS", "countsMedian", ["counts"], "度数の並びで、(n＋1)÷2 番目の切り捨てと切り上げが入る段階の番号（0 から）の 2 つ"),
  // ---- 複合関数（今は芯のコードで書いている。段 2 で ID の組み合わせに書き直す）
  Cop("C-MEAN", "mean", ["xs"], "Σx÷n"),
  Cop("C-MEDIAN", "median", ["xs"], "小さい順に並べた真ん中（偶数個なら真ん中 2 つの平均）"),
  Cop("C-MODES-ALL-TIED", "modes", ["xs"], "いちばん多く出る値の全部（どれも 1 回ずつなら全部）"),
  Cop("C-MODES-REPEATED", "modesRepeated", ["xs"], "いちばん多く出る値の全部（どれも 1 回ずつなら無し）"),
  Cop("C-QUARTILES-HALVES", "quartiles", ["xs"], "Q1・Q2・Q3（中央値を除いた下半分・上半分の中央値）"),
  Cop("C-QUANTILE-LINEAR", "quantile", ["xs", "p"], "1＋p(n−1) 番目を前後の値で直線に補間"),
  Cop("C-TRIMMED-MEAN", "trimmedMean", ["xs", "p"], "両端から ⌊n·p⌋ 個ずつ除いた残りの平均"),
  Cop("C-RANGE", "range", ["xs"], "最大−最小"),
  Cop("C-SUM-SQ", "sumSq", ["xs"], "Σ(x−x̄)²"),
  Cop("C-VAR-N", "dataVar", ["xs"], "Σ(x−x̄)²÷n"),
  Cop("C-VAR-N1", "unbiasedVar", ["xs"], "Σ(x−x̄)²÷(n−1)"),
  Cop("C-SD-N", "dataSd", ["xs"], "√(Σ(x−x̄)²÷n)"),
  Cop("C-SD-N1", "sampleSd", ["xs"], "√(Σ(x−x̄)²÷(n−1))"),
  Cop("C-CV-N1", "cv", ["xs"], "√(Σ(x−x̄)²÷(n−1))÷x̄"),
  Cop("C-GEOMETRIC-MEAN", "geometricMean", ["xs"], "(Πx)^(1/n)（値はすべて正）"),
  Cop("C-HARMONIC-MEAN", "harmonicMean", ["xs"], "n÷Σ(1/x)（値はすべて正）"),
  Cop("C-WEIGHTED-MEAN", "weightedMean", ["xs", "ws"], "Σw·x÷Σw"),
  // ---- 複合関数（ID の組み合わせで書く。教科書の動く図の 9 つのモードで要るもの。2026-12-11）
  Ct("C-RELATIVE-CHANGE", ["before", "after"], "(after−before)÷before", c("P-DIV", c("P-SUB", p("after"), p("before")), p("before"))),
  Ct("C-CHAIN-RATE-2", ["r1", "r2"], "(1＋r1)(1＋r2)−1", c("P-SUB", c("P-MUL", c("P-ADD", n("1"), p("r1")), c("P-ADD", n("1"), p("r2"))), n("1"))),
  Ct("C-BACK-RATE", ["r"], "1÷(1＋r)−1", c("P-SUB", c("P-DIV", n("1"), c("P-ADD", n("1"), p("r"))), n("1"))),
  Ct("C-GROWTH-GEOMETRIC", ["rs"], "(Π(1＋r))^(1/n)−1", c("P-SUB", c("C-GEOMETRIC-MEAN", c("P-ADD-EACH", p("rs"), n("1"))), n("1"))),
  Ct("C-RELATIVE-FREQUENCIES", ["counts"], "各度数÷度数の合計", c("P-DIV-EACH", p("counts"), c("P-SUM", p("counts")))),
  Ct("C-RATIOS-TO-FIRST", ["xs"], "各要素÷最初の要素（指数は、これに 100 を掛けたもの）", c("P-DIV-EACH", p("xs"), c("P-AT", p("xs"), n("0")))),
  Ct("C-SHARE-IN-RANGE-LEFT-CLOSED", ["xs", "a", "b"], "a 以上 b 未満の個数÷個数", c("P-DIV", c("P-COUNT-IN-RANGE-LEFT-CLOSED", p("xs"), p("a"), p("b")), c("P-COUNT", p("xs")))),
  Ct("C-SHARE-BELOW", ["xs", "b"], "b 未満の個数÷個数（累積相対度数）", c("P-DIV", c("P-COUNT-BELOW", p("xs"), p("b")), c("P-COUNT", p("xs")))),
  Ct("C-CUMULATIVE-RELATIVE-FREQUENCIES", ["counts"], "累積度数÷度数の合計", c("P-DIV-EACH", c("P-CUMSUM", p("counts")), c("P-SUM", p("counts")))),
];

const BY_ID = new Map(CATALOG.map((e) => [e.id, e]));

export type Called = { readonly ok: true; readonly value: Datum; readonly via: readonly string[] } | { readonly ok: false; readonly reason: string };

function run(id: string, args: readonly Datum[], via: string[]): Datum {
  const e = BY_ID.get(id);
  if (!e) throw new RangeError(`ID ${id} は一覧に無い`);
  if (args.length !== e.params.length) throw new RangeError(`${id} は ${e.params.length} 個の引数を取る（今 ${args.length} 個）`);
  if (!via.includes(id)) via.push(id);
  if ("op" in e.impl) {
    const op = OPS[e.impl.op];
    if (!op) throw new RangeError(`${id} の実装 ${e.impl.op} が無い`);
    return op.apply(args);
  }
  const env = new Map(e.params.map((k, i) => [k, args[i]!]));
  const ev = (node: Node): Datum => {
    if ("num" in node) return exact(q(node.num));
    if ("param" in node) {
      if (!env.has(node.param)) throw new RangeError(`${id} の木に知らない引数 ${node.param}`);
      return env.get(node.param)!;
    }
    return run(node.call, node.args.map(ev), via);
  };
  return ev(e.impl.tree);
}

/** ID で関数を呼ぶ。投げずに、値か断った理由を返す。via は通った ID（呼んだ順）。 */
export function call(id: string, args: readonly Datum[]): Called {
  const via: string[] = [];
  try {
    return { ok: true, value: run(id, args, via), via };
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? e.message : String(e) };
  }
}

/** データ（数を書いた文字か、その並び）で呼ぶ。浮動小数を経ない。 */
export function callData(id: string, args: readonly (string | readonly string[])[]): Called {
  try {
    const ds: Datum[] = args.map((a) => (Array.isArray(a) ? a.map((s) => exact(q(s))) : exact(q(a as string))));
    return call(id, ds);
  } catch (e) {
    return { ok: false, reason: e instanceof Error ? e.message : String(e) };
  }
}

