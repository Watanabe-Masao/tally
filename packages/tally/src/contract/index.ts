// Tally Contract：使う側が書いた契約を、芯の対応表を通して評価する仕組み（骨格。分野を問わない。設計の段 3）。
// 芯へ入る道はここだけ：木の演算は芯の対応表（CoreSpec.ops）にあるものしか通さない。通った約束を順に via に残す（台帳と影響の追跡の鎖）。
// 評価の前に止めるもの（契約の誤り。値を出す前に分かる）：主張の契約・記号の約束の無い記号・使われない記号・値や出どころの無い記号・
// 要件・仮定を外れた記号の値（目安を外れた値は止めずに notices に知らせる。結果の値の条件も同じ）。
// 評価の途中で止めるもの：対応表に無い演算・まだ芯に無い演算（null）・芯が止めた計算（定義域の外など。芯の理由をそのまま付ける）。
// 契約のつなぎ（evaluateAll）：記号の出どころが「前の契約の結果」なら、その契約を先に評価して値を渡す。輪・無い契約は止める。
export * from "./types";
export { quantityOf, describe as describeQuantity, QuantityError } from "./quantity";
import { quantityOf, QuantityError } from "./quantity";
import type { Quantity } from "./types";
import type { CasesNode, Condition, Contract, CoreSpec, DataValue, Evaluated, Notice, Source, TreeNode } from "./types";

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
  const bad = () => new ContractError(id, "木の節は { num } か { sym } か { op, args } か { cases, else }");
  const walk = (n: unknown): void => {
    if (!isObj(n)) throw bad();
    if ("sym" in n) {
      if (typeof n.sym !== "string" || n.sym === "") throw new ContractError(id, "記号の名前が空");
      if (!out.includes(n.sym)) out.push(n.sym);
    } else if ("op" in n) {
      if (typeof n.op !== "string" || !Array.isArray(n.args)) throw new ContractError(id, "演算の節は op（名前）と args（並び）");
      n.args.forEach(walk);
    } else if ("cases" in n) {
      if (!Array.isArray(n.cases) || n.cases.length === 0 || !("else" in n))
        throw new ContractError(id, "場合分けの節は cases（1 つ以上）と else");
      for (const k of n.cases) {
        if (!isObj(k) || !("if" in k) || !("then" in k)) throw new ContractError(id, "場合分けの 1 つは { if, then }");
        walk(k.if);
        walk(k.then);
      }
      walk(n.else);
    } else if (!("num" in n)) throw bad();
  };
  walk(tree);
  return out;
}

/** 契約の形を確かめ、使う記号を返す（値を出す前に分かる誤りを止める）。 */
function check(c: Contract): string[] {
  if (c.kind !== "calc") throw new ContractError(c.id, "主張の契約は評価しない（値を出さない）");
  const used = symbolsOf(c.tree, c.id);
  const keys = c.symbols.map((s) => s.key);
  if (new Set(keys).size !== keys.length) throw new ContractError(c.id, "同じ記号の約束が 2 つある");
  for (const k of used) if (!keys.includes(k)) throw new ContractError(c.id, `記号 ${k} の約束（意味と範囲）が無い`);
  for (const k of keys) if (!used.includes(k)) throw new ContractError(c.id, `記号 ${k} は木で使われていない`);
  return used;
}

/** 値のそろった記号で木を計算する。 */
const KIND = { requirement: "要件", assumption: "仮定", guide: "目安" } as const;

/** 条件を当てる：要件・仮定を外れたら止め、目安を外れたら知らせに足す（範囲の無い条件は文だけ）。 */
function apply<V>(core: CoreSpec<V>, c: Contract, conds: readonly Condition[] | undefined, v: V, symbol: string | undefined, notices: Notice[]) {
  for (const k of conds ?? []) {
    if (!k.range || core.inDomain(v, k.range)) continue;
    const where = symbol === undefined ? "結果の値" : `記号 ${symbol} の値`;
    if (k.kind === "guide") notices.push({ contract: c.id, ...(symbol === undefined ? {} : { symbol }), text: `${where}が目安「${k.text}」を外れた` });
    else throw new ContractError(c.id, `${where}が${KIND[k.kind]}「${k.text}」を外れた`);
  }
}

/** 量の種類を確かめる（値を計算する前）。合わなければ契約の id を付けて止める。 */
function checkQuantity<V>(core: CoreSpec<V>, c: Contract, incoming: Readonly<Record<string, Quantity | undefined>> = {}): Quantity | undefined {
  const rules = Object.fromEntries(Object.entries(core.ops).map(([k, op]) => [k, op?.quantity]));
  try {
    return quantityOf(rules, c, incoming);
  } catch (e) {
    if (e instanceof QuantityError) throw new ContractError(c.id, `量が合わない：${e.message}`);
    throw e;
  }
}

function run<V>(
  core: CoreSpec<V>,
  c: Contract,
  used: string[],
  env: Map<string, V>,
  sources: Readonly<Record<string, Source>>,
  quantity?: Quantity,
): Evaluated<V> {
  const notices: Notice[] = [];
  for (const k of used) apply(core, c, c.symbols.find((s) => s.key === k)!.conditions, env.get(k)!, k, notices);
  const via: string[] = [];
  const ev = (n: TreeNode): V => {
    if ("num" in n) {
      if (typeof n.num !== "string" && typeof n.num !== "number") throw new ContractError(c.id, "数の節は数か数の文字");
      return core.fromData(String(n.num));
    }
    if ("sym" in n) return env.get(n.sym as string)!;
    if ("cases" in n) {
      const cn = n as CasesNode;
      for (const k of cn.cases) {
        let t: boolean;
        try {
          t = core.isTrue(ev(k.if));
        } catch (e) {
          if (e instanceof ContractError) throw e;
          throw new ContractError(c.id, `場合分けの if を真偽にできない：${e instanceof Error ? e.message : String(e)}`);
        }
        if (t) return ev(k.then);
      }
      return ev(cn.else);
    }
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
  apply(core, c, c.conditions, value, undefined, notices);
  const inputs = Object.fromEntries(used.map((k) => [k, sources[k]!]));
  return { contract: c.id, version: c.version, value, via, inputs, ...(quantity ? { quantity } : {}), notices };
}

/** 契約を 1 つ評価する。values は記号 → データ（文字か文字の並び）、sources は記号 → 出どころ（ここではデータだけ）。 */
export function evaluate<V>(
  core: CoreSpec<V>,
  c: Contract,
  values: Readonly<Record<string, DataValue>>,
  sources: Readonly<Record<string, Source>>,
): Evaluated<V> {
  const used = check(c);
  const quantity = checkQuantity(core, c);
  const env = new Map<string, V>();
  for (const k of used) {
    if (!Object.hasOwn(values, k)) throw new ContractError(c.id, `記号 ${k} の値が無い`);
    if (!Object.hasOwn(sources, k)) throw new ContractError(c.id, `記号 ${k} の出どころが無い`);
    if (sources[k]!.from !== "data") throw new ContractError(c.id, `記号 ${k} は前の契約の結果：evaluateAll で評価する`);
    env.set(k, core.fromData(values[k]!));
  }
  return run(core, c, used, env, sources, quantity);
}

/** つないだ契約の 1 つ：契約と、記号ごとの出どころ（データの ref か、前の契約の id）。 */
export type Linked = { readonly contract: Contract; readonly sources: Readonly<Record<string, Source>> };

/**
 * 契約をつないで評価する。出どころが「前の契約の結果」の記号は、その契約を先に評価した値を受け取る。
 * data は データの ref → データ。返すのは評価した順（前の契約が先）。輪・無い契約・無いデータ・同じ id の契約は止める。
 */
export function evaluateAll<V>(
  core: CoreSpec<V>,
  items: readonly Linked[],
  data: Readonly<Record<string, DataValue>>,
): Evaluated<V>[] {
  const byId = new Map<string, Linked>();
  for (const it of items) {
    if (byId.has(it.contract.id)) throw new ContractError(it.contract.id, "同じ id の契約が 2 つある");
    byId.set(it.contract.id, it);
  }
  const done = new Map<string, Evaluated<V>>();
  const order: Evaluated<V>[] = [];
  const visiting: string[] = [];
  const visit = (id: string): Evaluated<V> => {
    const got = done.get(id);
    if (got) return got;
    if (visiting.includes(id)) throw new ContractError(id, `契約のつなぎが輪になっている：${[...visiting.slice(visiting.indexOf(id)), id].join(" → ")}`);
    const it = byId.get(id)!;
    const c = it.contract;
    const used = check(c);
    visiting.push(id);
    const env = new Map<string, V>();
    const incoming: Record<string, Quantity | undefined> = {};
    for (const k of used) {
      if (!Object.hasOwn(it.sources, k)) throw new ContractError(id, `記号 ${k} の出どころが無い`);
      const s = it.sources[k]!;
      if (s.from === "data") {
        if (!Object.hasOwn(data, s.ref)) throw new ContractError(id, `記号 ${k} のデータ ${s.ref} が無い`);
        env.set(k, core.fromData(data[s.ref]!));
      } else {
        if (!byId.has(s.contract)) throw new ContractError(id, `記号 ${k} の出どころの契約 ${s.contract} が無い`);
        const up = visit(s.contract);
        env.set(k, up.value);
        incoming[k] = up.quantity;
      }
    }
    visiting.pop();
    const r = run(core, c, used, env, it.sources, checkQuantity(core, c, incoming));
    done.set(id, r);
    order.push(r);
    return r;
  };
  for (const it of items) visit(it.contract.id);
  return order;
}
