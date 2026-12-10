// 有理数で閉じない数（標準偏差・幾何平均・変動係数）：有理数の n 乗根として持つ。
// 浮動小数の近い値で持たないのは、丸めの境目を正しく決めるため。n 乗根は、丸める桁まで 10 の累乗を掛けた整数の n 乗根（切り捨て）で
// 桁を求めるので、浮動小数の誤差で 1 つ上下の桁に落ちない。ちょうど割り切れる（完全な n 乗）ときは、有理数に戻す。

import { add as addQ, cmp, div as divQ, made, mul as mulQ, pow as powQ, q, rational, sub as subQ, toNumber, type Rational } from "./rational";

/**
 * Tally の値の型（値の種類は 3 つ。2026-12-10 の設計の決定。外部レビュー T-03）。木を流れる値は、どれもこの型。
 * - exact：ちょうどの有理数。四則・整数乗で閉じる
 * - root：符号つきの有理数の n 乗根 sign·radicand^(1/n)（radicand＞0）。掛け算・割り算で閉じる（足し算は近い値へ）
 * - approx：近い値。真の値が [lo, hi] の中にあることを約束する区間（端は有理数）。区間の演算なら、木を通しても約束のまま
 * 丸めと大小は、区間が境目をまたがなければ決まる。またぐときは「決められない」で止める（勝手にどちらかへ倒さない）。
 */
export type Value =
  | { readonly kind: "exact"; readonly value: Rational }
  | { readonly kind: "root"; readonly sign: 1 | -1; readonly radicand: Rational; readonly n: number }
  | { readonly kind: "approx"; readonly lo: Rational; readonly hi: Rational };

export const exact = (value: Rational): Value => ({ kind: "exact", value: made(value) });
/** 近い値（真の値が lo 以上 hi 以下）。lo＞hi は止める。 */
export function approx(lo: Rational, hi: Rational): Value {
  made(lo);
  made(hi);
  if (cmp(lo, hi) > 0) throw new RangeError("近い値の区間は 下の端 ≦ 上の端");
  return { kind: "approx", lo, hi };
}

/** 整数の n 乗根の切り捨て（x≧0）。ニュートン法を整数で行う。 */
export function iroot(x: bigint, n: number): bigint {
  if (!Number.isInteger(n) || n < 1) throw new RangeError(`根の次数は 1 以上の整数：${n}`);
  if (x < 0n) throw new RangeError("負の数の根は取らない");
  if (x < 2n) return x;
  const N = BigInt(n);
  // 始めの値：ビットの長さから上に取る（必ず真の根以上から下がる）
  let r = 1n << BigInt(Math.ceil(x.toString(2).length / n));
  for (;;) {
    const next = ((N - 1n) * r + x / r ** (N - 1n)) / N;
    if (next >= r) break;
    r = next;
  }
  while (r ** N > x) r -= 1n;
  while ((r + 1n) ** N <= x) r += 1n;
  return r;
}

/** 有理数 a（≧0）の n 乗根。ちょうど n 乗の有理数なら有理数のまま返す。 */
export function root(a: Rational, n: number): Value {
  made(a);
  if (!Number.isInteger(n) || n < 1) throw new RangeError(`根の次数は 1 以上の整数：${n}`);
  if (a.n < 0n) throw new RangeError("負の数の根は取らない（実数の範囲で決まらない）");
  if (n === 1) return exact(a);
  const rn = iroot(a.n, n);
  const rd = iroot(a.d, n);
  const N = BigInt(n);
  if (rn ** N === a.n && rd ** N === a.d) return exact(rational(rn, rd));
  return { kind: "root", sign: 1, radicand: a, n };
}

export const sqrt = (a: Rational) => root(a, 2);

/**
 * 10^-digits 単位で切り捨てた値（0 に向かって）と、切り捨てで端数が残ったか。丸め（format.ts）はこれだけを使う。
 * root のとき：|x|・10^digits の整数部分は iroot(radicand・10^(n・digits)) で正確に出る。
 */
export function truncateAt(x: Value, digits: number): { int: bigint; inexact: boolean; sign: number } {
  if (!Number.isInteger(digits) || digits < 0) throw new RangeError(`桁は 0 以上の整数：${digits}`);
  const scale = 10n ** BigInt(digits);
  if (x.kind === "approx") {
    // 両端を切り捨てて同じなら決まる（端数は必ず残るとみなす）。違えば、区間が桁の境目をまたぐので決められない
    const a = truncateAt(exact(x.lo), digits),
      b = truncateAt(exact(x.hi), digits);
    if (a.int !== b.int || a.sign !== b.sign)
      throw new RangeError("近い値の幅が桁の境目をまたぐので決められない（精度を上げるか、桁を減らす）");
    return { int: a.int, inexact: true, sign: a.sign };
  }
  if (x.kind === "exact") {
    const v = x.value;
    const s = v.n < 0n ? -1 : v.n > 0n ? 1 : 0;
    const num = (v.n < 0n ? -v.n : v.n) * scale;
    return { int: num / v.d, inexact: num % v.d !== 0n, sign: s };
  }
  const { radicand: a, n } = x;
  const N = BigInt(n);
  const s10 = 10n ** (BigInt(digits) * N);
  // floor((a.n/a.d)^(1/n) · 10^digits) = floor((a.n·s10 / a.d)^(1/n))。内側の割り算の切り捨ては根の切り捨てを変えない
  const inner = (a.n * s10) / a.d;
  if (a.n < 0n) throw new RangeError("負の数の根は取らない");
  const int = iroot(inner, n);
  // 端数が残ったかは、作り方に頼らず確かめる（int^n·a.d ＝ a.n·10^(n·digits) のときだけちょうど）
  return { int, inexact: int ** N * a.d !== a.n * s10, sign: a.n === 0n ? 0 : x.sign };
}

/**
 * 画面・図に渡す浮動小数（相対誤差は number の精度いっぱい）。根は、根の値が有効数字 24 桁になる桁まで切り捨てた有理数を
 * toNumber で読む（根の中身を先に number にすると、中身が 10^±308 を出たとき、根の値が範囲内でも 0 や無限大になる）。
 */
export function realToNumber(x: Value): number {
  if (x.kind === "exact") return toNumber(x.value);
  // 近い値は区間の真ん中（画面・図に渡す近い値。見せる文字列は Present が区間から決める）
  if (x.kind === "approx") return toNumber(rational(x.lo.n * x.hi.d + x.hi.n * x.lo.d, 2n * x.lo.d * x.hi.d));
  const { radicand: a, n } = x;
  if (a.n === 0n) return 0;
  // 根の値の桁の見積もり：10 進の桁数の差 ÷ n（±1 桁の誤差は、桁を 4 つ多めに取ってまかなう）
  const mag = Math.floor((a.n.toString().length - a.d.toString().length) / n);
  const digits = Math.max(0, 24 - mag);
  const t = truncateAt(x, digits);
  return x.sign * toNumber(rational(t.int, 10n ** BigInt(digits)));
}

/** 有理数どうしの大小と同じ意味で、Value を有理数と比べる（境目の判定などに使う）。 */
export function compareToRational(x: Value, b: Rational): number {
  if (x.kind === "exact") return cmp(x.value, b);
  if (x.kind === "approx") {
    if (cmp(x.hi, b) < 0) return -1;
    if (cmp(x.lo, b) > 0) return 1;
    if (cmp(x.lo, b) === 0 && cmp(x.hi, b) === 0) return 0;
    throw new RangeError("近い値の区間が比べる数をまたぐので、大小を決められない");
  }
  if (x.sign < 0) return -compareToRational({ ...x, sign: 1 }, rational(-b.n, b.d));
  // 根の値は 0 以上。b＜0 なら x＞b。b≧0 なら x^n と b^n を比べる
  if (b.n < 0n) return 1;
  const N = BigInt(x.n);
  return cmp(x.radicand, rational(b.n ** N, b.d ** N));
}

export { q };

// 値の掛け算・割り算（2026-12-10。値の種類の演算の最初の 2 つ。符号つきの根は掛け算・割り算で閉じる）。
// 根 × 有理数：sign·r^(1/n) × c ＝ sign(c)·sign·(r·|c|^n)^(1/n)。根 ÷ 有理数は、逆数を掛ける。根どうしは次数が同じときだけ。
// 足し算は根で閉じないので、ここには置かない（近い値の区間で扱う：これから）。
const absQ = (c: Rational) => (c.n < 0n ? rational(-c.n, c.d) : c);
function rootOf(sign: number, radicand: Rational, n: number): Value {
  if (radicand.n === 0n) return exact(rational(0n));
  const r = root(radicand, n);
  if (r.kind === "exact") return exact(sign < 0 ? rational(-r.value.n, r.value.d) : r.value);
  if (r.kind !== "root") throw new RangeError("根にならない");
  return { kind: "root", sign: sign < 0 ? -1 : 1, radicand: r.radicand, n: r.n };
}
/** 値どうしの掛け算（exact・root。根どうしは次数が同じときだけ。近い値はまだ）。 */
export function mulV(a: Value, b: Value): Value {
  if (a.kind === "exact" && b.kind === "exact") return exact(mulQ(a.value, b.value));
  if (a.kind === "root" && b.kind === "exact") return mulV(b, a);
  if (a.kind === "exact" && b.kind === "root") {
    const c = a.value;
    if (c.n === 0n) return exact(rational(0n));
    const cn = powQ(absQ(c), b.n);
    return rootOf((c.n < 0n ? -1 : 1) * b.sign, mulQ(b.radicand, cn), b.n);
  }
  if (a.kind === "root" && b.kind === "root" && a.n === b.n) return rootOf(a.sign * b.sign, mulQ(a.radicand, b.radicand), a.n);
  throw new RangeError("この値の組の掛け算はまだできない（次数の違う根・近い値）");
}
/** 値どうしの割り算（0 で割るのは止める）。 */
export function divV(a: Value, b: Value): Value {
  if (b.kind === "exact") {
    if (b.value.n === 0n) throw new RangeError("0 で割れない");
    return mulV(a, exact(divQ(rational(1n), b.value)));
  }
  if (b.kind === "root") return mulV(a, rootOf(b.sign, divQ(rational(1n), b.radicand), b.n));
  throw new RangeError("この値の組の割り算はまだできない（近い値）");
}

// 足し算・引き算（2026-12-11）：ちょうどの数どうしはちょうど。根が混ざるときは、近い値（区間）にして計算する。
// 区間の端は、それぞれの値を小数第 DIGITS 位で切り捨てた数と、それに 10^-DIGITS を足した数（ちょうど割り切れるなら幅 0）。
// 区間の演算なので、真の値が区間の中にあることは保たれる。丸めと大小は、区間が境目をまたがなければ決まる（またげば止まる）。
const DIGITS = 40;
/** 値を、真の値を含む区間 [lo, hi] にする（ちょうどの数は幅 0）。 */
export function toInterval(x: Value): { lo: Rational; hi: Rational } {
  if (x.kind === "exact") return { lo: x.value, hi: x.value };
  if (x.kind === "approx") return { lo: x.lo, hi: x.hi };
  const t = truncateAt(x, DIGITS);
  const s10 = 10n ** BigInt(DIGITS);
  const a = rational(BigInt(t.sign) * t.int, s10);
  if (!t.inexact) return { lo: a, hi: a };
  const b = rational(BigInt(t.sign) * (t.int + 1n), s10);
  return t.sign < 0 ? { lo: b, hi: a } : { lo: a, hi: b };
}
/** 値どうしの足し算（根が混ざれば近い値） */
export function addV(a: Value, b: Value): Value {
  if (a.kind === "exact" && b.kind === "exact") return exact(addQ(a.value, b.value));
  const x = toInterval(a), y = toInterval(b);
  return approx(addQ(x.lo, y.lo), addQ(x.hi, y.hi));
}
/** 値どうしの引き算（根が混ざれば近い値） */
export function subV(a: Value, b: Value): Value {
  if (a.kind === "exact" && b.kind === "exact") return exact(subQ(a.value, b.value));
  const x = toInterval(a), y = toInterval(b);
  return approx(subQ(x.lo, y.hi), subQ(x.hi, y.lo));
}
