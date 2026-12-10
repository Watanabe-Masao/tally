import type { Source } from "../contract/types";
export type LedgerRow = {
    /** 使用箇所（使う側が決める id） */
    readonly at: string;
    /** どの契約で出したか（芯を直に呼んだ場合は芯の約束の id） */
    readonly contract: string;
    readonly contractVersion: number;
    /** 値（芯が決める文字の形。数学の芯なら種類と "分子/分母" など） */
    readonly value: string;
    /** 見せた文字列。見せていなければ無し */
    readonly text?: string;
    readonly inputs: Readonly<Record<string, Source>>;
    /** 通った芯の約束の id */
    readonly via: readonly string[];
    /** 芯と骨格の版 */
    readonly versions: Readonly<Record<string, string>>;
};
export type Ledger = {
    readonly rows: readonly LedgerRow[];
};
