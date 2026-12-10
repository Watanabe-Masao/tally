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
var contract_exports = /* @__PURE__ */ __exportAll({
	ContractError: () => ContractError,
	evaluate: () => evaluate,
	symbolsOf: () => symbolsOf
});
/** 契約の誤り・評価できない理由。どの契約のどこで止まったかを付ける。 */
var ContractError = class extends Error {
	contract;
	constructor(contract, message) {
		super(`${contract}：${message}`);
		this.contract = contract;
		this.name = "ContractError";
	}
};
const isObj = (x) => typeof x === "object" && x !== null && !Array.isArray(x);
/** 木に出てくる記号（重なりなし・出た順）。形の違う節は止める。 */
function symbolsOf(tree, id = "（木）") {
	const out = [];
	const walk = (n) => {
		if (!isObj(n)) throw new ContractError(id, "木の節は { num } か { sym } か { op, args }");
		if ("sym" in n) {
			if (typeof n.sym !== "string" || n.sym === "") throw new ContractError(id, "記号の名前が空");
			if (!out.includes(n.sym)) out.push(n.sym);
		} else if ("op" in n) {
			if (typeof n.op !== "string" || !Array.isArray(n.args)) throw new ContractError(id, "演算の節は op（名前）と args（並び）");
			n.args.forEach(walk);
		} else if (!("num" in n)) throw new ContractError(id, "木の節は { num } か { sym } か { op, args }");
	};
	walk(tree);
	return out;
}
/** 契約を評価する。values は記号 → データ（文字か文字の並び）、sources は記号 → 出どころ。 */
function evaluate(core, c, values, sources) {
	if (c.kind !== "calc") throw new ContractError(c.id, "主張の契約は評価しない（値を出さない）");
	const used = symbolsOf(c.tree, c.id);
	const specs = new Map(c.symbols.map((s) => [s.key, s]));
	if (specs.size !== c.symbols.length) throw new ContractError(c.id, "同じ記号の約束が 2 つある");
	for (const k of used) if (!specs.has(k)) throw new ContractError(c.id, `記号 ${k} の約束（意味と範囲）が無い`);
	for (const k of specs.keys()) if (!used.includes(k)) throw new ContractError(c.id, `記号 ${k} は木で使われていない`);
	const env = /* @__PURE__ */ new Map();
	for (const k of used) {
		if (!Object.hasOwn(values, k)) throw new ContractError(c.id, `記号 ${k} の値が無い`);
		if (!Object.hasOwn(sources, k)) throw new ContractError(c.id, `記号 ${k} の出どころが無い`);
		const v = core.fromData(values[k]);
		const d = specs.get(k).domain;
		if (d && !core.inDomain(v, d)) throw new ContractError(c.id, `記号 ${k} の値が範囲の外`);
		env.set(k, v);
	}
	const via = [];
	const ev = (n) => {
		if ("num" in n) {
			if (typeof n.num !== "string" && typeof n.num !== "number") throw new ContractError(c.id, "数の節は数か数の文字");
			return core.fromData(String(n.num));
		}
		if ("sym" in n) return env.get(n.sym);
		if (!Object.hasOwn(core.ops, n.op)) throw new ContractError(c.id, `演算 ${n.op} は芯 ${core.id} の対応表に無い`);
		const op = core.ops[n.op];
		if (op === null || op === void 0) throw new ContractError(c.id, `演算 ${n.op} はまだ芯 ${core.id} に無い`);
		const args = n.args.map(ev);
		let v;
		try {
			v = op.apply(args);
		} catch (e) {
			throw new ContractError(c.id, `${n.op}（${op.promise}）で止まった：${e instanceof Error ? e.message : String(e)}`);
		}
		if (!via.includes(op.promise)) via.push(op.promise);
		return v;
	};
	const value = ev(c.tree);
	const inputs = Object.fromEntries(used.map((k) => [k, sources[k]]));
	return {
		contract: c.id,
		version: c.version,
		value,
		via,
		inputs
	};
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
