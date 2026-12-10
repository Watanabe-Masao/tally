// Tally の骨格の形の決まり（正しさの確かめではない）。骨格は分野を問わないので、芯（tally-math など）も、確かめる側（assure）も、
// 使う側（engine・教材）も読まない。依存は一方向（芯 → 骨格の型）。外部のライブラリにも依存しない。
// 想定する故障：骨格に数学の都合が入り、数学でない実例（発注カレンダーなど）に使えなくなる。
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";
import { expect, it } from "vitest";

const SRC = join(__dirname, "..", "src");
const files = (d: string): string[] =>
  readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? files(join(d, f)) : f.endsWith(".ts") ? [join(d, f)] : []));

it("骨格は相対の import だけ（芯・assure・engine・外部のライブラリを読まない）", () => {
  for (const p of files(SRC))
    for (const m of readFileSync(p, "utf8").matchAll(/from\s+["']([^"']+)["']/g))
      expect(m[1], `${p} → ${m[1]}`).toMatch(/^\.\.?\//);
});
