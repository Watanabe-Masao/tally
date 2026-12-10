// Tally の骨格（分野を問わない）。芯（数学なら @math-lab/tally-math）はこの型に合わせて対応表を渡す。骨格は芯を知らない。
// 確かめの仕組みは持たない（Tally の外の Assure が確かめる）。
export * as contract from "./contract";
export * as ledger from "./ledger";
export * as promise from "./promise";
export * as gate from "./gate";
export * as trace from "./trace";
export const VERSION = "0.1.0";
