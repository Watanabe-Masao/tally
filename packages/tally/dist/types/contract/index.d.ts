export * from "./types";
export { quantityOf, describe as describeQuantity, QuantityError } from "./quantity";
import type { Contract, CoreSpec, DataValue, Evaluated, Source, TreeNode } from "./types";
/** 契約の誤り・評価できない理由。どの契約のどこで止まったかを付ける。 */
export declare class ContractError extends Error {
    readonly contract: string;
    constructor(contract: string, message: string);
}
/** 木に出てくる記号（重なりなし・出た順）。形の違う節は止める。 */
export declare function symbolsOf(tree: TreeNode, id?: string): string[];
/** 契約を 1 つ評価する。values は記号 → データ（文字か文字の並び）、sources は記号 → 出どころ（ここではデータだけ）。 */
export declare function evaluate<V>(core: CoreSpec<V>, c: Contract, values: Readonly<Record<string, DataValue>>, sources: Readonly<Record<string, Source>>): Evaluated<V>;
/** つないだ契約の 1 つ：契約と、記号ごとの出どころ（データの ref か、前の契約の id）。 */
export type Linked = {
    readonly contract: Contract;
    readonly sources: Readonly<Record<string, Source>>;
};
/**
 * 契約をつないで評価する。出どころが「前の契約の結果」の記号は、その契約を先に評価した値を受け取る。
 * data は データの ref → データ。返すのは評価した順（前の契約が先）。輪・無い契約・無いデータ・同じ id の契約は止める。
 */
export declare function evaluateAll<V>(core: CoreSpec<V>, items: readonly Linked[], data: Readonly<Record<string, DataValue>>): Evaluated<V>[];
