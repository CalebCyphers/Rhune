const assert = require('node:assert/strict');

// Purpose: lock down dice parsing + the push-your-luck pool mechanic.
// Mostly pure logic (no Discord/PocketBase), so it stays fast; the random
// rolls are checked for bounded invariants rather than exact values.
const {
	parseDiceExpr,
	rollExpr,
	applyAdvDis,
	rollDie,
} = require('../../lib/dice');

function assertInRange(n, min, max, msg) {
	assert.ok(Number.isInteger(n), msg || `Expected integer, got ${n}`);
	assert.ok(n >= min && n <= max, msg || `Expected ${n} in [${min}, ${max}]`);
}

// ── Parsing (deterministic) ──────────────────────────────────
{
	const p = parseDiceExpr('d20');
	assert.deepStrictEqual(
		{ count: p.count, sides: p.sides, modifier: p.modifier, mode: p.mode, cleaned: p.cleaned },
		{ count: 1, sides: 20, modifier: 0, mode: null, cleaned: 'd20' },
	);
}

{
	const p = parseDiceExpr('2d6+1');
	assert.deepStrictEqual(
		{ count: p.count, sides: p.sides, modifier: p.modifier, mode: p.mode, cleaned: p.cleaned },
		{ count: 2, sides: 6, modifier: 1, mode: null, cleaned: '2d6+1' },
	);
}

{
	const p = parseDiceExpr('4d8-2 adv');
	assert.deepStrictEqual(
		{ count: p.count, sides: p.sides, modifier: p.modifier, mode: p.mode, cleaned: p.cleaned },
		{ count: 4, sides: 8, modifier: -2, mode: 'adv', cleaned: '4d8-2' },
	);
}

// ── Expression rolls (bounded) ───────────────────────────────
{
	const r = rollExpr('2d6+1');
	assert.equal(r.type, 'expr');
	assert.equal(r.sides, 6);
	assert.equal(r.count, 2);
	assert.equal(r.modifier, 1);
	assert.equal(r.mode, 'normal');
	assert.equal(r.rolls.length, 2);
	r.rolls.forEach(v => assertInRange(v, 1, 6));
	assertInRange(r.subtotal, 2, 12);
	assertInRange(r.total, 3, 13);
}

{
	const r = rollExpr('d20', 'adv');
	assert.equal(r.mode, 'adv');
	assert.equal(r.rolls.length, 2);
	assert.equal(r.kept.length, 1);
	r.rolls.forEach(v => assertInRange(v, 1, 20));
	assertInRange(r.total, 1, 20);
}

// ── applyAdvDis ──────────────────────────────────────────────
{
	// advantage drops the lowest
	const { kept, droppedIndex } = applyAdvDis([2, 5, 6], 'adv');
	assert.deepStrictEqual(kept, [5, 6]);
	assert.equal(droppedIndex, 0);
}
{
	// disadvantage drops the highest
	const { kept, droppedIndex } = applyAdvDis([2, 5, 6], 'dis');
	assert.deepStrictEqual(kept, [2, 5]);
	assert.equal(droppedIndex, 2);
}
{
	// normal keeps everything, drops nothing
	const { kept, droppedIndex } = applyAdvDis([2, 5, 6], 'normal');
	assert.deepStrictEqual(kept, [2, 5, 6]);
	assert.equal(droppedIndex, null);
}

// ── rollDie bounds ───────────────────────────────────────────
{
	for (let i = 0; i < 50; i++) assertInRange(rollDie(6), 1, 6);
	assert.throws(() => rollDie(0), /Invalid die sides/);
}
