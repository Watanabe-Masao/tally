# Tally

意味を持たない関数を、入力と出力に責任を持って計算するエンジン。設計の段の途中（0.1.0）。

- 設計と決まりの正本：[docs/design.md](docs/design.md)
- アプリは Tally に直接触れず、中間の層 [assure](https://github.com/Watanabe-Masao/assure) を通して使う（全体の図は assure の docs/design.md）。Tally は Assure を知らない。

## 層

| 層 | 役割 |
| --- | --- |
| 純粋関数 | 起点。関数 1 つずつが入力と出力に責任を持つ |
| 複合関数 | 純粋関数の組み合わせ。意味を持たないので使い回せる |

今の包み（`packages/tally`・`packages/tally-math`）は、この 2 層に分け直す前の形。違いは docs/design.md の「今の実装との違い」。

## 確かめる

```sh
npm ci
npm run check   # 型・形の決まり・約束の一覧・束が元と同じか
```

## ライセンス

MIT
