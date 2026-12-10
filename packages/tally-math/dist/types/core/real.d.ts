import { q, type Rational } from "./rational";
/**
 * Tally の値の型（値の種類は 3 つ。2026-12-10 の設計の決定。外部レビュー T-03）。木を流れる値は、どれもこの型。
 * - exact：ちょうどの有理数。四則・整数乗で閉じる
 * - root：符号つきの有理数の n 乗根 sign·radicand^(1/n)（radicand＞0）。掛け算・割り算で閉じる（足し算は近い値へ）
 * - approx：近い値。真の値が [lo, hi] の中にあることを約束する区間（端は有理数）。区間の演算なら、木を通しても約束のまま
 * 丸めと大小は、区間が境目をまたがなければ決まる。またぐときは「決められない」で止める（勝手にどちらかへ倒さない）。
 */
export type Value = {
    readonly kind: "exact";
    readonly value: Rational;
} | {
    readonly kind: "root";
    readonly sign: 1 | -1;
    readonly radicand: Rational;
    readonly n: number;
} | {
    readonly kind: "approx";
    readonly lo: Rational;
    readonly hi: Rational;
};
export declare const exact: (value: Rational) => Value;
/** 近い値（真の値が lo 以上 hi 以下）。lo＞hi は止める。 */
export declare function approx(lo: Rational, hi: Rational): Value;
/** 整数の n 乗根の切り捨て（x≧0）。ニュートン法を整数で行う。 */
export declare function iroot(x: bigint, n: number): bigint;
/** 有理数 a（≧0）の n 乗根。ちょうど n 乗の有理数なら有理数のまま返す。 */
export declare function root(a: Rational, n: number): Value;
export declare const sqrt: (a: Rational) => Value;
/**
 * 10^-digits 単位で切り捨てた値（0 に向かって）と、切り捨てで端数が残ったか。丸め（format.ts）はこれだけを使う。
 * root のとき：|x|・10^digits の整数部分は iroot(radicand・10^(n・digits)) で正確に出る。
 */
export declare function truncateAt(x: Value, digits: number): {
    int: bigint;
    inexact: boolean;
    sign: number;
};
/**
 * 画面・図に渡す浮動小数（相対誤差は number の精度いっぱい）。根は、根の値が有効数字 24 桁になる桁まで切り捨てた有理数を
 * toNumber で読む（根の中身を先に number にすると、中身が 10^±308 を出たとき、根の値が範囲内でも 0 や無限大になる）。
 */
export declare function realToNumber(x: Value): number;
/** 有理数どうしの大小と同じ意味で、Value を有理数と比べる（境目の判定などに使う）。 */
export declare function compareToRational(x: Value, b: Rational): number;
export { q };
/** 値どうしの掛け算（exact・root。根どうしは次数が同じときだけ。近い値はまだ）。 */
export declare function mulV(a: Value, b: Value): Value;
/** 値どうしの割り算（0 で割るのは止める）。 */
export declare function divV(a: Value, b: Value): Value;
/** 値を、真の値を含む区間 [lo, hi] にする（ちょうどの数は幅 0）。 */
export declare function toInterval(x: Value): {
    lo: Rational;
    hi: Rational;
};
/** 値どうしの足し算（根が混ざれば近い値） */
export declare function addV(a: Value, b: Value): Value;
/** 値どうしの引き算（根が混ざれば近い値） */
export declare function subV(a: Value, b: Value): Value;
