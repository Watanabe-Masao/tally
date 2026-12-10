import type { Contract, Quantity, QuantityRule } from "./types";
/** 人が読む形（止める理由に使う）。 */
export declare function describe(q: Quantity | undefined): string;
export declare class QuantityError extends Error {
}
/**
 * 契約の木の量を求める。incoming は記号 → つなぎで来た量（前の契約の量）。量の合わない使い方は QuantityError で止める。
 * 記号に書いた量と、つなぎで来た量の範囲が違うとき：記号に仮定（assumption）の条件があれば読み替えてよい（範囲の読み替えには理由を書く）。
 */
export declare function quantityOf(rules: Readonly<Record<string, QuantityRule | undefined>>, c: Contract, incoming?: Readonly<Record<string, Quantity | undefined>>): Quantity | undefined;
