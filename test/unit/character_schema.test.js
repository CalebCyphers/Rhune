const test = require('node:test');
const assert = require('node:assert/strict');

// Purpose: contract tests for lib/character_schema.js — the field contract for
// the asset-shaped character record (playbooks + traits are gone).

const schema = require('../../lib/character_schema');

test('schema: STAT_ARRAY is the creation array +2/+1/+1/+0/+0/−1', () => {
	assert.deepEqual([...schema.STAT_ARRAY].sort((a, b) => b - a), [2, 1, 1, 0, 0, -1]);
});

test('schema.validateStats: accepts a full, in-range spread', () => {
	const r = schema.validateStats({ STR: 2, DEX: 1, CON: 1, INT: 0, WIS: 0, CHA: -1 });
	assert.equal(r.ok, true);
	assert.deepEqual(r.value, { STR: 2, DEX: 1, CON: 1, INT: 0, WIS: 0, CHA: -1 });
});

test('schema.validateStats: rejects a missing stat', () => {
	const r = schema.validateStats({ STR: 2, DEX: 1, CON: 1, INT: 0, WIS: 0 });
	assert.equal(r.ok, false);
});

test('schema.validateStats: rejects out-of-range values', () => {
	assert.equal(schema.validateStats({ STR: 4, DEX: 1, CON: 1, INT: 0, WIS: 0, CHA: -1 }).ok, false);
	assert.equal(schema.validateStats({ STR: 2, DEX: 1, CON: 1, INT: 0, WIS: 0, CHA: -2 }).ok, false);
});

test('schema.normalizeStats: coerces numbers and drops unknowns', () => {
	const s = schema.normalizeStats({ STR: '2', DEX: 1.9, BOGUS: 5 });
	assert.deepEqual(s, { STR: 2, DEX: 1 });
});

test('schema.normalizeAssets: keeps well-formed entries, drops the rest', () => {
	const a = schema.normalizeAssets([
		{ type: 'path', key: 'the-blademaster' },
		{ type: 'companion', key: 'the-beast', name: 'The Beast' },
		{ type: 'deed', key: 'the-bonded' },
		{ type: 'nope', key: 'x' },
		{ key: 'no-type' },
		null,
	]);
	assert.equal(a.length, 3);
	assert.deepEqual(a.map((x) => x.key), ['the-blademaster', 'the-beast', 'the-bonded']);
});

test('schema.normalizeUnlocked: defaults to [0] when absent or invalid', () => {
	assert.deepEqual(schema.normalizeUnlocked(undefined), [0]);
	assert.deepEqual(schema.normalizeUnlocked(null), [0]);
	assert.deepEqual(schema.normalizeUnlocked('nope'), [0]);
	assert.deepEqual(schema.normalizeUnlocked([]), [0]);
	assert.deepEqual(schema.normalizeUnlocked(['x', -1, 1.5]), [0]);
});

test('schema.normalizeUnlocked: dedupes, sorts, drops invalid, keeps 0', () => {
	assert.deepEqual(schema.normalizeUnlocked([2, 0, 2]), [0, 2]);
	assert.deepEqual(schema.normalizeUnlocked([2, 1, 0]), [0, 1, 2]);
	assert.deepEqual(schema.normalizeUnlocked(['1', 2]), [1, 2]);
});

test('schema.normalizeAsset: every held asset carries an unlocked list', () => {
	const a = schema.normalizeAsset({ type: 'path', key: 'the-blademaster' });
	assert.deepEqual(a.unlocked, [0]);
	const b = schema.normalizeAsset({ type: 'path', key: 'the-blademaster', unlocked: [0, 2] });
	assert.deepEqual(b.unlocked, [0, 2]);
});

test('schema: unlock state is per-character, joined to the catalog by key', () => {
	// Same asset, two heroes, different progress. The record holds indices only;
	// the shared catalog supplies the ability text.
	const p1 = schema.buildCharacterPayload({
		guildId: 'g1', ownerUserId: 'u1', name: 'Korina',
		assets: [{ type: 'path', key: 'the-blademaster', unlocked: [0] }],
	});
	const p2 = schema.buildCharacterPayload({
		guildId: 'g1', ownerUserId: 'u2', name: 'Vasil',
		assets: [{ type: 'path', key: 'the-blademaster', unlocked: [0, 2] }],
	});
	assert.deepEqual(p1.assets[0].unlocked, [0]);
	assert.deepEqual(p2.assets[0].unlocked, [0, 2]);
	assert.equal(p1.assets[0].key, p2.assets[0].key);
});

test('schema.buildCharacterPayload: sets defaults, omits nulls', () => {
	const p = schema.buildCharacterPayload({ guildId: 'g1', ownerUserId: 'u1', name: 'Korina' });
	assert.equal(p.guild_id, 'g1');
	assert.equal(p.owner_user_id, 'u1');
	assert.equal(p.name, 'Korina');
	assert.equal(p.xp, 0);
	assert.equal(p.hp_max, 16);
	assert.equal(p.hp, undefined);
	assert.equal(p.assets, undefined);
	assert.equal(p.instinct, undefined);
});

test('schema.DEFAULT_STATS: all six stats start at 0', () => {
	assert.deepEqual(schema.DEFAULT_STATS, { STR: 0, DEX: 0, CON: 0, INT: 0, WIS: 0, CHA: 0 });
	assert.deepEqual(Object.keys(schema.DEFAULT_STATS), schema.STAT_KEYS);
});

test('schema.buildCharacterPayload: stats are always all six (zeros by default)', () => {
	// Missing stats -> defaults.
	const blank = schema.buildCharacterPayload({ guildId: 'g1', ownerUserId: 'u1', name: 'Korina' });
	assert.deepEqual(blank.stats, { STR: 0, DEX: 0, CON: 0, INT: 0, WIS: 0, CHA: 0 });
	// Explicit null -> defaults.
	const nulled = schema.buildCharacterPayload({ guildId: 'g1', ownerUserId: 'u1', name: 'Korina', stats: null });
	assert.deepEqual(nulled.stats, { STR: 0, DEX: 0, CON: 0, INT: 0, WIS: 0, CHA: 0 });
	// Partial stats -> defaults (a sheet is always all six).
	const partial = schema.buildCharacterPayload({ guildId: 'g1', ownerUserId: 'u1', name: 'Korina', stats: { STR: 2 } });
	assert.deepEqual(partial.stats, { STR: 0, DEX: 0, CON: 0, INT: 0, WIS: 0, CHA: 0 });
	// The default is a copy: mutating the payload never touches DEFAULT_STATS.
	blank.stats.STR = 3;
	assert.equal(schema.DEFAULT_STATS.STR, 0);
});

test('schema.buildCharacterPayload: carries assets and flavor', () => {
	const p = schema.buildCharacterPayload({
		guildId: 'g1', ownerUserId: 'u1', name: 'Korina',
		stats: { STR: 2, DEX: 1, CON: 1, INT: 0, WIS: 0, CHA: -1 },
		assets: [{ type: 'path', key: 'the-blademaster' }],
		instinct: 'Duty',
		appearance: { age: 'in your prime' },
		bond: 'Keep the old mill standing',
	});
	assert.equal(p.assets.length, 1);
	assert.equal(p.instinct, 'Duty');
	assert.equal(p.appearance.age, 'in your prime');
	assert.equal(p.bond, 'Keep the old mill standing');
});

test('schema: constants match the rules', () => {
	assert.equal(schema.HP_MAX_DEFAULT, 16);
	assert.equal(schema.DAMAGE_DIE, 'd6');
	assert.equal(schema.STARTING_PATHS, 2);
	assert.ok(schema.DEBILITIES.includes('weakened'));
	assert.ok(schema.INSTINCTS.includes('Wanderlust'));
	assert.deepEqual(schema.STAT_KEYS, ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA']);
});
