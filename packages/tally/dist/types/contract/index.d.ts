export * from "./types";
import type { Contract, CoreSpec, DataValue, Evaluated, Source, TreeNode } from "./types";
/** 契約の誤り・評価できない理由。どの契約のどこで止まったかを付ける。 */
export declare class ContractError extends Error {
    readonly contract: string;
    constructor(contract: string, message: string);
}
/** 木に出てくる記号（重なりなし・出た順）。形の違う節は止める。 */
export declare function symbolsOf(tree: TreeNode, id?: string): string[];
/** 契約を評価する。values は記号 → データ（文字か文字の並び）、sources は記号 → 出どころ。 */
export declare function evaluate<V>(core: CoreSpec<V>, c: Contract, values: Readonly<Record<string, DataValue>>, sources: Readonly<Record<string, Source>>): Evaluated<V>;
