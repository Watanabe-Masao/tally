// 木の演算 → Core の約束の id の対応表（骨格の CoreSpec の ops の元。使う側から Core に入る唯一の入口）。
// null はまだ Core に無い演算（数えて増やさない。0 になったら移し替えが終わり）。実装を結ぶのは Contract の評価を作るとき（設計の段 3）。
export const CORE_ID = "tally-math";
export const CORE_VERSION = "0.1.0";
export const OPS: Readonly<Record<string, string | null>> = {
  add: "core.plus",
  sub: "core.minus",
  mul: "core.times",
  div: "core.over",
  pow: "core.pow",
  sqrt: "core.sqrt",
  round: "core.roundHalfUp",
  sum: null,
  prod: null,
  neg: null,
  abs: null,
  int: null,
  fn: null,
};
