// Unit tests for lib/edit_ops.js — the pure record -> patch logic behind the
// sheet Edit view (max HP).

const test = require('node:test');
const assert = require('node:assert/strict');

const editOps = require('../../lib/edit_ops');

function makeRecord(overrides = {}) {
	return {
		id: 'char1',
		name: 'Korina',
		hp: 20,
		hp_max: 20,
		xp: 0,
		...overrides,
	};
}

// --- adjustMaxHp ------------------------------------------------------------

test('adjustMaxHp raises max hp', () => {
	const r = editOps.adjustMaxHp(makeRecord(), 1);
	assert.equal(r.patch.hp_max, 21);
	assert.equal(r.patch.hp, undefined);
	assert.match(r.message, /20 -> 21/);
});

test('adjustMaxHp lowers max hp and caps current hp down', () => {
	const r = editOps.adjustMaxHp(makeRecord({ hp: 20, hp_max: 20 }), -1);
	assert.equal(r.patch.hp_max, 19);
	assert.equal(r.patch.hp, 19);
});

test('adjustMaxHp floors at the minimum', () => {
	const r = editOps.adjustMaxHp(makeRecord({ hp_max: 1 }), -1);
	assert.ok(r.error);
});

test('adjustMaxHp caps at the ceiling', () => {
	const r = editOps.adjustMaxHp(makeRecord({ hp_max: 30 }), 1);
	assert.ok(r.error);
});
