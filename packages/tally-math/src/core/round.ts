// 四捨五入（数学の操作）。何桁で丸めるか・どう書くかは見せ方のエンジン（src/present）が決める。ここは「正しく丸める」だけ。
// 四捨五入：端数がちょうど半分なら 0 から遠い方（−2.5 → −3。JIS Z 8401 の規則 B。教材の authoring.md「丸めは四捨五入」）。
// 有理数・n 乗根のまま丸めるので、2.675 のような境目でも浮動小数の誤差で反対に転ばない。
// approx は「丸めで値が変わったか」（端数が残ったか）。浮動小数の近さ（1e−9 など）で決めない。

import { q, rational, type Rational } from "./rational";
import { exact, truncateAt, type Value } from "./real";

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

const toReal = (x: Value | Rational | number | string): Value =>
  typeof x === "object" && "kind" in x ? x : exact(q(x as Rational | number | string));

/** 小数第 digits 位までに四捨五入する（digits は 0〜20 の整数）。 */
export function roundHalfUp(x: Value | Rational | number | string, digits: number): RoundedValue {
  if (!Number.isInteger(digits) || digits < 0 || digits > 20)
    throw new RangeError(`丸める桁は 0〜20 の整数：${digits}`);
  const r = toReal(x);
  // 1 桁多く切り捨てて、最後の桁で決める（5 以上なら上げる。ちょうど半分も上げる＝0 から遠い方）
  const t = truncateAt(r, digits + 1);
  let int = t.int / 10n;
  const last = t.int % 10n;
  if (last >= 5n) int += 1n;
  const approx = last !== 0n || t.inexact;
  // 丸めて 0 になったら符号を持たない（−0 を作らない）
  const negative = t.sign < 0 && int !== 0n;
  const value = rational(negative ? -int : int, 10n ** BigInt(digits));
  return { value, approx, digits, scaled: int, negative };
}
