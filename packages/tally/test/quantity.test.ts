// 量の種類の確かめ（contract.quantityOf）。値を計算せず、式の使い方の誤りを止める（物理の次元解析と同じ考え方）。分野を問わない。
// 想定する故障：単位の違う量・土台の違う率を足しても通す／率を土台の違う額に掛ける・土台の違う率で額を戻すのを通す（小売の推定法の粗売上で起きた形）／
//   率を足し合わせる・平均する（額を積み上げてから割る、の違反）／単位の合わない平方根（分散と標準偏差の取り違え）／
//   契約に書いた量と木の量の食い違い／つなぎで来た量を、理由（仮定）なしに別の土台として使う。
import { describe, expect, it } from "vitest";
import { contract } from "../src";

const rules: Record<string, contract.QuantityRule> = {
  add: "same", sub: "same", mul: "mul", div: "div", sqrt: "sqrt", mean: "meanOf", sum: "sumOf", var: "varOf", eq: "compare",
};
const yen = (scope?: string): contract.Quantity => ({ unit: { 円: 1 }, ...(scope ? { scope } : {}) });
const rate = (scope: string): contract.Quantity => ({ unit: {}, scope, ratio: true });
const S = (k: string) => ({ sym: k });
const op = (o: string, ...args: contract.TreeNode[]) => ({ op: o, args });
const c = (tree: contract.TreeNode, q: Record<string, contract.Quantity | undefined>, extra: Partial<contract.Contract> = {}): contract.Contract => ({
  id: "Q", version: 1, kind: "calc", meaning: "量の見本", tree, citations: [],
  symbols: Object.entries(q).map(([key, quantity]) => ({ key, meaning: key, ...(quantity ? { quantity } : {}) })),
  ...extra,
} as contract.Contract);
const q = (ct: contract.Contract, incoming = {}) => contract.quantityOf(rules, ct, incoming);

describe("止める使い方", () => {
  it.each([
    ["額と率を足す", c(op("add", S("a"), S("r")), { a: yen("コア"), r: rate("コア") }), /種類の違う量/],
    ["範囲の違う率を足す", c(op("add", S("r"), S("s")), { r: rate("店全体"), s: rate("コア") }), /範囲の違う率/],
    ["率を範囲の違う額に掛ける", c(op("mul", S("a"), S("r")), { a: yen("コア"), r: rate("店全体") }), /範囲の違う額/],
    ["範囲の違う率で額を戻す（1 − 率 で割る）", c(op("div", S("a"), op("sub", { num: "1" }, S("r"))), { a: yen("コア"), r: rate("店全体") }), /範囲の違う率.*戻して/],
    ["率を平均する", c(op("mean", S("r")), { r: rate("日") }), /平均し.*額を積み上げてから/],
    ["率を足し合わせる", c(op("sum", S("r")), { r: rate("日") }), /足し合わせ/],
    ["単位の合わない平方根（標準偏差を分散のつもりで根にする）", c(op("sqrt", S("sd")), { sd: { unit: { 点: 1 } } }), /平方根は単位が合わない/],
    ["単位の違う量を比べる", c(op("eq", S("a"), S("b")), { a: yen(), b: { unit: { 個: 1 } } }), /比べ/],
    ["契約に書いた量と木の量が違う", c(op("div", S("a"), S("b")), { a: yen("コア"), b: yen("コア") }, { quantity: yen() }), /契約の量は/],
  ])("%s", (_n, ct, msg) => {
    expect(() => q(ct)).toThrow(msg);
  });
});

describe("通す使い方", () => {
  it("同じ範囲の額 ÷ 額 は、その範囲の率になる", () => {
    expect(q(c(op("div", S("g"), S("s")), { g: yen("コア"), s: yen("コア") }))).toEqual(rate("コア"));
  });
  it("同じ範囲の率で額を戻すと、その範囲の額になる", () => {
    expect(q(c(op("div", S("a"), op("sub", { num: "1" }, S("r"))), { a: yen("コア"), r: rate("コア") }))).toEqual(yen("コア"));
  });
  it("分散の平方根は、元の単位になる", () => {
    expect(q(c(op("sqrt", op("var", S("x"))), { x: { unit: { 点: 1 } } }))).toEqual({ unit: { 点: 1 } });
  });
  it("規則の無い演算の結果は「分からない」（止めない）", () => {
    expect(q(c(op("pow", S("a"), { num: "2" }), { a: yen() }))).toBeUndefined();
  });
  it("場合分けの枝は同じ量（0 と率）", () => {
    const t = { cases: [{ if: op("eq", S("s"), { num: "0" }), then: { num: "0" } }], else: op("div", S("g"), S("s")) };
    expect(q(c(t, { g: yen("コア"), s: yen("コア") }))).toEqual(rate("コア"));
  });
});

describe("つなぎで来た量の読み替え", () => {
  const ct = (assume: boolean) =>
    ({
      ...c(op("mul", S("g"), op("sub", { num: "1" }, S("m"))), { g: yen("コア"), m: rate("コア") }),
      symbols: [
        { key: "g", meaning: "粗売上", quantity: yen("コア") },
        { key: "m", meaning: "値入率", quantity: rate("コア"), ...(assume ? { conditions: [{ kind: "assumption", text: "仕入の値入率が、売れた品にもそのまま当てはまる" }] } : {}) },
      ],
    }) as contract.Contract;
  it("来た量（仕入の率）を別の範囲（コアの売上）として使うには、仮定を書く", () => {
    expect(() => q(ct(false), { m: rate("仕入") })).toThrow(/読み替えの仮定/);
    expect(q(ct(true), { m: rate("仕入") })).toEqual(yen("コア"));
  });
  it("来た量と書いた量の種類（額と率）が違えば、仮定があっても止める", () => {
    expect(() => q(ct(true), { m: yen("コア") })).toThrow(/種類が違う/);
  });
});
