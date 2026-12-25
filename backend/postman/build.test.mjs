import { test } from 'node:test';
import assert from 'node:assert/strict';
import { collection, coverage, expected, fillPath, item, operations, readContract, testScript } from './build.mjs';
import { steps } from './walk.mjs';

const openapi = {
	paths: {
		'/a': { get: { operationId: 'a.list' }, post: { operationId: 'a.create' } },
		'/a/{id}': { get: { operationId: 'a.get' }, parameters: [] }
	}
};
const addendum = {
	paths: {
		'/a/{id}': { get: { operationId: 'a.get', 'x-change': 'changed' } },
		'/b': { delete: { operationId: 'b.clear', 'x-change': 'new' } }
	}
};

test('the addendum adds new operations and replaces changed ones', () => {
	const ops = operations(openapi, addendum);
	assert.deepEqual([...ops.keys()].sort(), ['a.create', 'a.get', 'a.list', 'b.clear']);
	assert.deepEqual(ops.get('b.clear'), { id: 'b.clear', method: 'DELETE', path: '/b' });
	assert.deepEqual(ops.get('a.get'), { id: 'a.get', method: 'GET', path: '/a/{id}' });
});

test('coverage names operations never called and steps naming none', () => {
	const ops = operations(openapi, addendum);
	const got = coverage(ops, [{ op: 'a.list' }, { op: 'a.get' }, { op: 'a.list' }, { op: 'c.gone' }]);
	assert.deepEqual(got, { missing: ['a.create', 'b.clear'], unknown: ['c.gone'] });
});

test('a collection is refused for a step naming no operation, not for an operation never called', () => {
	const ops = operations(openapi, addendum);
	assert.equal(collection(ops, [{ op: 'a.list' }]).item.length, 1);
	assert.throws(() => collection(ops, [{ op: 'a.list' }, { op: 'x' }]), /naming no operation of the contract: x/);
});

test('paths are filled from the step, and a missing value is an error', () => {
	assert.equal(fillPath('/a/{id}/b/{other}', { id: '{{x}}', other: 'y' }), '/a/{{x}}/b/y');
	assert.throws(() => fillPath('/a/{id}', {}), /no value for \{id\}/);
});

test('a step expects 200 unless it says otherwise', () => {
	assert.deepEqual(expected({}), [200]);
	assert.deepEqual(expected({ expect: 204 }), [204]);
	assert.deepEqual(expected({ expect: [200, 409] }), [200, 409]);
});

test('a request sends its person’s session and its body', () => {
	const r = item({ op: 'a.create', as: 'head', body: { name: 'x' }, query: { scope: 'device' } }, { id: 'a.create', method: 'POST', path: '/a' }, 4);
	assert.equal(r.name, '005 a.create');
	assert.equal(r.request.url.raw, '{{baseUrl}}/a?scope=device');
	assert.deepEqual(
		r.request.header.find((h) => h.key === 'Cookie'),
		{ key: 'Cookie', value: 'session={{session_head}}' }
	);
	assert.deepEqual(JSON.parse(r.request.body.raw), { name: 'x' });
	assert.equal(r.protocolProfileBehavior.disableCookies, true);
	const visitor = item({ op: 'a.list', body: '{ "n": {{n}} }' }, { id: 'a.list', method: 'GET', path: '/a' }, 0);
	assert.equal(visitor.request.header.find((h) => h.key === 'Cookie'), undefined);
	assert.equal(visitor.request.body.raw, '{ "n": {{n}} }');
});

test('only a step that waits for SAM is sent again', () => {
	const once = testScript({ op: 'a.list' }).join('\n');
	assert.doesNotMatch(once, /setNextRequest/);
	const patient = testScript({ op: 'a.list', retry: true, tries: 5 }).join('\n');
	assert.match(patient, /setNextRequest\(pm\.info\.requestName\)/);
	assert.match(patient, /tries < 5/);
	assert.match(testScript({ op: 'a.list', until: 'json.length > 0' }).join('\n'), /json\.length > 0/);
});

test('a step keeps the session cookie and the values it saves', () => {
	const script = testScript({ op: 'auth.signInWithGoogle', session: 'admin', save: { id: 'json.user.id' } }).join('\n');
	assert.match(script, /"session_admin"/);
	assert.match(script, /pm\.collectionVariables\.set\("id"/);
	assert.match(script, /return json\.user\.id;/);
});

test('every step’s script parses', () => {
	for (const step of steps) {
		assert.doesNotThrow(() => new Function('pm', testScript(step).join('\n')), step.name ?? step.op);
	}
});

test('every step of the walk names an operation of the contract', () => {
	const ops = readContract();
	assert.deepEqual(coverage(ops, steps).unknown, []);
	assert.equal(collection(ops, steps).item.length, steps.length);
});
