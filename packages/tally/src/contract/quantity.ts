// 量の種類（2026-12-10）：値を計算する前に、式の使い方の誤りを止める（物理の次元解析と同じ考え方）。分野を問わない。
// 量は 3 つの欄で表す（types.ts の Quantity）：単位の指数（unit）・どの範囲の量か（scope）・率か（ratio）。
// 止めるもの：
//   単位の違う量を足す・比べる／範囲の違う率を足す・比べる／
//   率を範囲の違う額に掛ける・範囲の違う率で額を戻す（例：店全体の売変率で、コアの粗売上を戻す）／
//   率を足し合わせる・平均する（額を積み上げてから最後に 1 回だけ割る）／単位の合わない平方根（分散と標準偏差の取り違え）／
//   契約に書いた量と、木から求めた量の食い違い／つなぎで来た量を、理由（仮定）なしに別の範囲として使う。
// 芯は演算ごとに規則（QuantityRule）を宣言する。規則の無い演算の結果は「分からない」（止めないが、その先は確かめない）。
import type { CasesNode, Contract, Quantity, QuantityRule, SymbolSpec, TreeNode } from "./types";

type Q = (Quantity & { readonly literal?: boolean }) | undefined;

const unitOf = (q: Quantity) => q.unit ?? {};
const keyOf = (u: Readonly<Record<string, number>>) =>
  Object.entries(u)
    .filter(([, e]) => e !== 0)
    .sort(([a], [b]) => (a < b ? -1 : 1))
    .map(([k, e]) => (e === 1 ? k : `${k}^${e}`))
    .join("·");
const sameUnit = (a: Quantity, b: Quantity) => keyOf(unitOf(a)) === keyOf(unitOf(b));
const lit = (q: Q) => q !== undefined && q.literal === true;
const scaled = (q: Quantity, f: number): Record<string, number> => {
  const u: Record<string, number> = {};
  for (const [k, e] of Object.entries(unitOf(q))) u[k] = e * f;
  return u;
};
const combine = (a: Quantity, b: Quantity, sign: 1 | -1) => {
  const u: Record<string, number> = { ...unitOf(a) };
  for (const [k, e] of Object.entries(unitOf(b))) u[k] = (u[k] ?? 0) + sign * e;
  for (const k of Object.keys(u)) if (u[k] === 0) delete u[k];
  return u;
};
const make = (unit: Record<string, number>, scope?: string, ratio?: boolean): Quantity => ({
  unit,
  ...(scope !== undefined ? { scope } : {}),
  ...(ratio ? { ratio: true } : {}),
});
const clash = (a: Quantity, b: Quantity) => a.scope !== undefined && b.scope !== undefined && a.scope !== b.scope;

/** 人が読む形（止める理由に使う）。 */
export function describe(q: Quantity | undefined): string {
  if (q === undefined) return "分からない量";
  const where = q.scope ? `${q.scope}の` : "";
  if (q.ratio) return `${where}率`;
  const u = keyOf(unitOf(q));
  return u ? `${where}量（${u}）` : `${where}単位の無い数`;
}

export class QuantityError extends Error {}

/** 演算 1 つの規則を当てる。args は引数の量（分からない量は undefined）。 */
function rule(r: QuantityRule, op: string, args: Q[]): Q {
  const known = args.filter((a): a is Quantity & { literal?: boolean } => a !== undefined && !lit(a));
  switch (r) {
    case "same":
    case "compare": {
      const verb = r === "compare" ? "比べ" : "足し引きし";
      for (let i = 1; i < known.length; i++) {
        const a = known[0]!, b = known[i]!;
        if (!sameUnit(a, b) || !!a.ratio !== !!b.ratio) throw new QuantityError(`${op}：種類の違う量（${describe(a)} と ${describe(b)}）を${verb}ている`);
        if ((a.ratio || b.ratio) && clash(a, b)) throw new QuantityError(`${op}：範囲の違う率（${describe(a)} と ${describe(b)}）を${verb}ている`);
      }
      if (r === "compare") return make({});
      if (args.some((a) => a === undefined)) return undefined;
      if (known.length === 0) return { unit: {}, literal: true };
      const f = known[0]!;
      const scope = known.every((a) => a.scope === f.scope) ? f.scope : undefined;
      return make({ ...unitOf(f) }, scope, f.ratio);
    }
    case "mul":
    case "div": {
      if (args.some((a) => a === undefined)) return undefined;
      const [a, b] = args as (Quantity & { literal?: boolean })[];
      if (lit(b!)) return a;
      if (r === "mul" && lit(a!)) return b;
      // 率と額を組み合わせる所：範囲が同じでなければ止める
      const [rate, amount] = a!.ratio && !b!.ratio ? [a!, b!] : b!.ratio && !a!.ratio ? [b!, a!] : [undefined, undefined];
      if (rate && amount && keyOf(unitOf(amount)) !== "" && clash(rate, amount))
        throw new QuantityError(
          r === "mul" || rate === a
            ? `${op}：${describe(rate)}を、範囲の違う額（${describe(amount)}）に掛け合わせている`
            : `${op}：${describe(amount)}を、範囲の違う率（${describe(rate)}）で戻している`,
        );
      if (rate && amount) return make({ ...unitOf(amount) }, amount.scope ?? rate.scope);
      if (r === "div" && sameUnit(a!, b!) && keyOf(unitOf(a!)) !== "" && !a!.ratio && !b!.ratio)
        return make({}, a!.scope === b!.scope ? a!.scope : undefined, true);
      if (a!.ratio && b!.ratio) return make({}, undefined, false);
      return make(combine(a!, b!, r === "mul" ? 1 : -1));
    }
    case "sqrt": {
      const [a] = args;
      if (a === undefined) return undefined;
      const u: Record<string, number> = {};
      for (const [k, e] of Object.entries(unitOf(a))) {
        if (e % 2 !== 0) throw new QuantityError(`${op}：単位 ${keyOf(unitOf(a))} の平方根は単位が合わない`);
        u[k] = e / 2;
      }
      return make(u, a.scope);
    }
    case "square":
      return args[0] === undefined ? undefined : make(scaled(args[0], 2), args[0].scope);
    case "keep":
      return args[0];
    case "pure":
      return make({});
    case "sumOf":
    case "meanOf": {
      const [a] = args;
      if (a === undefined) return undefined;
      if (a.ratio) throw new QuantityError(`${op}：率（${describe(a)}）を${r === "sumOf" ? "足し合わせ" : "平均し"}ている。額を積み上げてから最後に 1 回だけ割る`);
      return a;
    }
    case "varOf":
      return args[0] === undefined ? undefined : make(scaled(args[0], 2), args[0].scope);
  }
}

const same = (a: Quantity, b: Quantity) => sameUnit(a, b) && !!a.ratio === !!b.ratio && !clash(a, b);

/**
 * 契約の木の量を求める。incoming は記号 → つなぎで来た量（前の契約の量）。量の合わない使い方は QuantityError で止める。
 * 記号に書いた量と、つなぎで来た量の範囲が違うとき：記号に仮定（assumption）の条件があれば読み替えてよい（範囲の読み替えには理由を書く）。
 */
export function quantityOf(
  rules: Readonly<Record<string, QuantityRule | undefined>>,
  c: Contract,
  incoming: Readonly<Record<string, Quantity | undefined>> = {},
): Quantity | undefined {
  const spec = new Map<string, SymbolSpec>(c.symbols.map((s) => [s.key, s]));
  const symQ = (k: string): Q => {
    const s = spec.get(k);
    const mine = s?.quantity;
    const came = incoming[k];
    if (mine && came && !same(mine, came)) {
      if (!sameUnit(mine, came) || !!mine.ratio !== !!came.ratio)
        throw new QuantityError(`記号 ${k}：来た量（${describe(came)}）と、書いた量（${describe(mine)}）の種類が違う`);
      if (!(s?.conditions ?? []).some((x) => x.kind === "assumption"))
        throw new QuantityError(`記号 ${k}：来た量（${describe(came)}）を ${describe(mine)} として使うには、読み替えの仮定（assumption）を書く`);
    }
    return mine ?? came;
  };
  const ev = (n: TreeNode): Q => {
    if ("num" in n) return { unit: {}, literal: true };
    if ("sym" in n) return symQ(n.sym as string);
    if ("cases" in n) {
      const cn = n as CasesNode;
      for (const k of cn.cases) ev(k.if);
      return rule("same", "場合分けの枝", [...cn.cases.map((k) => ev(k.then)), ev(cn.else)]);
    }
    const r = rules[n.op as string];
    const args = (n.args as TreeNode[]).map(ev);
    return r === undefined ? undefined : rule(r, n.op as string, args);
  };
  const got = ev(c.tree);
  const q = got && !lit(got) ? make({ ...unitOf(got) }, got.scope, got.ratio) : got && make({});
  if (c.quantity && q) {
    const d = c.quantity;
    if (!sameUnit(d, q) || !!d.ratio !== !!q.ratio || clash(d, q))
      throw new QuantityError(`契約の量は ${describe(d)} と書いたが、木は ${describe(q)} になる`);
  }
  return c.quantity ?? q;
}
