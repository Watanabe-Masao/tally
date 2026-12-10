// Tally Contract：使う側が書いた契約を、芯の対応表を通して評価する仕組み（骨格。分野を問わない。設計の段 3）。
// 芯へ入る道はここだけ：木の演算は芯の対応表（CoreSpec.ops）にあるものしか通さない。通った約束を順に via に残す（台帳と影響の追跡の鎖）。
// 評価の前に止めるもの（契約の誤り。値を出す前に分かる）：主張の契約・記号の約束の無い記号・使われない記号・値や出どころの無い記号・範囲の外の値。
// 評価の途中で止めるもの：対応表に無い演算・まだ芯に無い演算（null）・芯が止めた計算（定義域の外など。芯の理由をそのまま付ける）。
export * from "./types";
import type { Contract, CoreSpec, DataValue, Evaluated, Source, TreeNode } from "./types";

/** 契約の誤り・評価できない理由。どの契約のどこで止まったかを付ける。 */
export class ContractError extends Error {
  constructor(
    readonly contract: string,
    message: string,
  ) {
    super(`${contract}：${message}`);
    this.name = "ContractError";
  }
}

const isObj = (x: unknown): x is Record<string, unknown> => typeof x === "object" && x !== null && !Array.isArray(x);

/** 木に出てくる記号（重なりなし・出た順）。形の違う節は止める。 */
export function symbolsOf(tree: TreeNode, id = "（木）"): string[] {
  const out: string[] = [];
  const walk = (n: unknown): void => {
    if (!isObj(n)) throw new ContractError(id, "木の節は { num } か { sym } か { op, args }");
    if ("sym" in n) {
      if (typeof n.sym !== "string" || n.sym === "") throw new ContractError(id, "記号の名前が空");
      if (!out.includes(n.sym)) out.push(n.sym);
    } else if ("op" in n) {
      if (typeof n.op !== "string" || !Array.isArray(n.args)) throw new ContractError(id, "演算の節は op（名前）と args（並び）");
      n.args.forEach(walk);
    } else if (!("num" in n)) throw new ContractError(id, "木の節は { num } か { sym } か { op, args }");
  };
  walk(tree);
  return out;
}

/** 契約を評価する。values は記号 → データ（文字か文字の並び）、sources は記号 → 出どころ。 */
export function evaluate<V>(
  core: CoreSpec<V>,
  c: Contract,
  values: Readonly<Record<string, DataValue>>,
  sources: Readonly<Record<string, Source>>,
): Evaluated<V> {
  if (c.kind !== "calc") throw new ContractError(c.id, "主張の契約は評価しない（値を出さない）");
  const used = symbolsOf(c.tree, c.id);
  const specs = new Map(c.symbols.map((s) => [s.key, s]));
  if (specs.size !== c.symbols.length) throw new ContractError(c.id, "同じ記号の約束が 2 つある");
  for (const k of used) if (!specs.has(k)) throw new ContractError(c.id, `記号 ${k} の約束（意味と範囲）が無い`);
  for (const k of specs.keys()) if (!used.includes(k)) throw new ContractError(c.id, `記号 ${k} は木で使われていない`);

  const env = new Map<string, V>();
  for (const k of used) {
    if (!Object.hasOwn(values, k)) throw new ContractError(c.id, `記号 ${k} の値が無い`);
    if (!Object.hasOwn(sources, k)) throw new ContractError(c.id, `記号 ${k} の出どころが無い`);
    const v = core.fromData(values[k]!);
    const d = specs.get(k)!.domain;
    if (d && !core.inDomain(v, d)) throw new ContractError(c.id, `記号 ${k} の値が範囲の外`);
    env.set(k, v);
  }

  const via: string[] = [];
  const ev = (n: TreeNode): V => {
    if ("num" in n) {
      if (typeof n.num !== "string" && typeof n.num !== "number") throw new ContractError(c.id, "数の節は数か数の文字");
      return core.fromData(String(n.num));
    }
    if ("sym" in n) return env.get(n.sym as string)!;
    if (!Object.hasOwn(core.ops, n.op)) throw new ContractError(c.id, `演算 ${n.op} は芯 ${core.id} の対応表に無い`);
    const op = core.ops[n.op];
    if (op === null || op === undefined) throw new ContractError(c.id, `演算 ${n.op} はまだ芯 ${core.id} に無い`);
    const args = n.args.map(ev);
    let v: V;
    try {
      v = op.apply(args);
    } catch (e) {
      throw new ContractError(c.id, `${n.op}（${op.promise}）で止まった：${e instanceof Error ? e.message : String(e)}`);
    }
    if (!via.includes(op.promise)) via.push(op.promise);
    return v;
  };
  const value = ev(c.tree);
  const inputs = Object.fromEntries(used.map((k) => [k, sources[k]!]));
  return { contract: c.id, version: c.version, value, via, inputs };
}
