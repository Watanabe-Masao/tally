// Tally の数学の芯：Core（意味を持たない式）と Present（数の見せ方）と、骨格に渡す対応表（木の演算 → Core の約束と実装）。
export * as core from "./core";
export * as present from "./present";
export { SPEC, OPS, CORE_ID, CORE_VERSION, type Datum } from "./spec";
export { CATALOG, call, callData, type Entry, type Node, type Called } from "./catalog";
