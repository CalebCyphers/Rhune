const test = require('node:test');
const assert = require('node:assert/strict');

// Purpose: contract tests for lib/realm_schema.js — the field contract for the
// realm record (mirrors RULES/03-homefront-keep/realm-sheet.md + realm-stats.md).

const schema = require('../../lib/realm_schema');

test('schema: the four realm stats, in order', () => {
	assert.deepEqual(schema.STAT_KEYS, ['Fortunes', 'Population', 'Prosperity', 'Defenses']);
});

test('schema: defaults — Fortunes +1, the rest +0, Surplus 1', () => {
	assert.deepEqual(schema.DEFAULT_STATS, { Fortunes: 1, Population: 0, Prosperity: 0, Defenses: 0 });
	assert.equal(schema.SURPLUS_DEFAULT, 1);
});

test('schema.validateStats: accepts a full, in-range spread', () => {
	const r = schema.validateStats({ Fortunes: 2, Population: 1, Prosperity: 1, Defenses: 0 });
	assert.equal(r.ok, true);
	assert.deepEqual(r.value, { Fortunes: 2, Population: 1, Prosperity: 1, Defenses: 0 });
});

test('schema.validateStats: rejects a missing stat', () => {
	const r = schema.validateStats({ Fortunes: 2, Population: 1, Prosperity: 1 });
	assert.equal(r.ok, false);
});

test('schema.validateStats: rejects out-of-range values', () => {
	assert.equal(schema.validateStats({ Fortunes: 4, Population: 1, Prosperity: 1, Defenses: 0 }).ok, false);
	assert.equal(schema.validateStats({ Fortunes: 2, Population: 1, Prosperity: 1, Defenses: -2 }).ok, false);
});

test('schema.normalizeStats: coerces numbers and drops unknowns', () => {
	const s = schema.normalizeStats({ Fortunes: '2', Population: 1.9, Bogus: 5 });
	assert.deepEqual(s, { Fortunes: 2, Population: 1 });
});

test('schema.clampStat: clamps to −1..+3 and coerces non-numbers to 0', () => {
	assert.equal(schema.clampStat(5), 3);
	assert.equal(schema.clampStat(-5), -1);
	assert.equal(schema.clampStat('2'), 2);
	assert.equal(schema.clampStat('nope'), 0);
	assert.equal(schema.clampStat(NaN), 0);
});

test('schema.normalizeSurplus: floors at 0, no upper limit', () => {
	assert.equal(schema.normalizeSurplus(3), 3);
	assert.equal(schema.normalizeSurplus(-2), 0);
	assert.equal(schema.normalizeSurplus('4'), 4);
	assert.equal(schema.normalizeSurplus(99), 99);
	assert.equal(schema.normalizeSurplus('nope'), 1);
});

test('schema.normalizeDebilities: keeps known names, lowercase, deduped', () => {
	assert.deepEqual(
		schema.normalizeDebilities(['Diminished', 'lacking', 'DIMINISHED', 'bogus']),
		['diminished', 'lacking'],
	);
	assert.deepEqual(schema.normalizeDebilities('nope'), []);
});

test('schema.normalizeList: trims, drops empties, dedupes', () => {
	assert.deepEqual(
		schema.normalizeList([' The mill ', '', 'The mill', 'A market']),
		['The mill', 'A market'],
	);
	assert.deepEqual(schema.normalizeList(null), []);
});

test('schema.buildRealmPayload: fills defaults for a bare create', () => {
	const p = schema.buildRealmPayload({ guildId: 'g1', name: 'Old Cinder' });
	assert.equal(p.guild_id, 'g1');
	assert.equal(p.name, 'Old Cinder');
	assert.deepEqual(p.stats, { Fortunes: 1, Population: 0, Prosperity: 0, Defenses: 0 });
	assert.equal(p.surplus, 1);
	assert.deepEqual(p.debilities, []);
});

test('schema.buildRealmPayload: keeps a full, valid stats object', () => {
	const p = schema.buildRealmPayload({
		guildId: 'g1', name: 'X',
		stats: { Fortunes: 3, Population: 2, Prosperity: 1, Defenses: 0 },
	});
	assert.deepEqual(p.stats, { Fortunes: 3, Population: 2, Prosperity: 1, Defenses: 0 });
});

test('schema.buildRealmPayload: falls back to defaults for a partial stats object', () => {
	const p = schema.buildRealmPayload({ guildId: 'g1', name: 'X', stats: { Fortunes: 3 } });
	assert.deepEqual(p.stats, { Fortunes: 1, Population: 0, Prosperity: 0, Defenses: 0 });
});

test('schema.buildRealmPayload: normalizes list fields when provided', () => {
	const p = schema.buildRealmPayload({
		guildId: 'g1', name: 'X',
		resources: ['Farming', ' Stone '],
		holdings: ['Old Cinder'],
	});
	assert.deepEqual(p.resources, ['Farming', 'Stone']);
	assert.deepEqual(p.holdings, ['Old Cinder']);
	// Untouched lists are omitted (PB keeps them empty).
	assert.equal('fortifications' in p, false);
});
