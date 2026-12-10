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
	evaluateAll: () => evaluateAll,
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
	const bad = () => new ContractError(id, "木の節は { num } か { sym } か { op, args } か { cases, else }");
	const walk = (n) => {
		if (!isObj(n)) throw bad();
		if ("sym" in n) {
			if (typeof n.sym !== "string" || n.sym === "") throw new ContractError(id, "記号の名前が空");
			if (!out.includes(n.sym)) out.push(n.sym);
		} else if ("op" in n) {
			if (typeof n.op !== "string" || !Array.isArray(n.args)) throw new ContractError(id, "演算の節は op（名前）と args（並び）");
			n.args.forEach(walk);
		} else if ("cases" in n) {
			if (!Array.isArray(n.cases) || n.cases.length === 0 || !("else" in n)) throw new ContractError(id, "場合分けの節は cases（1 つ以上）と else");
			for (const k of n.cases) {
				if (!isObj(k) || !("if" in k) || !("then" in k)) throw new ContractError(id, "場合分けの 1 つは { if, then }");
				walk(k.if);
				walk(k.then);
			}
			walk(n.else);
		} else if (!("num" in n)) throw bad();
	};
	walk(tree);
	return out;
}
/** 契約の形を確かめ、使う記号を返す（値を出す前に分かる誤りを止める）。 */
function check(c) {
	if (c.kind !== "calc") throw new ContractError(c.id, "主張の契約は評価しない（値を出さない）");
	const used = symbolsOf(c.tree, c.id);
	const keys = c.symbols.map((s) => s.key);
	if (new Set(keys).size !== keys.length) throw new ContractError(c.id, "同じ記号の約束が 2 つある");
	for (const k of used) if (!keys.includes(k)) throw new ContractError(c.id, `記号 ${k} の約束（意味と範囲）が無い`);
	for (const k of keys) if (!used.includes(k)) throw new ContractError(c.id, `記号 ${k} は木で使われていない`);
	return used;
}
/** 値のそろった記号で木を計算する。 */
const KIND = {
	requirement: "要件",
	assumption: "仮定",
	guide: "目安"
};
/** 条件を当てる：要件・仮定を外れたら止め、目安を外れたら知らせに足す（範囲の無い条件は文だけ）。 */
function apply(core, c, conds, v, symbol, notices) {
	for (const k of conds ?? []) {
		if (!k.range || core.inDomain(v, k.range)) continue;
		const where = symbol === void 0 ? "結果の値" : `記号 ${symbol} の値`;
		if (k.kind === "guide") notices.push({
			contract: c.id,
			...symbol === void 0 ? {} : { symbol },
			text: `${where}が目安「${k.text}」を外れた`
		});
		else throw new ContractError(c.id, `${where}が${KIND[k.kind]}「${k.text}」を外れた`);
	}
}
function run(core, c, used, env, sources) {
	const notices = [];
	for (const k of used) apply(core, c, c.symbols.find((s) => s.key === k).conditions, env.get(k), k, notices);
	const via = [];
	const ev = (n) => {
		if ("num" in n) {
			if (typeof n.num !== "string" && typeof n.num !== "number") throw new ContractError(c.id, "数の節は数か数の文字");
			return core.fromData(String(n.num));
		}
		if ("sym" in n) return env.get(n.sym);
		if ("cases" in n) {
			const cn = n;
			for (const k of cn.cases) {
				let t;
				try {
					t = core.isTrue(ev(k.if));
				} catch (e) {
					if (e instanceof ContractError) throw e;
					throw new ContractError(c.id, `場合分けの if を真偽にできない：${e instanceof Error ? e.message : String(e)}`);
				}
				if (t) return ev(k.then);
			}
			return ev(cn.else);
		}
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
	apply(core, c, c.conditions, value, void 0, notices);
	const inputs = Object.fromEntries(used.map((k) => [k, sources[k]]));
	return {
		contract: c.id,
		version: c.version,
		value,
		via,
		inputs,
		notices
	};
}
/** 契約を 1 つ評価する。values は記号 → データ（文字か文字の並び）、sources は記号 → 出どころ（ここではデータだけ）。 */
function evaluate(core, c, values, sources) {
	const used = check(c);
	const env = /* @__PURE__ */ new Map();
	for (const k of used) {
		if (!Object.hasOwn(values, k)) throw new ContractError(c.id, `記号 ${k} の値が無い`);
		if (!Object.hasOwn(sources, k)) throw new ContractError(c.id, `記号 ${k} の出どころが無い`);
		if (sources[k].from !== "data") throw new ContractError(c.id, `記号 ${k} は前の契約の結果：evaluateAll で評価する`);
		env.set(k, core.fromData(values[k]));
	}
	return run(core, c, used, env, sources);
}
/**
* 契約をつないで評価する。出どころが「前の契約の結果」の記号は、その契約を先に評価した値を受け取る。
* data は データの ref → データ。返すのは評価した順（前の契約が先）。輪・無い契約・無いデータ・同じ id の契約は止める。
*/
function evaluateAll(core, items, data) {
	const byId = /* @__PURE__ */ new Map();
	for (const it of items) {
		if (byId.has(it.contract.id)) throw new ContractError(it.contract.id, "同じ id の契約が 2 つある");
		byId.set(it.contract.id, it);
	}
	const done = /* @__PURE__ */ new Map();
	const order = [];
	const visiting = [];
	const visit = (id) => {
		const got = done.get(id);
		if (got) return got;
		if (visiting.includes(id)) throw new ContractError(id, `契約のつなぎが輪になっている：${[...visiting.slice(visiting.indexOf(id)), id].join(" → ")}`);
		const it = byId.get(id);
		const c = it.contract;
		const used = check(c);
		visiting.push(id);
		const env = /* @__PURE__ */ new Map();
		for (const k of used) {
			if (!Object.hasOwn(it.sources, k)) throw new ContractError(id, `記号 ${k} の出どころが無い`);
			const s = it.sources[k];
			if (s.from === "data") {
				if (!Object.hasOwn(data, s.ref)) throw new ContractError(id, `記号 ${k} のデータ ${s.ref} が無い`);
				env.set(k, core.fromData(data[s.ref]));
			} else {
				if (!byId.has(s.contract)) throw new ContractError(id, `記号 ${k} の出どころの契約 ${s.contract} が無い`);
				env.set(k, visit(s.contract).value);
			}
		}
		visiting.pop();
		const r = run(core, c, used, env, it.sources);
		done.set(id, r);
		order.push(r);
		return r;
	};
	for (const it of items) visit(it.contract.id);
	return order;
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
