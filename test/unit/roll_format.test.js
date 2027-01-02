const test = require('node:test');
const assert = require('node:assert/strict');

// Purpose: lock down the roll embed's sum display. A plain multi-die roll (2d6,
// the core mechanic) shows the dice AND the sum, so a player can add their stat
// and read the band without counting. Adv/dis and single dice stay dice-only.

const { exprResultEmbed } = require('../../lib/format');

function desc(result) {
	return exprResultEmbed(result).data.description;
}

test('2d6 normal shows the dice line and the sum', () => {
	const d = desc({ type: 'expr', expr: '2d6', count: 2, sides: 6, mode: 'normal', rolls: [4, 5], kept: [4, 5], droppedIndex: null, modifier: 0, subtotal: 9, total: 9 });
	assert.match(d, /4 {2}5/);
	assert.match(d, /\*\*9\*\*/);
});

test('2d6+1 shows the sum then the modifier total', () => {
	const d = desc({ type: 'expr', expr: '2d6+1', count: 2, sides: 6, mode: 'normal', rolls: [3, 4], kept: [3, 4], droppedIndex: null, modifier: 1, subtotal: 7, total: 8 });
	assert.match(d, /\*\*7\*\*/);
	assert.match(d, /\+ 1 = \*\*8\*\*/);
});

test('a lone die shows no sum', () => {
	const d = desc({ type: 'expr', expr: 'd20', count: 1, sides: 20, mode: 'normal', rolls: [7], kept: [7], droppedIndex: null, modifier: 0, subtotal: 7, total: 7 });
	assert.doesNotMatch(d, /\*\*7\*\*/);
});

test('advantage shows no sum (the dropped die is struck through)', () => {
	const d = desc({ type: 'expr', expr: '2d6', count: 2, sides: 6, mode: 'adv', rolls: [2, 6], kept: [6], droppedIndex: 0, modifier: 0, subtotal: 6, total: 6 });
	assert.match(d, /~~2~~/);
	assert.doesNotMatch(d, /\*\*6\*\*/);
});
