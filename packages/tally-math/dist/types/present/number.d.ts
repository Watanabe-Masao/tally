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
