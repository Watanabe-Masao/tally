import type { contract } from "@tally/tally";
import type { Value } from "./core/real";
export type Datum = Value | readonly Value[];
type Op = {
    readonly promise: string;
    readonly apply: (args: readonly Datum[]) => Datum;
    readonly quantity?: contract.QuantityRule;
} | null;
export declare const OPS: Readonly<Record<string, Op>>;
export declare const CORE_ID = "tally-math";
export declare const CORE_VERSION = "0.1.0";
/** 骨格の評価（contract.evaluate・evaluateAll）に渡す芯の約束。 */
export declare const SPEC: contract.CoreSpec<Datum>;
export {};
