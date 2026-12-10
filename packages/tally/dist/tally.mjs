// 生成物：packages/tally/src から scripts/bundle.mjs で作る。手で直さない（npm run bundle）
// \0rolldown/runtime.js
var __defProp = Object.defineProperty;
var __exportAll = (all, no_symbols) => {
	let target = {};
	for (var name in all) __defProp(target, name, {
		get: all[name],
		enumerable: true
	});
	if (!no_symbols) __defProp(target, Symbol.toStringTag, { value: "Module" });
	return target;
};
// packages/tally/src/contract/index.ts
var contract_exports = /* @__PURE__ */ __exportAll({ evaluate: () => evaluate });
/** 契約を評価する（まだ作っていない。作るまでは理由を付けて止める）。 */
function evaluate(_core, _c, _values, _sources) {
	throw new RangeError("Contract の評価はまだ作っていない（設計の段 3）");
}
// packages/tally/src/ledger/index.ts
var ledger_exports = /* @__PURE__ */ __exportAll({});
// packages/tally/src/promise/index.ts
var promise_exports = /* @__PURE__ */ __exportAll({});
// packages/tally/src/gate/index.ts
var gate_exports = /* @__PURE__ */ __exportAll({ gate: () => gate });
function gate(promises, proofs, target, used) {
	const problems = [];
	if (promises.core !== proofs.core || promises.version !== proofs.version) problems.push(`証明の一覧が別の芯・版のもの（約束 ${promises.core}@${promises.version}、証明 ${proofs.core}@${proofs.version}）`);
	const byId = new Map(proofs.proofs.map((p) => [p.id, p]));
	for (const p of promises.promises) {
		if (used && !used.includes(p.id)) continue;
		const proof = byId.get(p.id);
		if (!proof) problems.push(`${p.id}：証明が無い`);
		else if (proof.withdrawn) problems.push(`${p.id}：証明が取り下げられた`);
		else if (proof.promiseFingerprint !== p.fingerprint) problems.push(`${p.id}：証明が今の約束の文のものでない`);
		else for (const k of Object.keys(target)) {
			const want = target[k];
			const have = proof.stages[k];
			if (want !== void 0 && (have ?? 0) < want) problems.push(`${p.id}：${k} の段が ${have ?? 0}（目標 ${want}）`);
		}
	}
	return problems;
}
// packages/tally/src/trace/index.ts
var trace_exports = /* @__PURE__ */ __exportAll({});
// packages/tally/src/index.ts
const VERSION = "0.1.0";
export { VERSION, contract_exports as contract, gate_exports as gate, ledger_exports as ledger, promise_exports as promise, trace_exports as trace };
