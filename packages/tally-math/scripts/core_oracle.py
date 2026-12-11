#!/usr/bin/env python3
"""Tally の数学の芯（Core）の独立な見本（2026-12-10。2026-12-11 に assure から移した：Tally が保証するので Tally に置く）。

エンジン（TypeScript・BigInt の有理数・整数の n 乗根）とは別に、Python の標準ライブラリだけで同じ数を求め、
test/fixtures/reference.json に書く。テスト（packages/tally-math/test/core-oracle.test.ts）は、エンジンの答えがこれとちょうど一致することを確かめる。

独立にするための決まり（stats2-course #118 の原則 3：期待値と実際値が同じ誤りを共有しない）
- エンジンのコードも、教材の式も読まない。定義どおりに Fraction で計算する
- 平方根・n 乗根と丸めは Decimal（精度 80 桁、丸めは ROUND_HALF_UP）。エンジンは整数の n 乗根で桁を決めるので、やり方が違う
- 乱数は Python の random.Random(種) だけ（エンジンの種つき乱数を使わない）。同じ版の script なら出力は 1 バイトも変わらない
    python3 packages/tally-math/scripts/core_oracle.py          # 書く
    python3 packages/tally-math/scripts/core_oracle.py --check  # 作り直した中身がコミットした見本と同じか（違えば止める）
"""
import json
import math
import random
import sys
from decimal import ROUND_HALF_UP, Decimal, localcontext
from fractions import Fraction
from pathlib import Path

OUT = Path(__file__).resolve().parents[1] / "test" / "fixtures" / "reference.json"
DIGITS = [0, 1, 2, 3, 4]


def frac(x: Fraction) -> str:
    return str(x.numerator) if x.denominator == 1 else f"{x.numerator}/{x.denominator}"


def dec(x: Fraction) -> Decimal:
    with localcontext() as c:
        c.prec = 80
        return Decimal(x.numerator) / Decimal(x.denominator)


def rounded(value: Decimal, exact: Fraction | None, d: int) -> dict:
    """四捨五入（ROUND_HALF_UP は 0 から遠い方）。approx は丸めで値が変わったか（無理数は常に True）。"""
    with localcontext() as c:
        c.prec = 80
        r = value.quantize(Decimal(1).scaleb(-d), rounding=ROUND_HALF_UP)
    text = format(r, "f")
    if text.startswith("-") and Decimal(text) == 0:
        text = text[1:]
    approx = True if exact is None else Fraction(text) != exact
    return {"text": text, "approx": approx}


def root(x: Fraction, n: int) -> tuple[Decimal, Fraction | None]:
    """x の n 乗根（x≧0）。ちょうど有理数になるときは、その有理数も返す。"""
    with localcontext() as c:
        c.prec = 80
        v = dec(x) ** (Decimal(1) / Decimal(n)) if x else Decimal(0)
    # ちょうど n 乗かは、Fraction で n 乗して戻るかで決める（近い整数を候補にする）
    for cand in (Fraction(v).limit_denominator(10**30),):
        if cand ** n == x:
            return dec(cand), cand
    return v, None


def describe(xs: list[Fraction]) -> dict:
    n = len(xs)
    s = sorted(xs)
    total = sum(xs, Fraction(0))
    m = total / n

    def mid(a):
        k = len(a)
        return a[(k - 1) // 2] if k % 2 else (a[k // 2 - 1] + a[k // 2]) / 2

    out = {"sum": frac(total), "mean": frac(m), "median": frac(mid(s)), "range": frac(s[-1] - s[0])}
    # 重み付き平均：重みは 1・2・3 を順にくり返す（i 番目の重み＝i を 3 で割った余り＋1）
    ws = [Fraction(i % 3 + 1) for i in range(n)]
    out["weights"] = [frac(w) for w in ws]
    out["weightedMean"] = frac(sum((x * w for x, w in zip(xs, ws)), Fraction(0)) / sum(ws))
    counts: dict[Fraction, int] = {}
    for x in xs:
        counts[x] = counts.get(x, 0) + 1
    top = max(counts.values())
    # p 分位点（1＋p(n−1) 番目の補間）。Fraction で定義どおりに求め、標準ライブラリの statistics.quantiles(inclusive) とも照らす
    def q7(p):
        h = p * (n - 1)
        k = h.numerator // h.denominator
        f = h - k
        return s[k] if f == 0 else s[k] + f * (s[k + 1] - s[k])
    ps = [Fraction(0), Fraction(1, 10), Fraction(1, 4), Fraction(1, 2), Fraction(3, 4), Fraction(9, 10), Fraction(1)]
    out["quantile"] = {frac(p): frac(q7(p)) for p in ps}
    out["modes"] = [frac(x) for x in sorted(k for k, c in counts.items() if c == top)]
    ss = sum(((x - m) ** 2 for x in xs), Fraction(0))
    out["sumSq"] = frac(ss)
    dv = ss / n
    out["dataVar"] = frac(dv)
    real: dict[str, tuple[Decimal, Fraction | None]] = {"mean": (dec(m), m), "dataSd": root(dv, 2)}
    if n >= 2:
        h = n // 2
        out["q1"], out["q3"] = frac(mid(s[:h])), frac(mid(s[n - h :]))
        uv = ss / (n - 1)
        out["unbiasedVar"] = frac(uv)
        real["sampleSd"] = root(uv, 2)
        if m > 0:
            real["cv"] = root(uv / m**2, 2)
    if all(x > 0 for x in xs):
        p = Fraction(1)
        for x in xs:
            p *= x
        real["geometricMean"] = root(p, n)
        hm = n / sum((1 / x for x in xs), Fraction(0))
        out["harmonicMean"] = frac(hm)
        real["harmonicMean"] = (dec(hm), hm)
    # 外の道具との一致：Python の標準ライブラリ statistics（Fraction のまま計算できる関数はちょうど、ほかは浮動小数の幅で）。
    # 一致しなければ見本を作らずに止まる（assert）。一致した関数の名前を tools に残す（試験が「外の道具との一致」の証拠として読む）
    import statistics as st
    tools = []
    def same(name, got, want):
        assert got == want, (name, xs, got, want)
        tools.append(name)
    same("statistics.fmean≈mean", abs(st.fmean([float(x) for x in xs]) - float(m)) <= 1e-9 * max(1, abs(float(m))), True)
    same("statistics.mean", st.mean(xs), m)
    same("statistics.median", st.median(xs), mid(s))
    same("statistics.multimode", sorted(st.multimode(xs)), sorted(k for k, c in counts.items() if c == top))
    same("statistics.pvariance", st.pvariance(xs), dv)
    if n >= 2:
        same("statistics.variance", st.variance(xs), ss / (n - 1))
        # 分位点：標準ライブラリの statistics.quantiles(method="inclusive")（R の type 7 と同じ決め方）と、四分位と十分位の全部の点で照らす
        fl = [float(x) for x in xs]
        for parts in (4, 10):
            cuts = st.quantiles(fl, n=parts, method="inclusive")
            same(f"statistics.quantiles(inclusive, n={parts})",
                 all(abs(c - float(q7(Fraction(i + 1, parts)))) <= 1e-9 * max(1, abs(c)) for i, c in enumerate(cuts)), True)
        h2 = n // 2
        same("statistics.median(半分ずつ)", (st.median(s[:h2]), st.median(s[n - h2:])), (mid(s[:h2]), mid(s[n - h2:])))
        if m > 0:
            same("statistics.stdev/statistics.mean≈cv", abs(st.stdev(fl) / st.mean(fl) - math.sqrt(float(ss / (n - 1) / m**2))) <= 1e-9 * max(1, st.stdev(fl) / st.mean(fl)), True)
        same("statistics.stdev≈sampleSd", abs(st.stdev(fl) - math.sqrt(float(ss / (n - 1)))) <= 1e-9 * max(1, st.stdev(fl)), True)
    same("statistics.pstdev≈dataSd", abs(st.pstdev([float(x) for x in xs]) - math.sqrt(float(dv))) <= 1e-9 * max(1, math.sqrt(float(dv))), True)
    if all(x > 0 for x in xs):
        g = st.geometric_mean([float(x) for x in xs])
        same("statistics.geometric_mean≈geometricMean", abs(g - float(real["geometricMean"][0])) <= 1e-9 * max(1, g), True)
        same("statistics.harmonic_mean", st.harmonic_mean(xs), n / sum((1 / x for x in xs), Fraction(0)))
    out["tools"] = tools
    out["rounded"] = {k: {str(d): rounded(v, e, d) for d in DIGITS} for k, (v, e) in real.items()}
    return out


def datasets() -> list[dict]:
    fixed = [
        ("buy10", ["1", "1", "2", "2", "2", "3", "3", "4", "5", "17"]),  # 教材の例（第8章）
        ("one", ["7.5"]),
        ("two-tie", ["0.1", "0.2"]),  # 0.1＋0.2 が浮動小数でずれる例
        ("neg", ["-3.25", "-1", "0", "2.5", "4.75"]),
        ("const", ["2.675", "2.675", "2.675"]),  # 丸めの境目（2.675 → 2.68）
        ("square", ["2", "8"]),  # 幾何平均がちょうど 4
        ("big", ["123456789.123", "987654321.987", "555555555.555"]),
        ("small", ["0.001", "0.002", "0.004", "0.0005"]),
    ]
    # 異常値・境界値のデータ（2026-12-10）
    fixed += [
        ("all-same", ["3.3"] * 7),  # 分散 0・標準偏差 0（ちょうど）・変動係数 0
        ("zeros", ["0", "-0", "0.000"]),  # −0 と 0.000 は 0
        ("neg-only", ["-1.5", "-2.25", "-0.125"]),
        ("tiny", ["0.000000000000000000001", "0.000000000000000000002", "0.000000000000000000004"]),
        ("huge", ["123456789012345678901234567890", "987654321098765432109876543210"]),
        ("mixed-scale", ["0.000000001", "1000000000", "1"]),
        ("outlier", ["10", "10", "10", "10", "10000000"]),
        ("ties-mid", ["1", "2", "2", "3", "3"]),  # 最頻値が 2 つ
        ("long", [format(Decimal(i * 37 % 101).scaleb(-1), "f") for i in range(200)]),  # 200 個
        ("exp-string", ["1e3", "2.5e-2", "-4E1"]),  # 指数の書き方
    ]
    rnd = random.Random(20261210)
    for i in range(40):
        n = rnd.randint(1, 12)
        places = rnd.randint(0, 3)
        lo = rnd.choice([-50, 0, 1])
        vals = [rnd.randint(lo * 10**places, 100 * 10**places) for _ in range(n)]
        fixed.append((f"r{i:02d}", [format(Decimal(v).scaleb(-places), "f") for v in vals]))
    return [{"id": i, "xs": xs, **describe([Fraction(x) for x in xs])} for i, xs in fixed]


def pairs() -> list[dict]:
    rnd = random.Random(1210)
    raw = [("3", "8"), ("1", "3"), ("120", "100"), ("95.5", "100"), ("0.3", "0.1"), ("-2", "5")]
    for _ in range(30):
        a = Decimal(rnd.randint(-5000, 5000)).scaleb(-rnd.randint(0, 2))
        b = Decimal(rnd.choice([1, -1]) * rnd.randint(1, 5000)).scaleb(-rnd.randint(0, 2))
        raw.append((format(a, "f"), format(b, "f")))
    out = []
    for a, b in raw:
        fa, fb = Fraction(a), Fraction(b)
        r = {"a": a, "b": b, "plus": frac(fa + fb), "minus": frac(fa - fb), "times": frac(fa * fb), "over": frac(fa / fb)}
        r["rounded"] = {k: {str(d): rounded(dec(v), v, d) for d in DIGITS}
                        for k, v in (("over", fa / fb), ("over100", fa / fb * 100))}
        out.append(r)
    return out


def rounding_edges() -> list[dict]:
    """丸めの境目：浮動小数では反対に転ぶ数と、ちょうど半分。"""
    xs = ["2.675", "1.005", "1.015", "0.125", "-0.125", "-2.5", "2.5", "0.5", "-0.5", "0.0005", "123.4449999",
          "1.0000000000000000001", "9.995", "-9.995", "0", "-0.004"]
    out = []
    for x in xs:
        f = Fraction(x)
        out.append({"x": x, "rounded": {str(d): rounded(dec(f), f, d) for d in DIGITS}})
    return out


def root_edges() -> list[dict]:
    """根の境目（2026-12-10、渡辺さん「異常値・境界値は重く試験する」）。浮動小数の根では見分けられない、四捨五入の境目のすぐ上・すぐ下。
    t がちょうど半分の境目（例 1.23455 は 4 桁の境目）のとき、t^n ± 10^-k を radicand にすると、根は t のすぐ上・すぐ下になる。"""
    out = []
    ties = ["1.23455", "2.5", "0.00015", "31622.77665", "9.99995", "123456789.12345"]
    for t in ties:
        ft = Fraction(t)
        for n in (2, 3):
            for k in (12, 25, 40):
                for sgn in (1, -1):
                    rad = ft**n + sgn * Fraction(1, 10**k)
                    v, e = root(rad, n)
                    out.append({"radicand": frac(rad), "n": n, "note": f"{t} の{'すぐ上' if sgn > 0 else 'すぐ下'}（10^-{k}）",
                                "rounded": {str(d): rounded(v, e, d) for d in range(0, 7)}})
    # 大きい数・小さい数（浮動小数の 53 ビットを超える・0 に近い）と、ちょうど n 乗の数
    for rad, n in [("1000000000000000000000000000001", 2), ("999999999999999999999999999999", 2), ("1/1000000000000000000000000000001", 2),
                   ("10000000000000000000000000000000000000000", 3), ("9/4", 2), ("27/8", 3), ("0", 2), ("1", 5),
                   ("152415787532388367504942236884722755800955129", 2), ("2", 2), ("2", 3), ("10", 7)]:
        fr = Fraction(rad)
        v, e = root(fr, n)
        out.append({"radicand": frac(fr), "n": n, "note": "桁の大きい・小さい・ちょうどの数", "rounded": {str(d): rounded(v, e, d) for d in range(0, 7)}})
    return out


def iroots() -> list[dict]:
    """整数の n 乗根の切り捨て。エンジンのニュートン法とは別に、二分探索で求める（同じ誤りを共有しない）。"""
    def bisect_root(x: int, n: int) -> int:
        lo, hi = 0, 1
        while hi ** n <= x:
            hi *= 2
        while hi - lo > 1:
            mid = (lo + hi) // 2
            if mid ** n <= x:
                lo = mid
            else:
                hi = mid
        return lo if x > 0 else 0
    rnd = random.Random(2026)
    out = []
    for n in (2, 3, 5, 7):
        for x in [0, 1, 2, 3, 4, 7, 8, 9, 10**12, 10**12 + 1, 2**64, 2**64 - 1, 10**60, 3**40, 3**40 - 1] + [rnd.randrange(10**rnd.randint(1, 80)) for _ in range(10)]:
            out.append({"x": str(x), "n": n, "root": str(bisect_root(x, n))})
    return out


def real_numbers() -> list[dict]:
    """根の近い値（画面に渡す number）の見本。Decimal の 80 桁で根を求め、float にした値（repr）。"""
    out = []
    cases = [("2", 2), ("2e-50", 2), ("1e-400", 2), ("3e-617", 3), ("1e600", 2), ("2e601", 2), ("2e900", 3), ("10", 7), ("123456789", 5),
             ("0.5", 2), ("152415787532388367504942236884722755800955129", 2), ("1/3", 2), ("7/1000000000000000000000000000001", 3)]
    with localcontext() as ctx:
        ctx.prec = 80
        for rad, n in cases:
            fr = Fraction(rad)
            x = Decimal(fr.numerator) / Decimal(fr.denominator)
            r = (x.ln() / n).exp()
            out.append({"radicand": frac(fr), "n": n, "float": repr(float(r))})
    return out


def rounding_tools() -> list[str]:
    """丸めの外の道具：登録簿に「一致しない」と書いたものを、ここで実際に確かめる（Python の round は偶数丸め、Decimal の ROUND_HALF_UP は一致）。"""
    checked = []
    assert round(2.5) == 2 and round(3.5) == 4 and round(-0.5) == 0, "Python の round() が偶数丸めでない"
    checked.append("Python.round()は偶数丸め（2.5→2）で、四捨五入と一致しない")
    for x, d, want in [("2.5", 0, "3"), ("-2.5", 0, "-3"), ("2.675", 2, "2.68"), ("9.995", 2, "10.00")]:
        got = str(Decimal(x).quantize(Decimal(1).scaleb(-d), rounding=ROUND_HALF_UP))
        assert got == want, (x, d, got)
    checked.append("decimal.ROUND_HALF_UPは四捨五入と一致する")
    return checked


def build() -> str:
    data = {
        "rounding_tools": rounding_tools(),
        "iroots": iroots(),
        "real_numbers": real_numbers(),
        "note": "packages/assure/scripts/oracle.py で作る。手で直さない。エンジンとは別に、Fraction と Decimal（ROUND_HALF_UP）で求めた値",
        "datasets": datasets(),
        "pairs": pairs(),
        "rounding": rounding_edges(),
        "roots": root_edges(),
    }
    return json.dumps(data, ensure_ascii=False, indent=1) + "\n"


if __name__ == "__main__":
    text = build()
    if "--check" in sys.argv:
        if not OUT.exists() or OUT.read_text(encoding="utf-8") != text:
            print("❌ 計算の見本が、今の script から作ったものと違う（python3 packages/tally-math/scripts/core_oracle.py で作り直す）")
            sys.exit(1)
        print("✅ 計算の見本は今の script と同じ")
    else:
        OUT.write_text(text, encoding="utf-8")
        print(f"書いた：{OUT}")
