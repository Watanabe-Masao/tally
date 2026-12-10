// 版と変更の記録（骨格）。使われる側は版・変更の記録・差の見本を出すところまで。台帳を作り直して比べるのは使う側。
export type Change = {
  readonly version: string;
  readonly date: string;
  /** 変わった約束・契約の id */
  readonly changed: readonly string[];
  /** 結果（出す値・文字列）が変わりうるか */
  readonly resultChanges: boolean;
  /** 何を・なぜ・どの入力で結果が変わるか */
  readonly note: string;
};
export type Changelog = { readonly subject: string; readonly changes: readonly Change[] };
