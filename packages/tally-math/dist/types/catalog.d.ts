import { type Datum } from "./spec";
/** 複合関数の木：ID の呼び出し・引数・数。 */
export type Node = {
    readonly call: string;
    readonly args: readonly Node[];
} | {
    readonly param: string;
} | {
    readonly num: string;
};
export type Entry = {
    readonly id: string;
    readonly kind: "pure" | "composite";
    /** 引数の名前（順番どおり） */
    readonly params: readonly string[];
    /** 何の値か（数学の定義。意味の名前は付けない） */
    readonly definition: string;
    readonly impl: {
        readonly op: string;
    } | {
        readonly tree: Node;
    };
};
export declare const CATALOG: readonly Entry[];
export type Called = {
    readonly ok: true;
    readonly value: Datum;
    readonly via: readonly string[];
} | {
    readonly ok: false;
    readonly reason: string;
};
/** ID で関数を呼ぶ。投げずに、値か断った理由を返す。via は通った ID（呼んだ順）。 */
export declare function call(id: string, args: readonly Datum[]): Called;
/** データ（数を書いた文字か、その並び）で呼ぶ。浮動小数を経ない。 */
export declare function callData(id: string, args: readonly (string | readonly string[])[]): Called;
