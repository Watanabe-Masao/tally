import type { Rational } from "../core/rational";
import type { Value } from "../core/real";
export type Shown = {
    /** 決まった桁の 10 進の文字列（末尾の 0 を残す。負なら "-"） */
    text: string;
    /** 丸めで値が変わったか（true なら印を付ける） */
    approx: boolean;
    /** 丸めた値（確かめ用。計算に戻さない） */
    value: Rational;
};
/** 小数第 digits 位までの書き方（四捨五入は計算エンジン）。 */
export declare function fixed(x: Value | Rational | number | string, digits: number): Shown;
/** 表示の文字列。丸めで値が変わったときだけ mark（既定「≈」）を前に付ける。 */
export declare function number(x: Value | Rational | number | string, digits: number, mark?: string): string;
/**
 * 並べて比べる数の桁をそろえる（2026-12-11。同じページに「27.6」と「27.60」が並ばないように）。
 * それぞれの数がちょうど書ける最小の桁（0 から maxDigits まで）を求め、そのいちばん大きい桁で全部を書く。
 * maxDigits までにちょうど書けない数があれば、桁は maxDigits になり、その数は丸めて approx が true になる。
 */
export declare function aligned(xs: readonly (Value | Rational | number | string)[], maxDigits: number): {
    digits: number;
    shown: Shown[];
};
