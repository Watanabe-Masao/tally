/** 木の節。教材の式の木（knowledge-net の formulaNode）と同じ形。木の型の持ち主は Tally（使う側はこれに合わせる）。 */
export type TreeNode = {
    readonly num: number | string;
} | {
    readonly sym: string;
} | {
    readonly op: string;
    readonly args: readonly TreeNode[];
    readonly [k: string]: unknown;
} | CasesNode;
/**
 * 場合分け（定義が場合で分かれる量。例：分母が 0 のときは 0 と定める）。上から順に if を確かめ、最初に真になった then だけを計算する。
 * どれも真でなければ else。選ばれなかった枝は計算しない（0 で割る枝を先に計算して止まらない）。真偽の決め方は芯（CoreSpec.isTrue）。
 */
export type CasesNode = {
    readonly cases: readonly {
        readonly if: TreeNode;
        readonly then: TreeNode;
    }[];
    readonly else: TreeNode;
};
/** 記号の値の出どころ（外部レビュー T-04）：使う側のデータか、前の契約の評価の結果だけ。 */
export type Source = {
    readonly from: "data";
    readonly ref: string;
} | {
    readonly from: "result";
    readonly contract: string;
};
/** 数の範囲（上下の端と、端を含むか）。端は数を書いた文字（浮動小数を経ない）。 */
export type Range = {
    readonly min?: string;
    readonly max?: string;
    readonly minOpen?: boolean;
    readonly maxOpen?: boolean;
};
/**
 * 条件（2026-12-10、渡辺さん「言葉の定義と、その言葉が持つ状態や条件はセット」）。種類は統計の教材の製本 ③ の 3 つ：
 * - requirement（要件）：外れると、この契約の式が使えない（例：1 − 売変率 で割る式は 売変率 ＜ 1 が要る）→ 止める
 * - assumption（仮定）：この契約が置くモデルの前提。外れると結論が成り立たない → 止める
 * - guide（目安）：ふつうはこの中（例：値入率はふつう 0〜1）。外れても値は出し、知らせる（Evaluated.notices）
 * range があれば評価のときに確かめる。無ければ文で書くだけ（機械では確かめない条件）。
 * 「ふつうはこうする」を要件・仮定にしない。止める条件にしてよいのは、決める側（人・現実）がその状態を作れない、または式がその状態で使えないときだけ。
 */
export type Condition = {
    readonly kind: "requirement" | "assumption" | "guide";
    readonly text: string;
    readonly range?: Range;
};
/**
 * 起こり得る状態：決める側（人・現実）が作れる状態。ふつうでない状態（0・負・全部がそれ）ほど書く。
 * 書いた状態は、Assure がどれかのデータで確かめる（書くだけにしない）。
 */
export type State = {
    readonly id: string;
    readonly text: string;
};
/** 中身の区分（例：売変の 71〜74）。 */
export type Part = {
    readonly code: string;
    readonly meaning: string;
};
/**
 * 量の種類（quantity.ts）：単位の指数（unit）・どの範囲の量か（scope。例：コアの部門・店全体・仕入）・率か（ratio）。
 * 率は、同じ範囲の額の比（例：コアの売変 ÷ コアの粗売上）。範囲の違う額や率と組み合わせる所で止める。
 */
export type Quantity = {
    readonly unit?: Readonly<Record<string, number>>;
    readonly scope?: string;
    readonly ratio?: boolean;
};
/** 演算が量をどう変えるか（芯が演算ごとに宣言する）。 */
export type QuantityRule = "same" | "compare" | "mul" | "div" | "sqrt" | "square" | "keep" | "pure" | "sumOf" | "meanOf" | "varOf";
/** 言葉のセット：定義（意味）と、起こり得る状態・どこに付くか・中身の区分・条件。量の意味から来る条件はここ。芯には置かない。 */
type Word = {
    readonly meaning: string;
    /** 量の種類（書けば、値を計算する前に式の使い方を確かめる） */
    readonly quantity?: Quantity;
    readonly states?: readonly State[];
    readonly belongsTo?: string;
    readonly parts?: readonly Part[];
    readonly conditions?: readonly Condition[];
};
/** 記号の約束：記号の名前と、その言葉のセット。 */
export type SymbolSpec = Word & {
    readonly key: string;
};
/** 見せ方の指定（最後に見せる所。使う場所で上書きしてよい：外部レビュー A11）。中身は芯の見せ方が決める。 */
export type DisplaySpec = Readonly<Record<string, unknown>>;
/** 出典（意味の正しさの根拠）。 */
export type Citation = {
    readonly source: string;
    readonly locator: string;
};
/** 契約の量そのものも言葉のセットを持つ（意味・状態・条件。条件は結果の値に当てる）。 */
type Base = Word & {
    readonly id: string;
    readonly version: number;
    readonly tree: TreeNode;
    readonly symbols: readonly SymbolSpec[];
    readonly citations: readonly Citation[];
};
export type CalcContract = Base & {
    readonly kind: "calc";
    readonly display?: DisplaySpec;
};
export type ClaimContract = Base & {
    readonly kind: "claim";
};
export type Contract = CalcContract | ClaimContract;
/** 芯が骨格に渡すもの：木の演算 → 芯の約束の id と実装（対応表。使う側から芯に入る唯一の入口）、データの読み方、範囲の確かめ方。 */
export type CoreSpec<V> = {
    readonly id: string;
    readonly version: string;
    /** 演算の名前 → 芯の約束の id と実装。null は「まだ芯に無い演算」（評価すると理由を付けて止まる）。 */
    readonly ops: Readonly<Record<string, {
        readonly promise: string;
        readonly apply: (args: readonly V[]) => V;
        readonly quantity?: QuantityRule;
    } | null>>;
    /** 使う側のデータ（文字か、文字の並び）と木の中の数を、芯の値にする。読めない形は止める。 */
    readonly fromData: (data: DataValue) => V;
    /** 記号の範囲に入っているか（並びなら全部の要素）。 */
    readonly inDomain: (v: V, d: Range) => boolean;
    /** 場合分けの if の値を真偽にする（真偽にならない値は止める）。 */
    readonly isTrue: (v: V) => boolean;
};
/** 使う側が渡すデータ：数を書いた文字か、その並び（浮動小数を経ない。外部レビュー T-02）。 */
export type DataValue = string | readonly string[];
/** 評価の結果：値と、通った芯の約束（台帳と影響の追跡の鎖になる）。 */
export type Evaluated<V> = {
    readonly contract: string;
    readonly version: number;
    readonly value: V;
    readonly via: readonly string[];
    readonly inputs: Readonly<Record<string, Source>>;
    /** 量の種類（契約に書いた量か、木から求めた量。分からなければ無い） */
    readonly quantity?: Quantity;
    /** 目安を外れた知らせ（値は出した）。symbol が無いものは契約の結果の値の目安。 */
    readonly notices: readonly Notice[];
};
export type Notice = {
    readonly contract: string;
    readonly symbol?: string;
    readonly text: string;
};
export {};
