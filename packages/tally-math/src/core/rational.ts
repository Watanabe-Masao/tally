// 計算エンジンの芯：有理数（計算エンジンの決まり。渡辺さん 2026-12-10「簡単な足し算も含めて、計算は必ずエンジンを経由する。
// エンジンは計算結果が正しいことをテストで保証する」）。
//
// なぜ有理数か：教材の数（データ・割合・平均・分散）は、10 進で書いた数の四則で閉じる。浮動小数で計算すると 0.1＋0.2 が 0.30000000000000004
// になり、丸めの境目（2.675 → 2.68 か 2.67 か）で答えが変わる。分子・分母を BigInt で持てば、四則は誤差なしで、丸めも境目で迷わない。
//
// 入力の決まり：数は「書いたとおりの 10 進の値」として読む。文字列は 10 進の小数（符号・指数表記も読む。全角は読まない）。
// number は、安全な整数か、最短の 10 進表記（String(x)）の有効数字が 15 桁以下のときだけ読む（そのときだけ、書いた 10 進と必ず同じ値。
// 0.1 は 1/10）。浮動小数で計算した結果（0.1＋0.2＝0.30000000000000004）や 2^53 を超える整数は、別の数を「ちょうど」と呼んでしまうので止める
// （2026-12-10 の外部レビュー T-04）。データは文字列で渡す。有限でない数・読めない文字列も、理由を付けて RangeError で止める。
//
// 作った有理数だけを受ける：四則・比べる道具は、約分して分母を正にした有理数を前提にする。q か rational で作った値だけを受け、
// 手で作った {n, d} は止める（約分していない値で、比べる・等しいが誤った答えを返さないため。外部レビュー T-13）。

// 中身の四則・約分・大小は fraction.js（BigInt の有理数のライブラリ）に任せる（渡辺さん 2026-12-10「ライブラリに任せられる所は任せる」）。
// Tally が持つのは、入口の約束（書いたとおりの 10 進・浮動小数を止める）・作った値だけを受ける・定義域の外の止め方・最も近い number への読み。
import Fraction from "fraction.js";

export type Rational = { readonly n: bigint; readonly d: bigint };

const abs = (x: bigint) => (x < 0n ? -x : x);

const MADE = new WeakSet<Rational>();
/** fraction.js の値（約分済み・分母は正・符号は s）を、Tally の有理数にする。 */
function back(f: Fraction): Rational {
  const r = Object.freeze({ n: (f.s as bigint) * (f.n as bigint), d: f.d as bigint });
  MADE.add(r);
  return r;
}
const fr = (a: Rational) => new Fraction(made(a).n, a.d);

/** 分母を正、約分した形にする（同じ数は同じ形：比べるときに形を合わせない）。 */
export function rational(n: bigint, d: bigint = 1n): Rational {
  if (typeof n !== "bigint" || typeof d !== "bigint") throw new RangeError("有理数の分子・分母は整数（bigint）");
  if (d === 0n) throw new RangeError("0 で割れない");
  return back(new Fraction(n, d));
}
/** q か rational で作った有理数か（約分済み・分母が正）を確かめる。 */
export function made(a: Rational): Rational {
  if (!MADE.has(a)) throw new RangeError("有理数は q か rational で作る（形を確かめていない値は使わない）");
  return a;
}

const MAX_EXP = 1000;
/** 10 進の表記の有効数字の桁数（"0.00120" → 3、"1.5e-7" → 2）。 */
function significantDigits(s: string): number {
  const mant = s.replace(/^[+-]/, "").split(/e/i)[0]!.replace(".", "").replace(/^0+/, "").replace(/0+$/, "");
  return mant.length;
}
const DECIMAL = /^([+-])?(\d+)(?:\.(\d+))?(?:e([+-]?\d+))?$/i;

/** 10 進の数を有理数にする。number は最短の 10 進表記で読む（0.1 → 1/10）。 */
export function q(x: number | string | bigint | Rational): Rational {
  // 有理数の形で渡されたものも、作り直して約分・符号をそろえる（同じ数が別の形で来ると、比べる・数えるで別の値になる）
  if (typeof x === "object") {
    if (x === null || typeof x.n !== "bigint" || typeof x.d !== "bigint") throw new RangeError("有理数の形（n・d が整数）でない");
    return rational(x.n, x.d);
  }
  if (typeof x === "bigint") return rational(x);
  if (typeof x === "number") {
    if (!Number.isFinite(x)) throw new RangeError(`有限の数でない：${x}`);
    if (!Number.isSafeInteger(x) && significantDigits(String(x)) > 15)
      throw new RangeError(`浮動小数の計算結果かもしれない数（有効数字 16 桁以上）は読まない。データは文字列で渡す：${x}`);
  }
  const s = String(x).trim();
  const m = DECIMAL.exec(s);
  if (!m) throw new RangeError(`10 進の数として読めない：「${s}」`);
  const [, sign, int, frac = "", exp = "0"] = m;
  let n = BigInt(int! + frac);
  let d = 10n ** BigInt(frac.length);
  const e = Number(exp);
  // 指数の大きさの上限（これより先は number でも 0 か無限で、BigInt が大きくなりすぎて止まらなくなる）
  if (Math.abs(e) > MAX_EXP) throw new RangeError(`指数が大きすぎる（±${MAX_EXP} まで）：「${s}」`);
  if (e > 0) n *= 10n ** BigInt(e);
  if (e < 0) d *= 10n ** BigInt(-e);
  return rational(sign === "-" ? -n : n, d);
}

export const ZERO = rational(0n);
export const ONE = rational(1n);

export const add = (a: Rational, b: Rational) => back(fr(a).add(fr(b)));
export const sub = (a: Rational, b: Rational) => back(fr(a).sub(fr(b)));
export const mul = (a: Rational, b: Rational) => back(fr(a).mul(fr(b)));
export function div(a: Rational, b: Rational): Rational {
  made(a);
  made(b);
  if (b.n === 0n) throw new RangeError("0 で割れない");
  return back(fr(a).div(fr(b)));
}
/** a と b の大小：負なら a＜b、0 なら等しい、正なら a＞b。 */
export const cmp = (a: Rational, b: Rational) => Math.sign(Number(fr(a).compare(fr(b))));
export const eq = (a: Rational, b: Rational) => (made(a), made(b), a.n === b.n && a.d === b.d);
export const sign = (a: Rational) => (made(a), a.n < 0n ? -1 : a.n > 0n ? 1 : 0);

/** 整数の累乗（指数は整数。負なら逆数）。 */
export function pow(a: Rational, k: number): Rational {
  made(a);
  if (!Number.isInteger(k)) throw new RangeError(`累乗の指数は整数：${k}`);
  // 0⁰ は 1 とする（多項式・二項係数の決まり）。0 の負の累乗は 0 で割るので止める
  if (k < 0) return div(ONE, pow(a, -k));
  return back(fr(a).pow(k));
}

/** "分子/分母" の形（独立な見本と照らすとき・記録に残すとき）。整数は分母を書かない。 */
export const toFraction = (a: Rational) => (made(a), a.d === 1n ? `${a.n}` : `${a.n}/${a.d}`);

/**
 * 画面・図に渡す浮動小数：最も近い number（偶数への丸め。IEEE 754 の読みと同じ）。0 に近すぎれば 0。
 * number で表せない大きさ（約 1.8×10^308 以上）は、無限大を返さずに止める。
 * 2 進で直接求める（10 進の途中の桁で切ってから読むと、最も近い number にならないことがある。外部レビュー T-19）。
 */
export function toNumber(a: Rational): number {
  made(a);
  if (a.n === 0n) return 0;
  const neg = a.n < 0n;
  const N = abs(a.n);
  const D = a.d;
  const bits = (x: bigint) => x.toString(2).length;
  // 仮数を 53 ビットにする指数 e（値 ≈ m·2^e、2^52 ≦ m ＜ 2^53）。小さすぎる数は e を −1074 で止める（非正規化数）
  let e = bits(N) - bits(D) - 53;
  for (;;) {
    if (e < -1074) e = -1074;
    const num = e >= 0 ? N : N << BigInt(-e);
    const den = e >= 0 ? D << BigInt(e) : D;
    let m = num / den;
    if (m >= 1n << 53n) {
      e += 1;
      continue;
    }
    if (m < 1n << 52n && e > -1074) {
      e -= 1;
      continue;
    }
    const rem2 = (num % den) * 2n;
    if (rem2 > den || (rem2 === den && m % 2n === 1n)) m += 1n;
    if (m === 1n << 53n) {
      m = 1n << 52n;
      e += 1;
    }
    if (e + 53 > 1024) throw new RangeError("number で表せない大きさ（約 1.8×10^308 以上）");
    const v = Number(m) * 2 ** e;
    return neg ? -v : v;
  }
}
