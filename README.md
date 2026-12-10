# Tally

意味を持たない式を正しく計算し、数を見せる形に整えるエンジン。設計の段の途中（0.1.0）。

- 設計と決まりの正本：[docs/design.md](docs/design.md)
- 確かめる側は別のリポジトリ [assure](https://github.com/Watanabe-Masao/assure)。Tally は Assure を知らない。

## 中身

| 包み | 役割 |
| --- | --- |
| `packages/tally` | 骨格（分野を問わない）。契約・台帳・約束の型 |
| `packages/tally-math` | 数学の芯。Core（計算）・Present（見せ方）・約束の一覧 |

使う側は `packages/*/dist/*.mjs`（と `.d.mts`）を、版と sha256 を固定して取り込む。

## 確かめる

```sh
npm ci
npm run check   # 型・形の決まり・約束の一覧・束が元と同じか
```

## ライセンス

MIT
