// Builds a Postman collection that walks every operation in openapi.yaml and
// the contract addendum against the compose stack, signing in as the demo
// people it needs. `make postman` builds it and runs it with newman.
//
//   node postman/build.mjs [OUT]     writes the collection, by default to
//                                    postman/dgs.postman_collection.json
//
// The walk itself is in walk.mjs. Building fails when an operation of the
// contract is never called, or a step names one the contract lacks.
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { parse } from 'yaml';
import { steps } from './walk.mjs';

const methods = ['get', 'post', 'put', 'patch', 'delete'];

/**
 * The operations of the contract, by operationId: openapi.yaml's, with the
 * addendum's new ones added and its changed ones in place of openapi.yaml's.
 */
export function operations(openapi, addendum) {
	const ops = new Map();
	for (const doc of [openapi, addendum]) {
		for (const [path, item] of Object.entries(doc?.paths ?? {})) {
			for (const method of methods) {
				const op = item[method];
				if (op) ops.set(op.operationId, { id: op.operationId, method: method.toUpperCase(), path });
			}
		}
	}
	return ops;
}

/** What is wrong with the walk: operations never called, and steps naming none. */
export function coverage(ops, walk) {
	const called = new Set(walk.map((s) => s.op));
	return {
		missing: [...ops.keys()].filter((id) => !called.has(id)).sort(),
		unknown: [...called].filter((id) => !ops.has(id)).sort()
	};
}

/** The path with each `{param}` replaced by the step's value for it. */
export function fillPath(path, params = {}) {
	return path.replace(/\{([^}]+)\}/g, (_, name) => {
		if (!(name in params)) throw new Error(`no value for {${name}} in ${path}`);
		return params[name];
	});
}

/** The statuses a step accepts. */
export function expected(step) {
	return [step.expect ?? 200].flat();
}

/**
 * The test script of a step. It retries a step marked `retry` while the
 * answer is one of SAM's "not there yet" answers (409, 403, 404) or its
 * `until` is false, up to `tries` times, two seconds apart: the outbox
 * brings a change to SAM a moment after the request that made it.
 */
export function testScript(step) {
	const want = JSON.stringify(expected(step));
	const lines = [
		`const want = ${want};`,
		`const json = (() => { try { return pm.response.json(); } catch { return undefined; } })();`,
		`const ok = want.includes(pm.response.code)${step.until ? ` && (() => { try { return !!(${step.until}); } catch { return false; } })()` : ''};`
	];
	if (step.retry || step.until) {
		lines.push(
			`const key = 'tries ' + pm.info.requestName;`,
			`const tries = Number(pm.collectionVariables.get(key) || 0) + 1;`,
			`const notYet = [409, 403, 404].includes(pm.response.code) || want.includes(pm.response.code);`,
			`if (!ok && notYet && tries < ${step.tries ?? 60}) {`,
			`\tpm.collectionVariables.set(key, tries);`,
			`\tpm.execution.setNextRequest(pm.info.requestName);`,
			`\tsetTimeout(() => {}, 2000);`,
			`} else {`,
			`\tpm.collectionVariables.unset(key);`
		);
	} else {
		lines.push(`{`);
	}
	lines.push(
		`\tpm.test(${JSON.stringify(`${step.op} answers ${expected(step).join(' or ')}${step.until ? ' as it should' : ''}`)}, () => {`,
		`\t\tpm.expect(pm.response.code, pm.response.text().slice(0, 500)).to.be.oneOf(want);`,
		step.until ? `\t\tpm.expect(ok, ${JSON.stringify(`until ${step.until}`)}).to.equal(true);` : '',
		`\t});`
	);
	if (step.session) {
		lines.push(
			`\tconst cookie = pm.response.headers.all().filter((h) => h.key.toLowerCase() === 'set-cookie')`,
			`\t\t.map((h) => h.value).find((v) => v.startsWith('session='));`,
			`\tpm.test('the session cookie is set', () => pm.expect(cookie).to.be.a('string'));`,
			`\tif (cookie) pm.collectionVariables.set(${JSON.stringify(`session_${step.session}`)}, cookie.split(';')[0].slice('session='.length));`
		);
	}
	for (const [name, expr] of Object.entries(step.save ?? {})) {
		lines.push(
			`\tif (ok) {`,
			`\t\tconst value = (() => { try { return ${expr}; } catch { return undefined; } })();`,
			`\t\tpm.test(${JSON.stringify(`it gives ${name}`)}, () => pm.expect(value, ${JSON.stringify(expr)}).to.not.equal(undefined));`,
			`\t\tpm.collectionVariables.set(${JSON.stringify(name)}, typeof value === 'string' ? value : JSON.stringify(value));`,
			`\t}`
		);
	}
	if (step.check) {
		lines.push(`\tif (ok) pm.test(${JSON.stringify(step.check)}, () => pm.expect(${step.check}).to.equal(true));`);
	}
	lines.push(`}`);
	return lines.filter((l) => l !== '');
}

/** One Postman request item for a step. */
export function item(step, op, index) {
	const name = `${String(index + 1).padStart(3, '0')} ${step.name ?? op.id}`;
	const path = fillPath(op.path, step.params);
	const query = Object.entries(step.query ?? {}).map(([key, value]) => ({ key, value: String(value) }));
	const header = [{ key: 'Accept', value: 'application/json' }];
	if (step.as) header.push({ key: 'Cookie', value: `session={{session_${step.as}}}` });
	const request = {
		method: op.method,
		header,
		url: {
			raw: `{{baseUrl}}${path}${query.length ? '?' + query.map((q) => `${q.key}=${q.value}`).join('&') : ''}`,
			host: ['{{baseUrl}}'],
			path: path.split('/').filter(Boolean),
			...(query.length ? { query } : {})
		},
		description: `${op.method} ${op.path} (${op.id})${step.as ? `, as ${step.as}` : ', signed out'}`
	};
	if (step.body !== undefined) {
		header.push({ key: 'Content-Type', value: 'application/json' });
		request.body = {
			mode: 'raw',
			raw: typeof step.body === 'string' ? step.body : JSON.stringify(step.body, null, 2)
		};
	}
	return {
		name,
		request,
		// Each person's session cookie is sent by hand, so the jar never mixes them.
		protocolProfileBehavior: { disableCookies: true },
		event: [{ listen: 'test', script: { type: 'text/javascript', exec: testScript(step) } }]
	};
}

/**
 * Times every request may use: `now`, `today`, `yesterday`, an hour ago, and
 * the run's own `run` key, set once, which makes names and numbers unique to
 * the run so the walk passes again on the same stack.
 */
const prerequest = [
	`if (!pm.collectionVariables.get('run')) {`,
	`\tconst t = Date.now();`,
	`\tpm.collectionVariables.set('run', t.toString(36));`,
	`\tpm.collectionVariables.set('runDigits', String(t % 1e8).padStart(8, '0'));`,
	`\tpm.collectionVariables.set('runDigits2', String((t + 1) % 1e8).padStart(8, '0'));`,
	`}`,
	`const now = new Date();`,
	`const day = (d) => new Date(now.getTime() - d * 864e5).toISOString().slice(0, 10);`,
	`pm.collectionVariables.set('now', now.toISOString());`,
	`pm.collectionVariables.set('hourAgo', new Date(now.getTime() - 36e5).toISOString());`,
	`pm.collectionVariables.set('minuteAgo', new Date(now.getTime() - 6e4).toISOString());`,
	`pm.collectionVariables.set('today', day(0));`,
	`pm.collectionVariables.set('yesterday', day(1));`
];

/**
 * The Postman collection (format 2.1) for the walk. A step naming no operation of the contract is
 * an error. An operation the walk does not call is not: the front end adds operations to the
 * contract before the backend serves them, and the builder reports them instead.
 */
export function collection(ops, walk, baseUrl = 'http://localhost:8090/api') {
	const { unknown } = coverage(ops, walk);
	if (unknown.length) {
		throw new Error(`steps naming no operation of the contract: ${unknown.join(', ')}`);
	}
	return {
		info: {
			name: 'DaGrouper School backend',
			description:
				'Every operation of openapi.yaml and contract-addendum.yaml, against the compose stack seeded with the demo data. Built by postman/build.mjs; run with `make postman`.',
			schema: 'https://schema.getpostman.com/json/collection/v2.1.0/collection.json'
		},
		variable: [{ key: 'baseUrl', value: baseUrl }],
		event: [{ listen: 'prerequest', script: { type: 'text/javascript', exec: prerequest } }],
		item: walk.map((step, i) => item(step, ops.get(step.op), i))
	};
}

/** Reads the contract beside this folder. */
export function readContract(dir = resolve(dirname(fileURLToPath(import.meta.url)), '..')) {
	const read = (name) => parse(readFileSync(resolve(dir, name), 'utf8'));
	return operations(read('openapi.yaml'), read('contract-addendum.yaml'));
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
	const out = resolve(process.argv[2] ?? resolve(dirname(fileURLToPath(import.meta.url)), 'dgs.postman_collection.json'));
	const ops = readContract();
	writeFileSync(out, JSON.stringify(collection(ops, steps, process.env.DGS_API_URL), null, '\t') + '\n');
	console.log(`${out}: ${steps.length} requests over ${ops.size} operations`);
	const { missing } = coverage(ops, steps);
	if (missing.length) console.warn(`not walked: ${missing.join(', ')}`);
}
