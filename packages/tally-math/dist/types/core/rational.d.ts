export type Rational = {
    readonly n: bigint;
    readonly d: bigint;
};
/** 分母を正、約分した形にする（同じ数は同じ形：比べるときに形を合わせない）。 */
export declare function rational(n: bigint, d?: bigint): Rational;
/** q か rational で作った有理数か（約分済み・分母が正）を確かめる。 */
export declare function made(a: Rational): Rational;
/** 10 進の数を有理数にする。number は最短の 10 進表記で読む（0.1 → 1/10）。 */
export declare function q(x: number | string | bigint | Rational): Rational;
export declare const ZERO: Rational;
export declare const ONE: Rational;
export declare const add: (a: Rational, b: Rational) => Rational;
export declare const sub: (a: Rational, b: Rational) => Rational;
export declare const mul: (a: Rational, b: Rational) => Rational;
export declare function div(a: Rational, b: Rational): Rational;
/** a と b の大小：負なら a＜b、0 なら等しい、正なら a＞b。 */
export declare const cmp: (a: Rational, b: Rational) => number;
export declare const eq: (a: Rational, b: Rational) => boolean;
export declare const sign: (a: Rational) => 0 | 1 | -1;
/** 整数の累乗（指数は整数。負なら逆数）。 */
export declare function pow(a: Rational, k: number): Rational;
/** "分子/分母" の形（独立な見本と照らすとき・記録に残すとき）。整数は分母を書かない。 */
export declare const toFraction: (a: Rational) => string;
/**
 * 画面・図に渡す浮動小数：最も近い number（偶数への丸め。IEEE 754 の読みと同じ）。0 に近すぎれば 0。
 * number で表せない大きさ（約 1.8×10^308 以上）は、無限大を返さずに止める。
 * 2 進で直接求める（10 進の途中の桁で切ってから読むと、最も近い number にならないことがある。外部レビュー T-19）。
 */
export declare function toNumber(a: Rational): number;
