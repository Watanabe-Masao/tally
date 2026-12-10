// 見せ方のエンジン（present）：計算エンジン（calc）の値を、決まりどおりに見せる（数の書き方。グラフの目盛り・軸の決まりはここに足していく）。
// 向きは片方だけ：present は calc を使い、calc は present を読まない（test/present-boundary.test.ts が止める）。
export * from "./number";
