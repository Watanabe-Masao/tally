#!/usr/bin/env python3
"""関数の一覧（catalog.ts の ID）の、独立な見本を作る（2026-12-11）。

保証の 1 段目（計算がちょうどである）を、一覧の全部の ID に広げるための見本。
- Tally のコードを読まずに、ID の定義の文（数学の定義）から Python で書き直した。
- 分数は fractions、根は decimal（80 桁）と整数の二分探索で求める。
- Python の statistics（平均・中央値・最頻値・分散と標準偏差・調和平均・分位点）があるものは、作るときにそれとも照らす（外の道具）。
- 断る入力（0 で割る・負の平方根・範囲の外など）も見本に入れ、「断る」を答えにする。

出力：test/fixtures/catalog-oracle.json。--check で、作り直した物と同じかを確かめる（手で直さない）。
答えの形：ちょうどの数は "分子/分母"（整数は分母なし）、根の混ざる数は {"approx": 小数第 20 位まで（Tally の見せ方の上限）（0 から遠い方へ四捨五入）}、
並びはその並び、断るは {"refused": true}。入力は小数を書いた文字（浮動小数を経ない）。
"""
from __future__ import annotations

import json
import random
import statistics
import sys
from decimal import ROUND_HALF_UP, Decimal, getcontext
from fractions import Fraction
from pathlib import Path

getcontext().prec = 80
SEED = 20261211
OUT = Path(__file__).resolve().parent.parent / "test" / "fixtures" / "catalog-oracle.json"
DIGITS = 20


class Refuse(Exception):
    pass


class Approx:
    def __init__(self, d: Decimal):
        self.d = d


def F(s: str) -> Fraction:
    return Fraction(s)


def iroot(x: int, n: int) -> int:
    """x 以下で n 乗が x を超えない最大の整数（二分探索）。"""
    lo, hi = 0, 1
    while hi**n <= x:
        hi *= 2
    while lo < hi:
        m = (lo + hi + 1) // 2
        if m**n <= x:
            lo = m
        else:
            hi = m - 1
    return lo


def nth_root(x: Fraction, n: int):
    """x≧0 の n 乗根。有理数ならちょうど、でなければ近い値。"""
    if x < 0:
        raise Refuse
    a, b = iroot(x.numerator, n), iroot(x.denominator, n)
    if a**n == x.numerator and b**n == x.denominator:
        return Fraction(a, b)
    return Approx((Decimal(x.numerator) / Decimal(x.denominator)) ** (Decimal(1) / Decimal(n)))


def lift(v):
    """近い値の計算に混ぜるための Decimal。"""
    if isinstance(v, Approx):
        return v.d
    return Decimal(v.numerator) / Decimal(v.denominator)


def need(xs, n):
    if len(xs) < n:
        raise Refuse


def mean(xs):
    need(xs, 1)
    return sum(xs, Fraction(0)) / len(xs)


def median(xs):
    need(xs, 1)
    s = sorted(xs)
    n = len(s)
    return s[n // 2] if n % 2 else (s[n // 2 - 1] + s[n // 2]) / 2


def modes_all(xs):
    need(xs, 1)
    c: dict[Fraction, int] = {}
    for x in xs:
        c[x] = c.get(x, 0) + 1
    top = max(c.values())
    return sorted(k for k, v in c.items() if v == top), top


def sumsq(xs):
    m = mean(xs)
    return sum(((x - m) ** 2 for x in xs), Fraction(0))


def round_away(x: Fraction, d: int) -> Fraction:
    scale = Fraction(10) ** d
    y = abs(x) * scale
    k = int(y)  # 切り捨て（正）
    if y - k >= Fraction(1, 2):
        k += 1
    r = Fraction(k) / scale
    return -r if x < 0 else r


def floor(x: Fraction) -> Fraction:
    return Fraction(x.numerator // x.denominator)


def ceil(x: Fraction) -> Fraction:
    return Fraction(-((-x.numerator) // x.denominator))


def geo(xs):
    need(xs, 1)
    if any(x <= 0 for x in xs):
        raise Refuse
    p = Fraction(1)
    for x in xs:
        p *= x
    return nth_root(p, len(xs))


def sub1(v):
    """近い値かもしれない v から 1 を引く。"""
    if isinstance(v, Approx):
        return Approx(v.d - 1)
    return v - 1


def quantile_linear(xs, p):
    need(xs, 1)
    if p < 0 or p > 1:
        raise Refuse
    s = sorted(xs)
    h = p * (len(s) - 1)
    k = floor(h)
    f = h - k
    k = int(k)
    return s[k] if f == 0 else s[k] + f * (s[k + 1] - s[k])


def div(a, b):
    if b == 0:
        raise Refuse
    return a / b


# 定義：ID → (引数の種類, 計算)。種類 x＝数、L＝並び
def at(xs, i):
    if i.denominator != 1 or i < 0 or i >= len(xs):
        raise Refuse
    return xs[int(i)]


def count_bins(xs, lo, w):
    need(xs, 1)
    if w <= 0 or any(x < lo for x in xs):
        raise Refuse
    k = lambda x: int(floor((x - lo) / w))
    out = [0] * (k(max(xs)) + 1)
    for x in xs:
        out[k(x)] += 1
    return [Fraction(c) for c in out]


def counts_median(cs):
    if any(c.denominator != 1 or c < 0 for c in cs):
        raise Refuse
    n = int(sum(cs))
    if n == 0:
        raise Refuse
    # 1 から数えて r 番目が入る段階
    def pos(r):
        cum = 0
        for i, c in enumerate(cs):
            cum += int(c)
            if cum >= r:
                return Fraction(i)
    return [pos((n + 1) // 2), pos((n + 2) // 2)]


def quartiles(xs):
    need(xs, 2)
    s = sorted(xs)
    h = len(s) // 2
    return [median(s[:h]), median(s), median(s[len(s) - h:])]


def trimmed(xs, p):
    need(xs, 1)
    if p < 0 or 2 * p >= 1:
        raise Refuse
    s = sorted(xs)
    k = int(floor(len(s) * p))
    return mean(s[k:len(s) - k])


def weighted(xs, ws):
    need(xs, 1)
    if len(xs) != len(ws) or any(w < 0 for w in ws) or sum(ws) == 0:
        raise Refuse
    return sum((x * w for x, w in zip(xs, ws)), Fraction(0)) / sum(ws)


def cv(xs):
    m = mean(xs)
    need(xs, 2)
    if m <= 0:
        raise Refuse
    return nth_root(sumsq(xs) / (len(xs) - 1) / m**2, 2)


def harmonic(xs):
    need(xs, 1)
    if any(x <= 0 for x in xs):
        raise Refuse
    return len(xs) / sum((1 / x for x in xs), Fraction(0))


def modes_repeated(xs):
    m, top = modes_all(xs)
    return m if top >= 2 else []


def cmp01(b: bool) -> Fraction:
    return Fraction(1 if b else 0)


def pow_int(a, k):
    if k.denominator != 1:
        raise Refuse
    if a == 0 and k < 0:
        raise Refuse
    return a ** int(k)


def rnd(a, d):
    if d.denominator != 1 or d < 0 or d > 20:
        raise Refuse
    return round_away(a, int(d))


def var_n1(xs):
    need(xs, 2)
    return sumsq(xs) / (len(xs) - 1)


def var_n(xs):
    need(xs, 1)
    return sumsq(xs) / len(xs)


def cumsum(xs):
    out, s = [], Fraction(0)
    for x in xs:
        s += x
        out.append(s)
    return out


def in_range(xs, a, b):
    if a > b:
        raise Refuse
    return Fraction(sum(1 for x in xs if a <= x < b))


def relfreq(cs):
    t = sum(cs, Fraction(0))
    return [div(c, t) for c in cs]


def growth(rs):
    return sub1(geo([1 + r for r in rs]))


DEFS = {
    "P-ADD": ("xx", lambda a, b: a + b),
    "P-SUB": ("xx", lambda a, b: a - b),
    "P-MUL": ("xx", lambda a, b: a * b),
    "P-DIV": ("xx", div),
    "P-NEG": ("x", lambda a: -a),
    "P-POW-INT": ("xk", pow_int),
    "P-SQRT": ("x", lambda a: nth_root(a, 2)),
    "P-ABS": ("x", abs),
    "P-FLOOR": ("x", floor),
    "P-CEIL": ("x", ceil),
    "P-FLOOR-DIV": ("xx", lambda a, b: floor(div(a, b))),
    "P-MOD": ("xx", lambda a, b: a - b * floor(div(a, b))),
    "P-ROUND-HALF-AWAY-FROM-ZERO": ("xd", rnd),
    "P-EQ": ("xx", lambda a, b: cmp01(a == b)),
    "P-LT": ("xx", lambda a, b: cmp01(a < b)),
    "P-LE": ("xx", lambda a, b: cmp01(a <= b)),
    "P-SUM": ("L", lambda xs: sum(xs, Fraction(0))),
    "P-COUNT": ("L", lambda xs: Fraction(len(xs))),
    "P-PRODUCT": ("L", lambda xs: __import__("math").prod(xs, start=Fraction(1))),
    "P-MAX": ("L", lambda xs: (need(xs, 1), max(xs))[1]),
    "P-MIN": ("L", lambda xs: (need(xs, 1), min(xs))[1]),
    "P-AT": ("Li", at),
    "P-ADD-EACH": ("Lx", lambda xs, k: [x + k for x in xs]),
    "P-DIV-EACH": ("Lx", lambda xs, k: [div(x, k) for x in xs]),
    "P-MUL-EACH": ("Lx", lambda xs, k: [x * k for x in xs]),
    "P-COUNT-IN-RANGE-LEFT-CLOSED": ("Lxx", in_range),
    "P-COUNT-BELOW": ("Lx", lambda xs, b: Fraction(sum(1 for x in xs if x < b))),
    "P-SORT-ASC": ("L", lambda xs: sorted(xs)),
    "P-CUMSUM": ("L", cumsum),
    "P-COUNT-BINS-LEFT-CLOSED": ("Lxw", count_bins),
    "P-COUNTS-MEDIAN-POSITIONS": ("C", counts_median),
    "C-MEAN": ("L", mean),
    "C-MEDIAN": ("L", median),
    "C-MODES-ALL-TIED": ("L", lambda xs: modes_all(xs)[0]),
    "C-MODES-REPEATED": ("L", modes_repeated),
    "C-QUARTILES-HALVES": ("L", quartiles),
    "C-QUANTILE-LINEAR": ("Lp", quantile_linear),
    "C-TRIMMED-MEAN": ("Lt", trimmed),
    "C-RANGE": ("L", lambda xs: (need(xs, 1), max(xs) - min(xs))[1]),
    "C-SUM-SQ": ("L", sumsq),
    "C-VAR-N": ("L", var_n),
    "C-VAR-N1": ("L", var_n1),
    "C-SD-N": ("L", lambda xs: nth_root(var_n(xs), 2)),
    "C-SD-N1": ("L", lambda xs: nth_root(var_n1(xs), 2)),
    "C-CV-N1": ("L", cv),
    "C-GEOMETRIC-MEAN": ("L", geo),
    "C-HARMONIC-MEAN": ("L", harmonic),
    "C-WEIGHTED-MEAN": ("LW", weighted),
    "C-RELATIVE-CHANGE": ("xx", lambda a, b: div(b - a, a)),
    "C-CHAIN-RATE-2": ("rr", lambda r1, r2: (1 + r1) * (1 + r2) - 1),
    "C-BACK-RATE": ("r", lambda r: div(Fraction(1), 1 + r) - 1),
    "C-GROWTH-GEOMETRIC": ("R", growth),
    "C-RELATIVE-FREQUENCIES": ("C", relfreq),
    "C-RATIOS-TO-FIRST": ("L", lambda xs: (need(xs, 1), [div(x, xs[0]) for x in xs])[1]),
    "C-SHARE-IN-RANGE-LEFT-CLOSED": ("Lxx", lambda xs, a, b: div(in_range(xs, a, b), Fraction(len(xs)))),
    "C-SHARE-BELOW": ("Lx", lambda xs, b: div(Fraction(sum(1 for x in xs if x < b)), Fraction(len(xs)))),
    "C-CUMULATIVE-RELATIVE-FREQUENCIES": ("C", lambda cs: [div(c, sum(cs, Fraction(0))) for c in cumsum(cs)]),
}


# ---- 入力を作る（種は固定）
rng = random.Random(SEED)


def num(scale=2) -> str:
    """-200〜200 の、小数第 scale 位までの数。0・小さい数・整数も混ぜる。"""
    r = rng.random()
    if r < 0.08:
        return "0"
    if r < 0.3:
        return str(rng.randint(-20, 20))
    v = Decimal(rng.randint(-20000, 20000)) / (Decimal(10) ** scale)
    return format(v.normalize(), "f")


def lst(n=None, lo=-50, hi=150, dup=True) -> list[str]:
    n = rng.randint(1, 12) if n is None else n
    pool = [str(rng.randint(lo, hi)) if rng.random() < 0.6 else format((Decimal(rng.randint(lo * 10, hi * 10)) / 10).normalize(), "f") for _ in range(n)]
    if dup and n > 2 and rng.random() < 0.6:
        for _ in range(rng.randint(1, 3)):
            pool[rng.randrange(n)] = pool[rng.randrange(n)]
    return pool


def gen(kinds: str) -> list[object]:
    out: list[object] = []
    for k in kinds:
        if k == "x":
            out.append(num())
        elif k == "k":
            out.append(str(rng.randint(-4, 6)) if rng.random() < 0.9 else "1.5")
        elif k == "d":
            out.append(str(rng.randint(-1, 4)))
        elif k == "L":
            out.append(lst() if rng.random() < 0.95 else [])
        elif k == "W":
            out.append([str(rng.randint(0, 9)) for _ in range(len(out[0]))] if rng.random() < 0.9 else ["1"])
        elif k == "i":
            out.append(str(rng.randint(-1, len(out[0]))))
        elif k == "w":
            out.append(str(rng.choice([5, 10, 2.5, 0, -10]) if rng.random() < 0.95 else 7))
        elif k == "C":
            out.append([str(rng.randint(0, 12)) for _ in range(rng.randint(1, 8))] if rng.random() < 0.95 else ["0", "0"])
        elif k == "p":
            out.append(rng.choice(["0", "0.25", "0.5", "0.75", "1", "0.1", "0.9", "0.37", "1.2", "-0.1"]))
        elif k == "t":
            out.append(rng.choice(["0", "0.1", "0.2", "0.25", "0.4", "0.49", "0.5", "-0.1"]))
        elif k == "r":
            out.append(rng.choice(["0.25", "-0.1", "0", "0.5", "-0.5", "1", "-1", "0.08", "-0.2", "2", "-2", "0.125", "-0.75", "3", "-0.04"]) if rng.random() < 0.6 else num())
        elif k == "R":
            out.append([rng.choice(["0.1", "-0.1", "0.2", "0", "0.21", "-0.5", "1", "3", "-1", "0.44"]) for _ in range(rng.randint(1, 5))])
        else:
            raise ValueError(k)
    if kinds == "Lxw" and out[0]:
        # 下の端は、多くは最小以下（数えられる）、ときに最小より上（断る）
        lo_ok = int(min(Fraction(x) for x in out[0]) // 10 * 10)
        out[1] = str(lo_ok if rng.random() < 0.85 else lo_ok + 1000)
    if kinds == "Lxx" and rng.random() < 0.5:
        a = rng.randint(-50, 140)
        out[1], out[2] = str(a), str(a + rng.choice([10, 20, 0, -5]))
    # 端の値がデータにちょうどある場合を必ず混ぜる（左を含み右を含まない、の取り違えを見つけるため）
    if kinds in ("Lxx", "Lx") and out[0] and rng.random() < 0.5:
        vs = sorted(out[0], key=Fraction)
        lo, hi = vs[rng.randrange(len(vs))], vs[rng.randrange(len(vs))]
        if Fraction(lo) > Fraction(hi):
            lo, hi = hi, lo
        if kinds == "Lxx":
            out[1], out[2] = lo, hi
        else:
            out[1] = hi
    return out


def fixed(d: Decimal) -> str:
    s = format(d.quantize(Decimal(1).scaleb(-DIGITS), rounding=ROUND_HALF_UP), "f")
    return s


def encode(v):
    if isinstance(v, list):
        return [encode(x) for x in v]
    if isinstance(v, Approx):
        return {"approx": fixed(v.d)}
    return str(v)


def answer(id_: str, args: list[object]):
    kinds, fn = DEFS[id_]
    fs = [[F(s) for s in a] if isinstance(a, list) else F(a) for a in args]
    try:
        return encode(fn(*fs))
    except Refuse:
        return {"refused": True}


# ---- 外の道具（Python の statistics）と照らす。合わなければ作るのを止める
def cross_check(id_: str, args, got):
    if isinstance(got, dict) and got.get("refused"):
        return
    xs = [F(s) for s in args[0]] if args and isinstance(args[0], list) else None
    want = None
    if id_ == "C-MEAN":
        want = str(statistics.mean(xs))
    elif id_ == "C-MEDIAN":
        want = str(statistics.median(xs))
    elif id_ == "C-MODES-ALL-TIED":
        want = [str(v) for v in sorted(statistics.multimode(xs))]
    elif id_ == "C-VAR-N":
        want = str(statistics.pvariance(xs))
    elif id_ == "C-VAR-N1":
        want = str(statistics.variance(xs))
    elif id_ == "C-HARMONIC-MEAN":
        want = str(statistics.harmonic_mean(xs))
    elif id_ == "C-QUANTILE-LINEAR" and len(xs) >= 2 and F(args[1]) in (Fraction(1, 4), Fraction(1, 2), Fraction(3, 4)):
        qs = statistics.quantiles(xs, n=4, method="inclusive")
        want = str(qs[int(F(args[1]) * 4) - 1])
    elif id_ in ("C-SD-N", "C-SD-N1") and isinstance(got, dict):
        f = statistics.pstdev if id_ == "C-SD-N" else statistics.stdev
        if abs(Decimal(got["approx"]) - Decimal(repr(float(f([float(x) for x in xs]))))) > Decimal("1e-9") * max(1, abs(Decimal(got["approx"]))):
            raise SystemExit(f"外の道具と合わない：{id_} {args}")
        return
    if want is not None and want != got:
        raise SystemExit(f"外の道具と合わない：{id_} {args} → {got} ／ statistics {want}")


def build() -> str:
    cases = []
    per = 24
    for id_ in DEFS:
        kinds = DEFS[id_][0]
        seen = set()
        made = 0
        tries = 0
        while made < per:
            tries += 1
            if tries > 5000:
                raise SystemExit(f"{id_}：違う入力を {per} 個作れない")
            args = gen(kinds)
            key = json.dumps(args)
            if key in seen:
                continue
            seen.add(key)
            got = answer(id_, args)
            cross_check(id_, args, got)
            cases.append({"id": id_, "args": args, "answer": got})
            made += 1
    doc = {
        "note": "関数の一覧の独立な見本（scripts/catalog_oracle.py が作る。手で直さない）。Tally のコードを読まず、定義の文から Python で書いた",
        "seed": SEED,
        "digits": DIGITS,
        "ids": list(DEFS),
        "cases": cases,
    }
    return json.dumps(doc, ensure_ascii=False, indent=1) + "\n"


if __name__ == "__main__":
    text = build()
    if "--check" in sys.argv:
        if not OUT.exists() or OUT.read_text() != text:
            raise SystemExit("見本が作り直した物と違う：python3 packages/tally-math/scripts/catalog_oracle.py で作り直す")
        print("✓ 一覧の見本は作り直した物と同じ")
    else:
        OUT.parent.mkdir(parents=True, exist_ok=True)
        OUT.write_text(text)
        print(f"書いた：{OUT}（{len(json.loads(text)['cases'])} 件）")
