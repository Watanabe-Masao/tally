// 骨格の契約の評価（contract.evaluate）の形の決まり。数学を知らない「おもちゃの芯」（文字の長さを数える芯）で確かめる：
// 骨格が分野を問わずに動くこと自体も、ここで確かめている（数学の芯の正しさは Tally の外の Assure が確かめる）。
// 想定する故障：約束の無い記号・使われない記号・値や出どころの無い記号・範囲の外の値を通す／対応表に無い演算や null の演算を黙って通す／
// via に通った約束を残さない（台帳の鎖が切れる）／芯が止めた理由を落とす。
import { describe, expect, it } from "vitest";
import { contract } from "../src";

type V = number;
const toy: contract.CoreSpec<V> = {
  id: "toy",
  version: "0",
  ops: {
    add: { promise: "toy.add", apply: ([a, b]) => a! + b! },
    isZero: { promise: "toy.isZero", apply: ([a]) => (a === 0 ? 1 : 0) },
    half: { promise: "toy.half", apply: ([a]) => { if (a! % 2) throw new RangeError("奇数は半分にしない"); return a! / 2; } },
    later: null,
  },
  fromData: (d) => (Array.isArray(d) ? d.join("").length : String(d).length),
  inDomain: (v, d) => (d.min === undefined || v >= Number(d.min)) && (d.max === undefined || v <= Number(d.max)),
  isTrue: (v) => {
    if (v !== 0 && v !== 1) throw new RangeError("真偽は 0 か 1");
    return v === 1;
  },
};
const calc = (tree: contract.TreeNode, symbols: contract.SymbolSpec[] = [{ key: "x", meaning: "名前" }]): contract.Contract => ({
  id: "C-1", version: 1, kind: "calc", meaning: "おもちゃの量", tree, symbols, citations: [],
});
const src = { x: { from: "data", ref: "D-1" } } as const;

describe("契約の評価", () => {
  it("対応表を通して計算し、通った約束を順に via に、記号の出どころを inputs に残す", () => {
    const r = contract.evaluate(toy, calc({ op: "half", args: [{ op: "add", args: [{ sym: "x" }, { num: "abcd" }] }] }), { x: "ab" }, src);
    expect(r).toEqual({ contract: "C-1", version: 1, value: 3, via: ["toy.add", "toy.half"], inputs: src, notices: [] });
  });
  it.each([
    ["主張の契約", { ...calc({ sym: "x" }), kind: "claim" } as contract.Contract, { x: "a" }, src, /主張/],
    ["約束の無い記号", calc({ sym: "y" }), { y: "a" }, { y: src.x }, /y の約束/],
    ["使われない記号", calc({ num: "1" }), {}, {}, /使われていない/],
    ["値の無い記号", calc({ sym: "x" }), {}, src, /値が無い/],
    ["出どころの無い記号", calc({ sym: "x" }), { x: "a" }, {}, /出どころが無い/],
    ["要件を外れた値", calc({ sym: "x" }, [{ key: "x", meaning: "名前", conditions: [{ kind: "requirement", text: "2 字まで", range: { max: "2" } }] }]), { x: "abc" }, src, /記号 x の値が要件「2 字まで」を外れた/],
    ["仮定を外れた値", calc({ sym: "x" }, [{ key: "x", meaning: "名前", conditions: [{ kind: "assumption", text: "1 字以上", range: { min: "1" } }] }]), { x: "" }, src, /仮定「1 字以上」/],
    ["結果が要件を外れた", { ...calc({ sym: "x" }), conditions: [{ kind: "requirement", text: "3 字まで", range: { max: "3" } }] } as contract.Contract, { x: "abcd" }, src, /結果の値が要件/],
    ["対応表に無い演算", calc({ op: "mul", args: [{ sym: "x" }] }), { x: "a" }, src, /対応表に無い/],
    ["まだ芯に無い演算", calc({ op: "later", args: [{ sym: "x" }] }), { x: "a" }, src, /まだ芯/],
    ["芯が止めた計算（理由を付ける）", calc({ op: "half", args: [{ sym: "x" }] }), { x: "a" }, src, /toy\.half.*奇数/],
    ["形の違う節", calc({ foo: 1 } as unknown as contract.TreeNode), {}, {}, /木の節/],
  ])("%s は止める", (_name, c, values, sources, msg) => {
    expect(() => contract.evaluate(toy, c, values, sources as Record<string, contract.Source>)).toThrow(msg);
  });
  it("止めた理由には契約の id が付く", () => {
    expect(() => contract.evaluate(toy, calc({ sym: "x" }), {}, src)).toThrow(contract.ContractError);
    expect(() => contract.evaluate(toy, calc({ sym: "x" }), {}, src)).toThrow(/^C-1：/);
  });
});

// 場合分け：選ばれた枝だけを計算する（0 で割る枝を先に計算して止まらない）。
// 想定する故障：全部の枝を先に計算する／else に落ちない／真偽にならない値を黙って真にする。
describe("場合分け", () => {
  const tree: contract.TreeNode = { cases: [{ if: { op: "isZero", args: [{ sym: "x" }] }, then: { num: "" } }], else: { op: "half", args: [{ sym: "x" }] } };
  it("if が真なら then だけ（else の half は計算しない：奇数でも止まらない）", () => {
    const r = contract.evaluate(toy, calc(tree), { x: "" }, src);
    expect(r.value).toBe(0);
    expect(r.via).toEqual(["toy.isZero"]);
  });
  it("どれも真でなければ else", () => {
    expect(contract.evaluate(toy, calc(tree), { x: "ab" }, src).value).toBe(1);
  });
  it("真偽にならない if は止める", () => {
    const t2: contract.TreeNode = { cases: [{ if: { sym: "x" }, then: { num: "" } }], else: { num: "" } };
    expect(() => contract.evaluate(toy, calc(t2), { x: "abc" }, src)).toThrow(/真偽にできない/);
  });
  it("cases が空・else が無い形は止める", () => {
    expect(() => contract.symbolsOf({ cases: [], else: { num: 1 } } as unknown as contract.TreeNode)).toThrow(/場合分け/);
    expect(() => contract.symbolsOf({ cases: [{ if: { num: 1 }, then: { num: 1 } }] } as unknown as contract.TreeNode)).toThrow(/場合分け/);
  });
});

// 契約のつなぎ：前の契約の結果を、次の契約の記号の値にする。
// 想定する故障：順番を間違えて値が無いまま計算する／輪で止まらない（無限に回る）／無い契約・無いデータを黙って通す／出どころを inputs に残さない。
describe("契約のつなぎ（evaluateAll）", () => {
  const c = (id: string, tree: contract.TreeNode, keys: string[]): contract.Contract => ({
    id, version: 1, kind: "calc", meaning: id, tree, symbols: keys.map((key) => ({ key, meaning: key })), citations: [],
  });
  const A = { contract: c("A", { op: "add", args: [{ sym: "p" }, { sym: "q" }] }, ["p", "q"]), sources: { p: { from: "data", ref: "D-p" }, q: { from: "data", ref: "D-q" } } } as const;
  const B = { contract: c("B", { op: "half", args: [{ sym: "a" }] }, ["a"]), sources: { a: { from: "result", contract: "A" } } } as const;
  it("後ろの契約を先に並べても、前の契約から評価して値を渡す", () => {
    const r = contract.evaluateAll(toy, [B, A], { "D-p": "ab", "D-q": "cd" });
    expect(r.map((e) => [e.contract, e.value])).toEqual([["A", 4], ["B", 2]]);
    expect(r[1]!.inputs).toEqual({ a: { from: "result", contract: "A" } });
  });
  it.each([
    ["輪", [{ ...A, sources: { p: { from: "result", contract: "B" }, q: A.sources.q } }, B], { "D-q": "x" }, /輪/],
    ["無い契約", [B], {}, /契約 A が無い/],
    ["無いデータ", [A, B], { "D-p": "ab" }, /D-q が無い/],
    ["同じ id", [A, A], { "D-p": "a", "D-q": "b" }, /同じ id/],
  ])("%s は止める", (_n, items, data, msg) => {
    expect(() => contract.evaluateAll(toy, items as contract.Linked[], data)).toThrow(msg);
  });
  it("1 つずつの evaluate に前の結果を渡すと止める（つなぎは evaluateAll だけ）", () => {
    expect(() => contract.evaluate(toy, B.contract, { a: "x" }, B.sources)).toThrow(/evaluateAll/);
  });
});

// 条件の種類：目安は止めずに知らせる（言葉の定義と状態・条件はセット。渡辺さん 2026-12-10）。
// 想定する故障：目安を止める条件として扱う（ふつうでない日の値が消える）／知らせを落とす／範囲の無い条件（文だけ）で止める。
describe("条件の種類", () => {
  const guide = { kind: "guide", text: "ふつうは 3 字まで", range: { max: "3" } } as const;
  it("記号の値が目安を外れても値は出し、知らせる", () => {
    const r = contract.evaluate(toy, calc({ sym: "x" }, [{ key: "x", meaning: "名前", conditions: [guide] }]), { x: "abcd" }, src);
    expect(r.value).toBe(4);
    expect(r.notices).toEqual([{ contract: "C-1", symbol: "x", text: "記号 x の値が目安「ふつうは 3 字まで」を外れた" }]);
  });
  it("結果の値が目安を外れても値は出し、知らせる", () => {
    const r = contract.evaluate(toy, { ...calc({ sym: "x" }), conditions: [guide] } as contract.Contract, { x: "abcd" }, src);
    expect(r.notices).toEqual([{ contract: "C-1", text: "結果の値が目安「ふつうは 3 字まで」を外れた" }]);
  });
  it("範囲の無い条件（文だけ）では止めない", () => {
    const only = { kind: "requirement", text: "店が決める量" } as const;
    expect(contract.evaluate(toy, calc({ sym: "x" }, [{ key: "x", meaning: "名前", conditions: [only] }]), { x: "ab" }, src).notices).toEqual([]);
  });
});
