// 計算エンジンの芯の異常値・境界値（2026-12-10、渡辺さん「異常値・境界値テストなどここは重くテストさせるべき」）。
// 独立な見本（calc-oracle）も境目の例を持つが、こちらは入力の読み方・定義域の端・大きさの端・入力を壊さないこと・根の整数計算を、
// 見本の外の数（ランダムに作った大きな整数など）で確かめる。
// 想定する故障：変わった書き方の数を黙って別の数に読む、−0 を残す、極端な大きさで精度が落ちる、入力の並びを並べ替えて返す、
//   整数の n 乗根が 1 つずれる、丸めの桁の端（0 桁・20 桁）で文字列が崩れる、定義域の端（1 個・全部同じ・重みが 0）で数を作る／止める を取り違える。
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import ref from "./fixtures/reference.json";
import { core as calc, present } from "../src";

fc.configureGlobal({ seed: 20261210 }); // 札の確かめ・壊し方の記録が走らせるたびに変わらないよう、種を固定する

const F = calc.toFraction;

describe("入力の読み方（書いたとおりの 10 進の値）", () => {
  it.each([
    ["0.1", "1/10"],
    ["-0", "0"],
    ["+3", "3"],
    ["0.000", "0"],
    ["1e3", "1000"],
    ["2.5e-2", "1/40"],
    ["-4E1", "-40"],
    ["  7.25  ", "29/4"],
    ["123456789012345678901234567890.5", "246913578024691357802469135781/2"],
    ["0.000000000000000000000000000001", "1/1000000000000000000000000000000"],
  ])("文字列 %s → %s", (s, want) => {
    expect(F(calc.q(s))).toBe(want);
  });
  it.each([
    [0.1, "1/10"],
    [-0, "0"],
    [1e21, "1000000000000000000000"],
    [1.5e-7, "3/20000000"],
    [Number.MAX_SAFE_INTEGER, "9007199254740991"],
    [5e-324, "1/2" + "0".repeat(323)], // いちばん小さい正の数も、書いた 10 進のまま（5/10^324 を約分）
  ])("number %s → 最短の 10 進表記のまま", (x, want) => {
    expect(F(calc.q(x))).toBe(want);
  });
  it.each([
    [Number.NaN],
    [Number.POSITIVE_INFINITY],
    [Number.NEGATIVE_INFINITY],
    [""],
    ["1,000"],
    ["１２"],
    [".5"],
    ["3."],
    ["0x10"],
    ["1/2"],
    ["−1"],
    ["1e"],
    ["abc"],
  ])("読めない・有限でない %s は止める（別の数に読まない）", (x) => {
    expect(() => calc.q(x as number | string)).toThrow(RangeError);
  });
  it("number は、浮動小数の計算結果（有効数字 16 桁以上）と 2^53 を超える整数を止める。データは文字列で渡す", () => {
    for (const x of [0.1 + 0.2, 1 / 3, 2 ** 53 + 2, 12345678901234567000])
      expect(() => calc.q(x), String(x)).toThrow(/文字列で渡す/);
    expect(F(calc.q(0.1))).toBe("1/10");
    expect(F(calc.q(2 ** 53 - 1))).toBe(String(2 ** 53 - 1));
    expect(F(calc.q(1e21))).toBe("1" + "0".repeat(21));
    expect(F(calc.q("0.30000000000000004"))).toBe("7500000000000001/25000000000000000"); // 文字列は書いたとおり
  });
  it("有理数の形で渡しても作り直す（約分・分母を正に）。形の崩れたものは止める", () => {
    expect(F(calc.q({ n: 2n, d: 4n }))).toBe("1/2");
    expect(F(calc.q({ n: 3n, d: -6n }))).toBe("-1/2");
    expect(calc.modes([{ n: 2n, d: 4n }, "0.5", "3"]).map(F)).toEqual(["1/2"]);
    expect(() => calc.q({ n: 1n, d: 0n })).toThrow(/0 で割れない/);
    expect(() => calc.q({ n: 1, d: 2 } as unknown as { n: bigint; d: bigint })).toThrow(/有理数の形/);
  });
  it("指数表記の指数は ±1000 まで（それより先は止める。BigInt が大きくなりすぎない）", () => {
    expect(F(calc.q("1e1000"))).toBe("1" + "0".repeat(1000));
    expect(F(calc.q("1e-1000"))).toBe("1/1" + "0".repeat(1000));
    expect(() => calc.q("1e1001")).toThrow(/指数が大きすぎる/);
    expect(() => calc.q("1e-99999999")).toThrow(/指数が大きすぎる/);
  });
  it("bigint と有理数はそのまま", () => {
    expect(F(calc.q(10n ** 30n))).toBe("1" + "0".repeat(30));
    expect(F(calc.q(calc.rational(6n, -4n)))).toBe("-3/2");
  });
});

describe("定義域の端", () => {
  it("1 個のデータ：平均・中央値・最頻値・範囲 0・データの分散 0。不偏分散と四分位数は止める", () => {
    expect(F(calc.mean(["7.5"]))).toBe("15/2");
    expect(F(calc.median(["7.5"]))).toBe("15/2");
    expect(calc.modes(["7.5"]).map(F)).toEqual(["15/2"]);
    expect(F(calc.range(["7.5"]))).toBe("0");
    expect(F(calc.dataVar(["7.5"]))).toBe("0");
    expect(() => calc.unbiasedVar(["7.5"])).toThrow(/2 個以上/);
    expect(() => calc.quartiles(["7.5"])).toThrow(/2 個以上/);
  });
  it("全部同じ値：分散 0・標準偏差はちょうど 0（≈ を付けない）・変動係数 0・最頻値は 1 つ", () => {
    const xs = Array(9).fill("3.3");
    expect(F(calc.unbiasedVar(xs))).toBe("0");
    expect(present.fixed(calc.sampleSd(xs), 3)).toMatchObject({ text: "0.000", approx: false });
    expect(present.fixed(calc.cv(xs), 2)).toMatchObject({ text: "0.00", approx: false });
    expect(calc.modes(xs).map(F)).toEqual(["33/10"]);
  });
  it("全部ちがう値：最頻値は全部（小さい順）", () => {
    expect(calc.modes(["3", "1", "2"]).map(F)).toEqual(["1", "2", "3"]);
  });
  it("四分位数の n＝2・3（真ん中の値はどちらの半分にも入れない）", () => {
    expect([calc.quartiles([1, 9]).q1, calc.quartiles([1, 9]).q3].map(F)).toEqual(["1", "9"]);
    expect([calc.quartiles([1, 5, 9]).q1, calc.quartiles([1, 5, 9]).q3].map(F)).toEqual(["1", "9"]);
  });
  it("重み：0 の重みは数えない。全部 0・負は止める", () => {
    expect(F(calc.weightedMean([1, 100], [1, 0]))).toBe("1");
    expect(() => calc.weightedMean([1, 2], [0, 0])).toThrow(/合計が 0/);
    expect(() => calc.weightedMean([1, 2], [1, -1])).toThrow(/0 以上/);
  });
  it("割り算は符号どおり。0 で割るときだけ止める（量の意味から来る条件は、使う側の式の契約が持つ）", () => {
    expect(F(calc.over(3, -4))).toBe("-3/4");
    expect(F(calc.over(-3, -4))).toBe("3/4");
    expect(F(calc.over(0, 5))).toBe("0");
    expect(() => calc.over(3, 0)).toThrow(/0 で割れない/);
    expect(() => calc.over(3, "0.000")).toThrow(/0 で割れない/);
  });

  it("幾何平均・調和平均：1 個ならその値。0 を含めば止める", () => {
    expect(present.fixed(calc.geometricMean(["7"]), 2)).toMatchObject({ text: "7.00", approx: false });
    expect(() => calc.geometricMean(["0", "4"])).toThrow(/すべて正/);
    expect(() => calc.harmonicMean(["0", "4"])).toThrow(/すべて正/);
  });
});

describe("定義域の境目（すぐ内は決まる・境目と外は理由を付けて止まる）", () => {
  // 想定する故障：境目を 1 つずらす（≦ と ＜ の取り違え）・止めずに 0 や NaN を返す・決まる値まで止める
  it("空のデータ：合計と足し算は 0、掛け算は 1。ほかの要約は止める", () => {
    expect(F(calc.sum([]))).toBe("0");
    expect(F(calc.plus())).toBe("0");
    expect(F(calc.times())).toBe("1");
    for (const [name, f] of [
      ["平均", () => calc.mean([])],
      ["中央値", () => calc.median([])],
      ["最頻値", () => calc.modes([])],
      ["範囲", () => calc.range([])],
      ["四分位数", () => calc.quartiles([])],
      ["分位点", () => calc.quantile([], "0.5")],
      ["偏差平方和", () => calc.sumSq([])],
      ["データの分散", () => calc.dataVar([])],
      ["不偏分散", () => calc.unbiasedVar([])],
      ["データの標準偏差", () => calc.dataSd([])],
      ["標準偏差 s", () => calc.sampleSd([])],
      ["変動係数", () => calc.cv([])],
      ["重み付き平均", () => calc.weightedMean([], [])],
      ["幾何平均", () => calc.geometricMean([])],
      ["調和平均", () => calc.harmonicMean([])],
    ] as const)
      expect(f, name).toThrow(RangeError);
  });
  it("1 個：s と変動係数は止める（不偏分散は 2 個から）。四分位数も止める", () => {
    expect(() => calc.sampleSd(["3"])).toThrow(/2 個以上/);
    expect(() => calc.cv(["3"])).toThrow(/2 個以上/);
    expect(() => calc.quartiles(["3"])).toThrow(RangeError);
  });
  it("正の値だけの計算：すぐ内（ごく小さい正）は決まる、0 と負は止める", () => {
    const tiny = "0.000000000000000000001";
    expect(F(calc.harmonicMean([tiny, tiny]))).toBe(F(calc.q(tiny)));
    expect(calc.geometricMean([tiny, tiny]).kind).toBe("exact");
    for (const bad of ["0", "-0.001"]) {
      expect(() => calc.harmonicMean(["1", bad]), bad).toThrow(/すべて正/);
      expect(() => calc.geometricMean(["1", bad]), bad).toThrow(/すべて正/);
    }
  });
  it("変動係数：平均がごく小さい正なら決まる、0 と負は止める", () => {
    expect(calc.cv(["0.000001", "0.000003"]).kind).toBe("root");
    expect(() => calc.cv(["-1", "1"])).toThrow(/平均が正/);
    expect(() => calc.cv(["-1", "-3"])).toThrow(/平均が正/);
  });
  it("割り算・累乗：0 でない数なら決まる（ごく小さくても）、0 で割る・0 の負の累乗・整数でない指数は止める", () => {
    expect(F(calc.div(calc.ONE, calc.q("1e-30")))).toBe("1" + "0".repeat(30));
    expect(() => calc.div(calc.ONE, calc.ZERO)).toThrow(/0 で割れない/);
    expect(() => calc.over(1, "0.000")).toThrow(/0 で割れない/);
    expect(() => calc.rational(1n, 0n)).toThrow(/0 で割れない/);
    expect(F(calc.pow(calc.ZERO, 0))).toBe("1");
    expect(F(calc.pow(calc.ZERO, 3))).toBe("0");
    expect(() => calc.pow(calc.ZERO, -1)).toThrow(/0 で割れない/);
    expect(() => calc.pow(calc.q(2), 0.5)).toThrow(/整数/);
  });
  it("根：0 は 0、負は止める。次数は 1 以上の整数。桁は 0 以上の整数", () => {
    expect(calc.iroot(0n, 3)).toBe(0n);
    expect(() => calc.iroot(-1n, 2)).toThrow(/負の数/);
    expect(() => calc.iroot(8n, 0)).toThrow(/1 以上の整数/);
    expect(() => calc.iroot(8n, 1.5)).toThrow(/1 以上の整数/);
    expect(() => calc.truncateAt(calc.exact(calc.ONE), -1)).toThrow(/0 以上の整数/);
    expect(() => calc.truncateAt({ kind: "root", sign: 1, radicand: calc.q(-2), n: 2 }, 2)).toThrow(/負の数の根/);
    // 内側の割り算が 0 になる小さい負の数（−0.00001 の平方根を 0 桁）でも止める。下の iroot は 0 を受け取るので、truncateAt 自身の止めが要る
    expect(() => calc.truncateAt({ kind: "root", sign: 1, radicand: calc.q("-0.00001"), n: 2 }, 0)).toThrow(/負の数の根/);
    expect(calc.truncateAt(calc.exact(calc.ONE), 0).int).toBe(1n);
  });
  it("重み：0 の重みがあっても合計が正なら決まる。合計 0・負の重み・数の違いは止める", () => {
    expect(F(calc.weightedMean(["1", "5"], ["0", "2"]))).toBe("5");
    expect(() => calc.weightedMean(["1", "5"], ["0", "0"])).toThrow(/合計が 0/);
    expect(() => calc.weightedMean(["1", "5"], ["-1", "2"])).toThrow(/0 以上/);
    expect(() => calc.weightedMean(["1", "5"], ["1"])).toThrow(/数が違う/);
  });
  it("丸めの桁：0 と 20 は決まる、−1・21・小数は止める", () => {
    expect(calc.roundHalfUp("1.5", 0).scaled).toBe(2n);
    expect(calc.roundHalfUp(calc.over(1, 3), 20).scaled).toBe(33333333333333333333n);
    for (const d of [-1, 21, 0.5]) expect(() => calc.roundHalfUp(1, d)).toThrow(/0〜20/);
  });
});

describe("値の種類（ちょうど・符号つきの根・近い値の区間）と作った値だけを受ける", () => {
  // 想定する故障：手で作った約分していない値で比べる・等しいを誤る／区間が境目をまたいでも片方に倒す／負の根の符号を落とす
  it("作った有理数だけを受ける：手で作った {n, d}・約分していない値は止める", () => {
    const raw = { n: 2n, d: 4n } as const;
    for (const f of [
      () => calc.add(raw, calc.ONE),
      () => calc.sub(calc.ONE, raw),
      () => calc.mul(raw, calc.ONE),
      () => calc.toFraction(raw),
      () => calc.cmp(raw, calc.ZERO),
      () => calc.eq(raw, calc.over(1, 2)),
      () => calc.sign({ n: 1n, d: -2n }),
      () => calc.toNumber(raw),
      () => calc.root(raw, 2),
      () => calc.exact(raw),
    ])
      expect(f).toThrow(/q か rational で作る/);
    expect(calc.made(calc.over(1, 2))).toEqual({ n: 1n, d: 2n });
    expect(F(calc.q(raw))).toBe("1/2"); // 入口（q）は作り直して受ける
  });
  it("近い値（区間）：両端が同じ桁に丸まれば決まり（必ず ≈）、境目をまたげば止める。大小も同じ", () => {
    const x = calc.approx(calc.q("2.6741"), calc.q("2.6749"));
    expect(present.fixed(x, 2)).toMatchObject({ text: "2.67", approx: true });
    expect(present.number(x, 2)).toBe("≈2.67");
    const edge = calc.approx(calc.q("2.6749"), calc.q("2.6751"));
    expect(() => present.fixed(edge, 3)).toThrow(/決められない/);
    expect(calc.compareToRational(x, calc.q("2.7"))).toBe(-1);
    expect(calc.compareToRational(x, calc.q("2.6"))).toBe(1);
    expect(() => calc.compareToRational(x, calc.q("2.6745"))).toThrow(/決められない/);
    expect(calc.compareToRational(calc.approx(calc.q(3), calc.q(3)), calc.q(3))).toBe(0);
    expect(() => calc.approx(calc.q(2), calc.q(1))).toThrow(/下の端 ≦ 上の端/);
    expect(calc.realToNumber(x)).toBeCloseTo(2.6745, 12);
  });
  it("符号つきの根：負の根の切り捨て・大小・近い値は、正の根の符号を反対にしたもの", () => {
    const neg = { kind: "root", sign: -1, radicand: calc.q(2), n: 2 } as const;
    expect(calc.truncateAt(neg, 2)).toEqual({ int: 141n, inexact: true, sign: -1 });
    expect(present.fixed(neg, 3).text).toBe("-1.414");
    expect(calc.compareToRational(neg, calc.q("-1.5"))).toBe(1);
    expect(calc.compareToRational(neg, calc.q("-1.4"))).toBe(-1);
    expect(calc.compareToRational(neg, calc.ZERO)).toBe(-1);
    expect(Math.abs(calc.realToNumber(neg) + Math.SQRT2)).toBeLessThan(1e-15);
  });
});

describe("決め方の違う計算（名前で持つ）", () => {
  it("四分位数（半分ずつの中央値）と 0.25・0.75 分位点（1＋p(n−1) 番目の補間）は別の決め方：教科書の buy10 で Q₃＝4、0.75 分位点＝3.75", () => {
    const buy10 = ["1", "1", "2", "2", "2", "3", "3", "4", "5", "17"];
    expect(F(calc.quartiles(buy10).q3)).toBe("4");
    expect(F(calc.quantile(buy10, "0.75"))).toBe("15/4"); // Excel QUARTILE.INC(…,3)＝3.75（教科書 8.5）
    expect(F(calc.quantile(buy10, "0.9"))).toBe("31/5");
  });
  it("分位点の端：p＝0 は最小、p＝1 は最大、1 個なら常にその値。p が 0〜1 の外なら止める", () => {
    expect(F(calc.quantile(["3", "1", "2"], 0))).toBe("1");
    expect(F(calc.quantile(["3", "1", "2"], 1))).toBe("3");
    expect(F(calc.quantile(["7"], "0.3"))).toBe("7");
    expect(() => calc.quantile(["1", "2"], "1.01")).toThrow(/0 以上 1 以下/);
    expect(() => calc.quantile(["1", "2"], "-0.01")).toThrow(/0 以上 1 以下/);
    expect(() => calc.quantile([], "0.5")).toThrow(/1 個以上/);
  });
  it("分散と標準偏差の 2 通り（データの分散は n、不偏分散は n−1）：Excel の VAR.P・VAR.S、R の var は n−1", () => {
    const xs = ["2", "4", "4", "4", "5", "5", "7", "9"];
    expect(F(calc.dataVar(xs))).toBe("4"); // VAR.P
    expect(F(calc.unbiasedVar(xs))).toBe("32/7"); // VAR.S・R の var
    expect(present.fixed(calc.dataSd(xs), 3)).toMatchObject({ text: "2.000", approx: false }); // STDEV.P
    expect(present.fixed(calc.sampleSd(xs), 6)).toMatchObject({ text: "2.138090", approx: true }); // STDEV.S（√(32/7)＝2.1380899…）
  });
});

describe("道具の関数（累乗・画面に渡す近い値）", () => {
  it("累乗：負の指数は逆数（2^−2＝1/4、(2/3)^−3＝27/8）。0 乗は 1", () => {
    expect(F(calc.pow(calc.q(2), -2))).toBe("1/4");
    expect(F(calc.pow(calc.over(2, 3), -3))).toBe("27/8");
    expect(F(calc.pow(calc.q("1.5"), 0))).toBe("1");
    expect(() => calc.pow(calc.q(2), 0.5)).toThrow(/整数/);
  });
  it("toNumber：割り切れない数も、浮動小数の精度いっぱいまで近い（1/3・2/7・1/1024）", () => {
    for (const [a, b] of [
      [1, 3],
      [2, 7],
      [1, 1024],
      [-22, 7],
    ] as const) {
      expect(calc.toNumber(calc.over(a, b))).toBe(a / b);
    }
  });
});

describe("浮動小数への出口（画面・図に渡す近い値）", () => {
  // 想定する故障：0 に近い数を 0 にする（有効数字でなく小数の桁で切る）・巨大な数で精度が落ちる・根の近い値を取り違える
  it("toNumber：10^−300〜10^300 で相対誤差 1e−15 以内。0 に近い数を 0 にしない", () => {
    for (const s of ["1e-25", "1.23e-28", "-3e-300", "1.5e-21", "7e-1", "123456.789", "9.87e299", "-4.2e150"]) {
      const want = Number(s);
      const got = calc.toNumber(calc.q(s));
      expect(Math.abs(got - want) / Math.abs(want), s).toBeLessThan(1e-15);
    }
    expect(calc.toNumber(calc.mean(["1e-21", "2e-21"]))).toBeCloseTo(1.5e-21, 35);
    expect(calc.toNumber(calc.ZERO)).toBe(0);
    expect(() => calc.toNumber(calc.q("1e400"))).toThrow(/表せない/); // 無限大を返さない
    expect(calc.toNumber(calc.q("1e-400"))).toBe(0); // 最も近い number が 0
  });
  it("realToNumber：有理数はそのまま（負も）、根は高い精度の見本と相対誤差 1e−15 以内。根の中身が 10^±308 を出ても、根の値が範囲内なら 0・無限大にしない", () => {
    expect(calc.realToNumber(calc.exact(calc.over(1, 4)))).toBe(0.25);
    expect(calc.realToNumber(calc.exact(calc.over(-1, 4)))).toBe(-0.25);
    expect(calc.realToNumber(calc.root(calc.ZERO, 3))).toBe(0);
    expect(() => calc.realToNumber(calc.sqrt(calc.q("1e700")))).toThrow(/表せない/); // 根の値 10^350 は number で表せない
    for (const r of ref.real_numbers as Array<{ radicand: string; n: number; float: string }>) {
      const [a, b = "1"] = r.radicand.split("/");
      const want = Number(r.float);
      const got = calc.realToNumber(calc.root(calc.rational(BigInt(a!), BigInt(b)), r.n));
      expect(Math.abs(got - want) / want, `${r.radicand} の ${r.n} 乗根`).toBeLessThan(1e-15);
    }
  });

});

describe("大きさの端（精度が落ちない）", () => {
  it("30 桁の整数と 30 桁の小数を足しても、引いて戻る", () => {
    const big = "123456789012345678901234567890";
    const tiny = "0.000000000000000000000000000001";
    expect(calc.eq(calc.minus(calc.plus(big, tiny), tiny), calc.q(big))).toBe(true);
    expect(present.fixed(calc.plus(big, tiny), 0).text).toBe(big);
  });
  it("外れ値 1 つ（10 と 10000000）：平均・分散がちょうど", () => {
    const xs = ["10", "10", "10", "10", "10000000"];
    expect(F(calc.mean(xs))).toBe("2000008");
    expect(F(calc.dataVar(xs))).toBe("15999968000016"); // Python の Fraction で確かめた値
  });
  it("200 個のデータでも合計＝平均×n（ちょうど）", () => {
    const xs = Array.from({ length: 200 }, (_, i) => ((i * 37) % 101) / 10);
    expect(calc.eq(calc.sum(xs), calc.times(calc.mean(xs), 200))).toBe(true);
  });
  it("toNumber は画面に渡す近い値（30 桁の比でも相対誤差 1e−15 以内）", () => {
    const x = calc.over("123456789012345678901234567890", "7");
    const want = 123456789012345678901234567890 / 7;
    expect(Math.abs(calc.toNumber(x) - want) / want).toBeLessThan(1e-15);
  });
});

describe("入力を壊さない", () => {
  it("中央値・四分位数・分位点・最頻値・範囲は、渡した並びを並べ替えない", () => {
    const xs = ["5", "1", "4", "2", "3"];
    const before = [...xs];
    calc.median(xs);
    calc.quartiles(xs);
    calc.quantile(xs, "0.3");
    calc.modes(xs);
    calc.range(xs);
    expect(xs).toEqual(before);
  });
  it("有理数は凍っていて、書き換えられない", () => {
    const a = calc.q("1.5");
    expect(Object.isFrozen(a)).toBe(true);
  });
});

describe("丸めの端", () => {
  it.each([
    ["0.5", 0, "1", true],
    ["-0.5", 0, "-1", true],
    ["0.49999999999999999999999", 0, "0", true],
    ["-0.004", 2, "0.00", true], // −0.00 にしない
    ["0", 3, "0.000", false],
    ["1", 20, "1.00000000000000000000", false],
    ["0.000000000000000000005", 20, "0.00000000000000000001", true],
    ["0.000000000000000000004", 20, "0.00000000000000000000", true],
    ["999.9995", 3, "1000.000", true], // 繰り上がりで桁が増える
    ["-999.9995", 3, "-1000.000", true],
  ])("%s を %i 桁 → %s（approx %s）", (x, d, text, approx) => {
    expect(present.fixed(x, d)).toMatchObject({ text, approx });
  });
  it("繰り上がりが桁を増やす（9.995→10.00）・0 から離れる向きの半分（−0.5→−1）・−0 を出さない", () => {
    for (const [x, d, want] of [
      ["9.995", 2, "10.00"],
      ["99999.9995", 3, "100000.000"],
      ["-9.995", 2, "-10.00"],
      ["0.5", 0, "1"],
      ["-0.5", 0, "-1"],
      ["-0.0049", 2, "0.00"],
      ["0.0049", 2, "0.00"],
    ] as const)
      expect(present.fixed(x, d).text, `${x} を ${d} 桁`).toBe(want);
  });
  it("丸めの桁は 0〜20 の整数だけ", () => {
    for (const d of [-1, 21, 1.5, Number.NaN]) {
      expect(() => present.fixed(1, d)).toThrow(/0〜20/);
      expect(() => present.number(1, d)).toThrow(/0〜20/);
    }
  });
  it("present.number は丸めで値が変わったときだけ印を付ける（印は替えられる）", () => {
    expect(present.number(calc.over(80, 13), 3)).toBe("≈6.154");
    expect(present.number("6.5", 3)).toBe("6.500");
    expect(present.number(calc.over(1, 3), 2, "約")).toBe("約0.33");
  });
});

describe("整数の n 乗根（根の桁を決める土台）", () => {
  it("任意の大きな整数で r^n ≦ x ＜ (r＋1)^n", () => {
    fc.assert(
      fc.property(fc.bigInt({ min: 0n, max: 10n ** 60n }), fc.integer({ min: 2, max: 7 }), (x, n) => {
        const r = calc.iroot(x, n);
        const N = BigInt(n);
        expect(r ** N <= x).toBe(true);
        expect((r + 1n) ** N > x).toBe(true);
      }),
      { numRuns: 300 },
    );
  });
  it("ちょうど n 乗の前後（k^n−1・k^n・k^n＋1）で 1 つずれない", () => {
    fc.assert(
      fc.property(fc.bigInt({ min: 2n, max: 10n ** 20n }), fc.integer({ min: 2, max: 5 }), (k, n) => {
        const N = BigInt(n);
        expect(calc.iroot(k ** N - 1n, n)).toBe(k - 1n);
        expect(calc.iroot(k ** N, n)).toBe(k);
        expect(calc.iroot(k ** N + 1n, n)).toBe(k);
      }),
      { numRuns: 300 },
    );
  });
  it("ちょうど n 乗の有理数は有理数に戻る（9/4 の平方根は 3/2）。そうでなければ根のまま", () => {
    const r = calc.sqrt(calc.q("2.25"));
    expect(r.kind === "exact" && F(r.value)).toBe("3/2");
    expect(calc.sqrt(calc.q(2)).kind).toBe("root");
    for (const [x, n, want] of [["8", 3, "2"], ["27/64", 3, "3/4"], ["32", 5, "2"], ["1/1024", 10, "1/2"]] as const) {
      const [a, b = "1"] = x.split("/");
      const r = calc.root(calc.rational(BigInt(a!), BigInt(b)), n);
      expect(r.kind === "exact" && F(r.value), `${x} の ${n} 乗根`).toBe(want);
    }
    expect(calc.root(calc.q(9), 3).kind).toBe("root");
    expect(() => calc.sqrt(calc.q(-1))).toThrow(/負の数の根/);
    expect(() => calc.root(calc.q(2), 0)).toThrow(/1 以上の整数/);
  });
  it("端数の判定は作り方に頼らない：ちょうど n 乗の根を根の形で渡しても、ちょうど（≈ を付けない）", () => {
    const four = { kind: "root", sign: 1, radicand: calc.q(4), n: 2 } as const;
    expect(calc.truncateAt(four, 2)).toEqual({ int: 200n, inexact: false, sign: 1 });
    expect(present.number(four, 2)).toBe("2.00");
    expect(calc.truncateAt(calc.sqrt(calc.q(2)), 2)).toEqual({ int: 141n, inexact: true, sign: 1 });
  });
});

describe("並び・整数の道具（個数・最大・最小・切り捨て・切り上げ・整数の商と余り・絶対値）", () => {
  // 想定する故障：負の数の切り捨てを 0 に向けて切る（Python の // と逆）・余りの符号を取り違える・最大と最小を取り違える
  it("切り捨て・切り上げ・整数の商・余りは、Python の //・%・math.floor・math.ceil と同じ向き（負の数・ちょうど整数・小数）", () => {
    for (const [a, b, fd, m] of [
      ["7", "2", "3", "1"],
      ["-7", "2", "-4", "1"],
      ["7", "-2", "-4", "-1"],
      ["-7", "-2", "3", "-1"],
      ["6", "3", "2", "0"],
      ["7.5", "2", "3", "1.5"],
      ["-0.5", "1", "-1", "0.5"],
    ] as const) {
      expect(F(calc.floorDiv(a, b)), `${a}//${b}`).toBe(F(calc.q(fd)));
      expect(F(calc.mod(a, b)), `${a}%${b}`).toBe(F(calc.q(m)));
    }
    for (const [x, fl, ce] of [["2.5", "2", "3"], ["-2.5", "-3", "-2"], ["3", "3", "3"], ["-3", "-3", "-3"], ["0.0001", "0", "1"], ["-0.0001", "-1", "0"]] as const) {
      expect(F(calc.floor(x)), `floor ${x}`).toBe(F(calc.q(fl)));
      expect(F(calc.ceil(x)), `ceil ${x}`).toBe(F(calc.q(ce)));
    }
    expect(() => calc.floorDiv("1", "0")).toThrow(/0 で割れない/);
    expect(() => calc.mod("1", "0")).toThrow(/0 で割れない/);
  });
  it("整数の商と余りの関係：a ＝ b·商＋余り、余りの絶対値は |b| 未満で、符号は b と同じ（性質）", () => {
    fc.assert(
      fc.property(fc.integer({ min: -10000, max: 10000 }), fc.integer({ min: -100, max: 100 }).filter((b) => b !== 0), (a, b) => {
        const qq = calc.floorDiv(String(a), String(b)),
          r = calc.mod(String(a), String(b));
        expect(F(calc.plus(calc.times(String(b), qq), r))).toBe(String(a));
        const want = a - b * Math.floor(a / b); // Python の a % b
        expect(calc.toNumber(r)).toBe(want === 0 ? 0 : want);
        expect(calc.toNumber(qq)).toBe(Math.floor(a / b));
      }),
    );
  });
  it("個数・最大・最小・絶対値：小さな例と、空のデータは止める", () => {
    expect(F(calc.count([]))).toBe("0");
    expect(F(calc.count(["1", "1", "2"]))).toBe("3");
    expect(F(calc.max(["-1", "3.5", "2"]))).toBe("7/2");
    expect(F(calc.min(["-1", "3.5", "2"]))).toBe("-1");
    expect(() => calc.max([])).toThrow(/1 個以上/);
    expect(() => calc.min([])).toThrow(/1 個以上/);
    expect(F(calc.absolute("-2.5"))).toBe("5/2");
    expect(F(calc.absolute("0"))).toBe("0");
  });
});

describe("値の掛け算・割り算（ちょうど・符号つきの根）", () => {
  // 想定する故障：根 × 負の数で符号を落とす・根の中身に係数を n 乗せずに掛ける・ちょうど n 乗になったのに根のまま残す
  // 見つけ方：答えの 2 乗（n 乗）を有理数で求め直して比べる（根の中身と符号）。期待値は実装の式を書き写さず、x² を計算して照らす
  const at30 = (v: ReturnType<typeof calc.sqrt>) => calc.truncateAt(v, 30);
  it("√2 × 3 ＝ √18・√2 × (−3) ＝ −√18・√2 ÷ 2 ＝ √(1/2)・√2 × √2 ＝ 2・√8 ÷ √2 ＝ 2", () => {
    const r2 = calc.sqrt(calc.q(2));
    expect(at30(calc.mulV(r2, calc.exact(calc.q(3))))).toEqual(at30(calc.sqrt(calc.q(18))));
    const neg = calc.mulV(r2, calc.exact(calc.q(-3)));
    expect(at30(neg)).toEqual({ ...at30(calc.sqrt(calc.q(18))), sign: -1 });
    expect(at30(calc.divV(r2, calc.exact(calc.q(2))))).toEqual(at30(calc.sqrt(calc.over(1, 2))));
    expect(calc.mulV(r2, r2)).toEqual(calc.exact(calc.q(2)));
    expect(calc.divV(calc.sqrt(calc.q(8)), r2)).toEqual(calc.exact(calc.q(2)));
    expect(calc.mulV(r2, calc.exact(calc.ZERO))).toEqual(calc.exact(calc.ZERO));
    expect(() => calc.divV(r2, calc.exact(calc.ZERO))).toThrow(/0 で割れない/);
    expect(() => calc.mulV(r2, calc.root(calc.q(2), 3))).toThrow(/まだできない/);
  });
  it("変動係数 s ÷ x̄ を値の割り算で求めると、変動係数（core.cv）と同じ（性質。小さな正のデータ）", () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 1, max: 1000 }), { minLength: 2, maxLength: 10 }), (xs) => {
        const d = xs.map(String);
        expect(at30(calc.divV(calc.sampleSd(d), calc.exact(calc.mean(d))))).toEqual(at30(calc.cv(d)));
      }),
    );
  });
});
