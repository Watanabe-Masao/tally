// 約束の一覧（芯が版ごとに出す）と証明の一覧（Tally の外の Assure が出す）の型（骨格。分野を問わない）。
// Tally は証明を作らないし読まない。両方を読んで公開を止めるのは使う側の関所（src/gate）。

/** 芯の約束 1 つ：何を約束するか（数学の定義・性質・実装の性質と、定義域・精度）。fingerprint は約束の文から作る。 */
export type PromiseEntry = {
  readonly id: string;
  readonly version: number;
  readonly definition: string;
  readonly convention?: string;
  readonly domain: string;
  readonly accuracy: string;
  readonly citations?: readonly { readonly source: string; readonly locator: string }[];
  readonly fingerprint: string;
};
export type PromiseList = { readonly core: string; readonly version: string; readonly promises: readonly PromiseEntry[] };

/** 保証の物差し（3 本）。段は 0〜4。 */
export type Stages = {
  /** 実装＝定義の文（算術・境目・丸め） */
  readonly implementation: number;
  /** 定義の文＝その名前が指す量（一次資料・定義どおりの道具） */
  readonly definition: number;
  /** 契約の木＝問題が求める量（公の答え）。芯の約束には無いことがある */
  readonly contract?: number;
};
export type Proof = { readonly id: string; readonly promiseFingerprint: string; readonly stages: Stages; readonly date: string; readonly withdrawn?: boolean };
export type ProofList = { readonly core: string; readonly version: string; readonly proofs: readonly Proof[] };
