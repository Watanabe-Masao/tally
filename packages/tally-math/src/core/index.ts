// Tally Core：意味を持たない式（数学のエンジン）。教材・画面・図に出す数は、足し算も含めてここを通す（stats2-course の計算エンジンの決まり。2026-12-10）。
// 見せ方（何桁で・どう書くか・グラフの目盛り）はここに置かない：src/present（見せ方のエンジン）。四捨五入という数学の操作だけを roundHalfUp で持つ。
// 正しさは test/calc-*.test.ts が守る：独立な見本（scripts/calc_oracle.py。Python の Fraction と Decimal で、この実装とは別に求めた値）と
// ちょうど一致すること、四則の決まり（交換・結合・分配）と統計量の性質、丸めの境目。
export * from "./rational";
export { exact, approx, root, sqrt, iroot, truncateAt, realToNumber, compareToRational, mulV, divV, addV, subV, toInterval, type Value } from "./real";
export * from "./stats";
export { roundHalfUp, type RoundedValue } from "./round";
