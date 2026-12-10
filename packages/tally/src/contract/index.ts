// Tally Contract：使う側が書いた契約を、芯の対応表を通して評価する仕組み（骨格。評価はこれから：設計の段 3）。
export * from "./types";
import type { Contract, CoreSpec, Evaluated, Source } from "./types";

/** 契約を評価する（まだ作っていない。作るまでは理由を付けて止める）。 */
export function evaluate<V>(
  _core: CoreSpec<V>,
  _c: Contract,
  _values: Readonly<Record<string, string>>,
  _sources: Readonly<Record<string, Source>>,
): Evaluated<V> {
  throw new RangeError("Contract の評価はまだ作っていない（設計の段 3）");
}
