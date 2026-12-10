// Tally Contract の型（骨格。分野を問わない）。契約の中身は使う側（教材など）が書き、Tally は型と評価の仕組みだけを持つ。
// 計算の契約（評価して値を出す）と主張の契約（恒等式・関係・確率モデル。値を出さない）を分ける（外部レビュー A2）。
// 値の型 V は芯（数学の芯なら tally-math の Value）が決める。骨格は中身を知らない。

/** 木の節。教材の式の木（knowledge-net の formulaNode）と同じ形。木の型の持ち主は Tally（使う側はこれに合わせる）。 */
export type TreeNode =
  | { readonly num: number | string }
  | { readonly sym: string }
  | { readonly op: string; readonly args: readonly TreeNode[]; readonly [k: string]: unknown }
  | CasesNode;

/**
 * 場合分け（定義が場合で分かれる量。例：分母が 0 のときは 0 と定める）。上から順に if を確かめ、最初に真になった then だけを計算する。
 * どれも真でなければ else。選ばれなかった枝は計算しない（0 で割る枝を先に計算して止まらない）。真偽の決め方は芯（CoreSpec.isTrue）。
 */
export type CasesNode = {
  readonly cases: readonly { readonly if: TreeNode; readonly then: TreeNode }[];
  readonly else: TreeNode;
};

/** 記号の値の出どころ（外部レビュー T-04）：使う側のデータか、前の契約の評価の結果だけ。 */
export type Source = { readonly from: "data"; readonly ref: string } | { readonly from: "result"; readonly contract: string };

/** 記号の約束：意味と範囲（範囲は評価の前に確かめる。量の意味から来る条件はここ。芯には置かない）。 */
export type SymbolSpec = {
  readonly key: string;
  readonly meaning: string;
  readonly domain?: { readonly min?: string; readonly max?: string; readonly minOpen?: boolean; readonly maxOpen?: boolean };
};

/** 見せ方の指定（最後に見せる所。使う場所で上書きしてよい：外部レビュー A11）。中身は芯の見せ方が決める。 */
export type DisplaySpec = Readonly<Record<string, unknown>>;

/** 出典（意味の正しさの根拠）。 */
export type Citation = { readonly source: string; readonly locator: string };

type Base = {
  readonly id: string;
  readonly version: number;
  readonly tree: TreeNode;
  readonly symbols: readonly SymbolSpec[];
  readonly citations: readonly Citation[];
};
export type CalcContract = Base & { readonly kind: "calc"; readonly display?: DisplaySpec };
export type ClaimContract = Base & { readonly kind: "claim" };
export type Contract = CalcContract | ClaimContract;

/** 芯が骨格に渡すもの：木の演算 → 芯の約束の id と実装（対応表。使う側から芯に入る唯一の入口）、データの読み方、範囲の確かめ方。 */
export type CoreSpec<V> = {
  readonly id: string;
  readonly version: string;
  /** 演算の名前 → 芯の約束の id と実装。null は「まだ芯に無い演算」（評価すると理由を付けて止まる）。 */
  readonly ops: Readonly<Record<string, { readonly promise: string; readonly apply: (args: readonly V[]) => V } | null>>;
  /** 使う側のデータ（文字か、文字の並び）と木の中の数を、芯の値にする。読めない形は止める。 */
  readonly fromData: (data: DataValue) => V;
  /** 記号の範囲に入っているか（並びなら全部の要素）。 */
  readonly inDomain: (v: V, d: NonNullable<SymbolSpec["domain"]>) => boolean;
  /** 場合分けの if の値を真偽にする（真偽にならない値は止める）。 */
  readonly isTrue: (v: V) => boolean;
};

/** 使う側が渡すデータ：数を書いた文字か、その並び（浮動小数を経ない。外部レビュー T-02）。 */
export type DataValue = string | readonly string[];

/** 評価の結果：値と、通った芯の約束（台帳と影響の追跡の鎖になる）。 */
export type Evaluated<V> = {
  readonly contract: string;
  readonly version: number;
  readonly value: V;
  readonly via: readonly string[];
  readonly inputs: Readonly<Record<string, Source>>;
};
