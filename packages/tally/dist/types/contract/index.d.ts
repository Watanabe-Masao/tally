export * from "./types";
import type { Contract, CoreSpec, Evaluated, Source } from "./types";
/** 契約を評価する（まだ作っていない。作るまでは理由を付けて止める）。 */
export declare function evaluate<V>(_core: CoreSpec<V>, _c: Contract, _values: Readonly<Record<string, string>>, _sources: Readonly<Record<string, Source>>): Evaluated<V>;
