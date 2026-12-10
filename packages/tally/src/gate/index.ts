// 公開の関所（使う側の build が呼ぶ）。固定した版の約束の一覧と、Assure の証明の一覧を読み、目標の段に届かない約束を返す。
// 骨格は分野を問わない。目標の段は使う側が決める。
import type { PromiseList, ProofList, Stages } from "../promise";

export function gate(promises: PromiseList, proofs: ProofList, target: Stages, used?: readonly string[]): string[] {
  const problems: string[] = [];
  if (promises.core !== proofs.core || promises.version !== proofs.version)
    problems.push(`証明の一覧が別の芯・版のもの（約束 ${promises.core}@${promises.version}、証明 ${proofs.core}@${proofs.version}）`);
  const byId = new Map(proofs.proofs.map((p) => [p.id, p]));
  for (const p of promises.promises) {
    if (used && !used.includes(p.id)) continue;
    const proof = byId.get(p.id);
    if (!proof) problems.push(`${p.id}：証明が無い`);
    else if (proof.withdrawn) problems.push(`${p.id}：証明が取り下げられた`);
    else if (proof.promiseFingerprint !== p.fingerprint) problems.push(`${p.id}：証明が今の約束の文のものでない`);
    else
      for (const k of Object.keys(target) as (keyof Stages)[]) {
        const want = target[k];
        const have = proof.stages[k];
        if (want !== undefined && (have ?? 0) < want) problems.push(`${p.id}：${k} の段が ${have ?? 0}（目標 ${want}）`);
      }
  }
  return problems;
}
