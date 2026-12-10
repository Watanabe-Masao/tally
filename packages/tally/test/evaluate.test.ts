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
    half: { promise: "toy.half", apply: ([a]) => { if (a! % 2) throw new RangeError("奇数は半分にしない"); return a! / 2; } },
    later: null,
  },
  fromData: (d) => (Array.isArray(d) ? d.join("").length : String(d).length),
  inDomain: (v, d) => (d.min === undefined || v >= Number(d.min)) && (d.max === undefined || v <= Number(d.max)),
};
const calc = (tree: contract.TreeNode, symbols: contract.SymbolSpec[] = [{ key: "x", meaning: "名前" }]): contract.Contract => ({
  id: "C-1", version: 1, kind: "calc", tree, symbols, citations: [],
});
const src = { x: { from: "data", ref: "D-1" } } as const;

describe("契約の評価", () => {
  it("対応表を通して計算し、通った約束を順に via に、記号の出どころを inputs に残す", () => {
    const r = contract.evaluate(toy, calc({ op: "half", args: [{ op: "add", args: [{ sym: "x" }, { num: "abcd" }] }] }), { x: "ab" }, src);
    expect(r).toEqual({ contract: "C-1", version: 1, value: 3, via: ["toy.add", "toy.half"], inputs: src });
  });
  it.each([
    ["主張の契約", { ...calc({ sym: "x" }), kind: "claim" } as contract.Contract, { x: "a" }, src, /主張/],
    ["約束の無い記号", calc({ sym: "y" }), { y: "a" }, { y: src.x }, /y の約束/],
    ["使われない記号", calc({ num: "1" }), {}, {}, /使われていない/],
    ["値の無い記号", calc({ sym: "x" }), {}, src, /値が無い/],
    ["出どころの無い記号", calc({ sym: "x" }), { x: "a" }, {}, /出どころが無い/],
    ["範囲の外", calc({ sym: "x" }, [{ key: "x", meaning: "名前", domain: { max: "2" } }]), { x: "abc" }, src, /範囲の外/],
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
