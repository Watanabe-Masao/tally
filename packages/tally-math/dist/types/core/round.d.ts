import { type Rational } from "./rational";
import { type Value } from "./real";
export type RoundedValue = {
    /** 丸めた値（10^-digits の倍数の有理数） */
    value: Rational;
    /** 丸めで値が変わったか */
    approx: boolean;
    /** 丸めた値の 10^digits 倍の絶対値と符号（見せ方のエンジンが、桁をそろえた文字列にするのに使う） */
    digits: number;
    scaled: bigint;
    negative: boolean;
};
/** 小数第 digits 位までに四捨五入する（digits は 0〜20 の整数）。 */
export declare function roundHalfUp(x: Value | Rational | number | string, digits: number): RoundedValue;
