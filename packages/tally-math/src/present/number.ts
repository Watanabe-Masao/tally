// 見せ方のエンジン：数の書き方（2026-12-10、渡辺さん「計算エンジンと、それをどのように使うかのエンジンは分けて考える」）。
// 計算エンジン（src/calc）の正しい値を受け取り、決まりどおりの文字列にする。値は作らない・変えない（丸めは calc.roundHalfUp に任せる）。
// 決まり：
//   - 桁は呼ぶ側が決める（何の量を何桁で見せるかは、量ごとの決まり。ここは受け取った桁で書く）
//   - 末尾の 0 を落とさない（6.500。並べて比べる数の桁がそろい、値が動いても表示が揺れない）
//   - 丸めで値が変わったときだけ印（既定「≈」）を前に付ける（authoring.md：丸めて値が変わったときだけ「≈」）
//   - −0 を書かない（−0.004 を 2 桁で「0.00」）
// 見せるために丸めた値を、計算に戻さない（教材品質基準 M14）。戻り値の value は確かめ用で、計算に使わない。

import { roundHalfUp } from "../core/round";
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
export function fixed(x: Value | Rational | number | string, digits: number): Shown {
  const r = roundHalfUp(x, digits);
  const abs = r.scaled.toString().padStart(digits + 1, "0");
  const body = digits ? `${abs.slice(0, -digits)}.${abs.slice(-digits)}` : abs;
  return { text: `${r.negative ? "-" : ""}${body}`, approx: r.approx, value: r.value };
}

/** 表示の文字列。丸めで値が変わったときだけ mark（既定「≈」）を前に付ける。 */
export function number(x: Value | Rational | number | string, digits: number, mark = "≈"): string {
  const s = fixed(x, digits);
  return (s.approx ? mark : "") + s.text;
}
