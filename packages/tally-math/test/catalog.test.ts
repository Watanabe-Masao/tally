// 関数の一覧（ID）の確かめ。
// 1. 形：ID の形と重なり、実装の結び先、複合関数の木が一覧の ID だけを呼ぶこと（純粋関数だけでできていることを、見るだけでなく機械で）。
// 2. 断り方：call は投げず、断った理由を値として返す。
// 3. 教科書の動く図の 9 つのモードの計算が、今の旧ラボ（stats2-course の tools/*_lab。浮動小数の JS）と同じ値になること。
//    旧ラボの式は、下に元の場所（ファイル：関数）を書いて写した。乱数のデータ（種は固定）で、倍精度の誤差の範囲で比べる。
//    想定する故障：複合関数の木の組み違い（足すと掛けるの取り違え・引数の順番）、決め方の違い（最頻値・四分位数・階級の端）。
import fc from "fast-check";
import { describe, expect, it } from "vitest";
import { CATALOG, call, callData, core, OPS, present, type Node } from "../src";

const SEED = { seed: 20261211, numRuns: 200 };

describe("一覧の形", () => {
  const ids = CATALOG.map((e) => e.id);
  it("ID は P- か C- で始まり、重ならない。種類と頭がそろう", () => {
    expect(new Set(ids).size).toBe(ids.length);
    for (const e of CATALOG) {
      expect(e.id, e.id).toMatch(/^(P|C)-[A-Z0-9-]+$/);
      expect(e.kind, e.id).toBe(e.id.startsWith("P-") ? "pure" : "composite");
    }
  });
  it("純粋関数は芯の対応表に結ぶ。複合関数の木は一覧の ID だけを呼び、書いた引数を全部使う。輪が無い", () => {
    const byId = new Map(CATALOG.map((e) => [e.id, e]));
    const calls = (n: Node, out: Set<string>, used: Set<string>) => {
      if ("call" in n) {
        out.add(n.call);
        n.args.forEach((a) => calls(a, out, used));
      } else if ("param" in n) used.add(n.param);
    };
    for (const e of CATALOG) {
      if ("op" in e.impl) {
        expect(OPS[e.impl.op], `${e.id} → ${e.impl.op}`).toBeTruthy();
        continue;
      }
      expect(e.kind, `${e.id}：木で書くのは複合関数だけ`).toBe("composite");
      const out = new Set<string>(), used = new Set<string>();
      calls(e.impl.tree, out, used);
      for (const k of out) expect(byId.has(k), `${e.id} が呼ぶ ${k}`).toBe(true);
      expect([...used].sort(), e.id).toEqual([...e.params].sort());
    }
    const seen = new Set<string>();
    const visit = (id: string, path: string[]) => {
      expect(path.includes(id), `輪：${[...path, id].join(" → ")}`).toBe(false);
      if (seen.has(id)) return;
      const e = byId.get(id)!;
      if ("tree" in e.impl) {
        const out = new Set<string>();
        calls(e.impl.tree, out, new Set());
        for (const k of out) visit(k, [...path, id]);
      }
      seen.add(id);
    };
    ids.forEach((id) => visit(id, []));
  });
});

describe("断り方：投げずに理由を返す", () => {
  it.each([
    ["0 で割る", "P-DIV", ["1", "0"], /0 で割れない/],
    ["一覧に無い ID", "P-NOPE", ["1"], /一覧に無い/],
    ["引数の数が違う", "P-ADD", ["1"], /2 個の引数/],
    ["読めない数", "P-ADD", ["1", "abc"], /./],
  ])("%s", (_n, id, args, why) => {
    const r = callData(id, args as string[]);
    expect(r.ok).toBe(false);
    if (!r.ok) expect(r.reason).toMatch(why);
  });
  it("通った ID を呼んだ順に残す", () => {
    const r = callData("C-BACK-RATE", ["0.25"]);
    expect(r.ok && r.via).toEqual(["C-BACK-RATE", "P-ADD", "P-DIV", "P-SUB"]);
  });
});

// ---- 旧ラボと同じ値
const num = (r: ReturnType<typeof call>): number | number[] => {
  if (!r.ok) throw new Error(r.reason);
  const v = r.value;
  return Array.isArray(v) ? (v as core.Value[]).map(core.realToNumber) : core.realToNumber(v as core.Value);
};
const close = (a: number, b: number) => Math.abs(a - b) <= 1e-9 * Math.max(1, Math.abs(b));
const sameList = (a: number[], b: number[]) => a.length === b.length && a.every((x, i) => close(x, b[i]!));
const pct = fc.integer({ min: -50, max: 100 }).map((k) => k / 100);
const S = (x: number) => String(x);
const ints = (min: number, max: number, lo = 1, hi = 20) => fc.array(fc.integer({ min, max }), { minLength: lo, maxLength: hi });

describe("旧ラボと同じ値（教科書の動く図の 9 つのモード）", () => {
  it("割合 chain（ratio_lab：cVals の total と back）", () => {
    fc.assert(
      fc.property(pct, pct, (r1, r2) => {
        const total = (1 + r1) * (1 + r2) - 1, back = 1 / (1 + r1) - 1;
        return close(num(callData("C-CHAIN-RATE-2", [S(r1), S(r2)])) as number, total) && close(num(callData("C-BACK-RATE", [S(r1)])) as number, back);
      }),
      SEED,
    );
  });
  it("割合 point（ratio_lab：pVals の pt と rel）", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 100 }), fc.integer({ min: 0, max: 100 }), (p1, p2) => {
        return close(num(callData("P-SUB", [S(p2), S(p1)])) as number, p2 - p1) && close(num(callData("C-RELATIVE-CHANGE", [S(p1), S(p2)])) as number, (p2 - p1) / p1);
      }),
      SEED,
    );
  });
  it("割合 base（ratio_lab：bVals。部分＝基準量×割合、基準量＝部分÷割合、割合＝部分÷基準量）", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 5000 }), fc.integer({ min: 1, max: 200 }), (base, ratePct) => {
        const rate = ratePct / 100, part = base * rate;
        return (
          close(num(callData("P-MUL", [S(base), S(rate)])) as number, part) &&
          close(num(callData("P-DIV", [S(part), S(rate)])) as number, part / rate) &&
          close(num(callData("P-DIV", [S(part), S(base)])) as number, part / base)
        );
      }),
      SEED,
    );
  });
  it("時系列 growth（ts_lab：gVals の g と a）", () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: -30, max: 50 }).map((k) => k / 100), { minLength: 1, maxLength: 4 }), (rs) => {
        const prod = rs.reduce((p, r) => p * (1 + r), 1), g = Math.pow(prod, 1 / rs.length) - 1, a = rs.reduce((s, r) => s + r, 0) / rs.length;
        return close(num(callData("C-GROWTH-GEOMETRIC", [rs.map(S)])) as number, g) && close(num(callData("C-MEAN", [rs.map(S)])) as number, a);
      }),
      SEED,
    );
  });
  it("代表値 means（center_lab：nVals の am・gm・hm）", () => {
    fc.assert(
      fc.property(fc.integer({ min: 1, max: 100 }), fc.integer({ min: 1, max: 100 }), (a, b) => {
        const xs = [S(a), S(b)];
        return (
          close(num(callData("C-MEAN", [xs])) as number, (a + b) / 2) &&
          close(num(callData("C-GEOMETRIC-MEAN", [xs])) as number, Math.sqrt(a * b)) &&
          close(num(callData("C-HARMONIC-MEAN", [xs])) as number, (2 * a * b) / (a + b))
        );
      }),
      SEED,
    );
  });
  it("代表値 mm（center_lab：mean・median・modes・quart・trim）", () => {
    // 旧ラボの式（center_lab.src.html の「計算」の節）
    const mean = (a: number[]) => a.reduce((s, x) => s + x, 0) / a.length;
    const median = (a: number[]) => {
      const s = [...a].sort((x, y) => x - y), n = s.length;
      return n % 2 ? s[(n - 1) / 2]! : (s[n / 2 - 1]! + s[n / 2]!) / 2;
    };
    const modes = (a: number[]) => {
      const c: Record<string, number> = {};
      a.forEach((x) => (c[x] = (c[x] || 0) + 1));
      const mx = Math.max(...Object.values(c));
      return mx < 2 ? [] : Object.keys(c).filter((k) => c[k] === mx).map(Number).sort((x, y) => x - y);
    };
    const quart = (a: number[]) => {
      const s = [...a].sort((x, y) => x - y), n = s.length, h = Math.floor(n / 2);
      return [median(s.slice(0, h)), median(s.slice(n - h))];
    };
    const trim = (a: number[], p: number) => {
      const s = [...a].sort((x, y) => x - y), k = Math.floor(s.length * p);
      return mean(s.slice(k, s.length - k));
    };
    fc.assert(
      fc.property(ints(0, 200, 2, 20), (v) => {
        const xs = v.map(S);
        const q = num(callData("C-QUARTILES-HALVES", [xs])) as number[];
        return (
          close(num(callData("C-MEAN", [xs])) as number, mean(v)) &&
          close(num(callData("C-MEDIAN", [xs])) as number, median(v)) &&
          sameList(num(callData("C-MODES-REPEATED", [xs])) as number[], modes(v)) &&
          close(q[0]!, quart(v)[0]!) &&
          close(q[2]!, quart(v)[1]!) &&
          close(num(callData("C-TRIMMED-MEAN", [xs, "0.1"])) as number, trim(v, 0.1))
        );
      }),
      SEED,
    );
  });
  it("分布 hist（dist_lab：classes の度数と、相対度数・累積相対度数）", () => {
    const classes = (v: number[], lo: number, w: number) => {
      const top = Math.max(...v), out: number[] = [];
      for (let a = lo; a <= top; a += w) out.push(v.filter((x) => x >= a && x < a + w).length);
      return out;
    };
    fc.assert(
      fc.property(ints(0, 120, 1, 30), fc.integer({ min: 0, max: 10 }), fc.integer({ min: 1, max: 25 }), (v, lo0, w) => {
        const lo = Math.min(lo0, ...v), xs = v.map(S), cnt = classes(v, lo, w), N = v.length;
        let cum = 0;
        return (
          sameList(num(callData("P-COUNT-BINS-LEFT-CLOSED", [xs, S(lo), S(w)])) as number[], cnt) &&
          sameList(num(callData("C-RELATIVE-FREQUENCIES", [cnt.map(S)])) as number[], cnt.map((c) => c / N)) &&
          sameList(num(callData("C-CUMULATIVE-RELATIVE-FREQUENCIES", [cnt.map(S)])) as number[], cnt.map((c) => (cum += c) / N))
        );
      }),
      SEED,
    );
  });
  it("尺度 likert（scale_lab：lmean と lmedian）", () => {
    const lmean = (c: number[], s: number[]) => c.reduce((t, k, i) => t + k * s[i]!, 0) / c.reduce((a, b) => a + b, 0);
    const lmedian = (c: number[]) => {
      const n = c.reduce((a, b) => a + b, 0);
      const at = (r: number) => {
        let cum = 0;
        for (let i = 0; i < 5; i++) {
          cum += c[i]!;
          if (cum >= r) return i;
        }
        return -1;
      };
      return [at(Math.floor((n + 1) / 2)), at(Math.ceil((n + 1) / 2))];
    };
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 0, max: 40 }), { minLength: 5, maxLength: 5 }), fc.integer({ min: 0, max: 10 }), fc.integer({ min: 0, max: 10 }), (c, s1, s5) => {
        fc.pre(c.some((k) => k > 0));
        const s = [s1 / 2, 2, 3, 4, 3 + s5 / 2];
        return (
          close(num(callData("C-WEIGHTED-MEAN", [s.map(S), c.map(S)])) as number, lmean(c, s)) &&
          sameList(num(callData("P-COUNTS-MEDIAN-POSITIONS", [c.map(S)])) as number[], lmedian(c))
        );
      }),
      SEED,
    );
  });
  it("尺度 unit（scale_lab：℃→K は ＋273.15、℃→℉ は ×9/5＋32。換算の数は使う側の定義で、計算は四則）", () => {
    fc.assert(
      fc.property(fc.integer({ min: -400, max: 400 }), (k10) => {
        const t = k10 / 10;
        const k = num(callData("P-ADD", [S(t), "273.15"])) as number;
        const f = num(callData("P-ADD", [String((k10 * 9) / 50), "32"])) as number;
        return close(k, t + 273.15) && close(f, (t * 9) / 5 + 32);
      }),
      SEED,
    );
  });
});

// 教材の本文でよく出る型（統計の側の数え、2026-12-11）：本文の Python の式と同じ値になること。
// 写した式：区間の数え sum(1 for x in xs if a <= x < b)、累積相対度数 sum(1 for x in xs if x < b) / len(xs)、
// 変化率 (後 − 前) * 100 / 前、指数 xs[i] * 100 / xs[0]。
describe("教材の本文でよく出る型と同じ値", () => {
  it("区間の数え・区間の割合・累積相対度数", () => {
    fc.assert(
      fc.property(ints(0, 120, 1, 30), fc.integer({ min: 0, max: 120 }), fc.integer({ min: 0, max: 60 }), (v, a, w) => {
        const b = a + w, xs = v.map(S), n = v.length;
        const cnt = v.filter((x) => a <= x && x < b).length, below = v.filter((x) => x < b).length;
        return (
          close(num(callData("P-COUNT-IN-RANGE-LEFT-CLOSED", [xs, S(a), S(b)])) as number, cnt) &&
          close(num(callData("C-SHARE-IN-RANGE-LEFT-CLOSED", [xs, S(a), S(b)])) as number, cnt / n) &&
          close(num(callData("C-SHARE-BELOW", [xs, S(b)])) as number, below / n)
        );
      }),
      SEED,
    );
  });
  it("変化率（×100 は掛け算で）と指数（最初の値に対する比 ×100）", () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: 1, max: 500 }), { minLength: 2, maxLength: 12 }), (v) => {
        const xs = v.map(S);
        const rc = callData("C-RELATIVE-CHANGE", [S(v[0]!), S(v[1]!)]);
        const pct = rc.ok ? num(call("P-MUL", [rc.value, core.exact(core.q("100"))])) : NaN;
        const idx = callData("C-RATIOS-TO-FIRST", [xs]);
        const idx100 = idx.ok ? (num(call("P-MUL-EACH", [idx.value, core.exact(core.q("100"))])) as number[]) : [];
        return close(pct as number, ((v[1]! - v[0]!) * 100) / v[0]!) && sameList(idx100, v.map((x) => (x * 100) / v[0]!));
      }),
      SEED,
    );
  });
});

// 並べた数の桁をそろえる表示（present.aligned）。想定する故障：桁がそろわない／ちょうど書ける数に印が付く／上限を超えて桁を増やす。
describe("並べた数の桁をそろえる", () => {
  it("いちばん細かい数に合わせ、末尾の 0 を残す", () => {
    const r = present.aligned(["27.6", "27.60", "3", "1.25"], 4);
    expect(r.digits).toBe(2);
    expect(r.shown.map((s) => s.text)).toEqual(["27.60", "27.60", "3.00", "1.25"]);
    expect(r.shown.every((s) => !s.approx)).toBe(true);
  });
  it("上限でちょうど書けない数は、上限の桁で丸めて印を付ける", () => {
    const r = present.aligned([core.div(core.q(1), core.q(3)), "0.5"], 3);
    expect(r.digits).toBe(3);
    expect(r.shown.map((s) => [s.text, s.approx])).toEqual([["0.333", true], ["0.500", false]]);
  });
  it("どの数でも同じ桁で書く（乱数）", () => {
    fc.assert(
      fc.property(fc.array(fc.integer({ min: -100000, max: 100000 }), { minLength: 1, maxLength: 8 }), fc.integer({ min: 0, max: 4 }), (ks, cap) => {
        const xs = ks.map((k) => String(k / 1000));
        const r = present.aligned(xs, cap);
        const dec = new Set(r.shown.map((s) => (s.text.split(".")[1] ?? "").length));
        return dec.size === 1 && [...dec][0] === r.digits && r.digits <= cap;
      }),
      SEED,
    );
  });
});
