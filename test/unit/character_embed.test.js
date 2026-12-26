const test = require('node:test');
const assert = require('node:assert/strict');

// Purpose: unit tests for lib/character_embed.js after the asset-model rewrite.
// The sheet must lead with assets (linked to the rules site), show all six
// stats signed, and carry the HP/XP/Debilities inline trio.
//
// lib/conditions_pb talks to PocketBase, so we stub it the same way the command
// tests do (see test/commands/char.command.test.js).

function stubRequire(id, exportsObj) {
	const resolved = require.resolve(id);
	const prev = require.cache[resolved];
	require.cache[resolved] = { id: resolved, filename: resolved, loaded: true, exports: exportsObj };
	return () => {
		if (prev) require.cache[resolved] = prev;
		else delete require.cache[resolved];
	};
}

function loadWithStubs() {
	const restores = [];
	restores.push(stubRequire('../../lib/conditions_pb', { listConditions: async () => [] }));
	delete require.cache[require.resolve('../../lib/character_embed')];
	const mod = require('../../lib/character_embed');
	return { mod, restoreAll: () => restores.reverse().forEach(fn => fn()) };
}

function makeRecord(overrides = {}) {
	return {
		id: 'c1',
		name: 'Ashen Vale',
		stats: { STR: 2, DEX: 1, CON: 1, INT: 0, WIS: 0, CHA: -1 },
		hp: 12,
		hp_max: 16,
		xp: 3,
		debilities: ['weakened'],
		assets: [
			{ type: 'path', key: 'the-blademaster', name: 'The Blademaster', unlocked: [0] },
		],
		deed_assets: [],
		...overrides,
	};
}

test('character_embed: leads with assets, links the name, shows stats and HP', async () => {
	const { mod, restoreAll } = loadWithStubs();
	try {
		const embed = await mod.renderCharacterSheetEmbed(makeRecord());
		const data = embed.data;

		assert.equal(data.title, 'Ashen Vale');

		const byName = Object.fromEntries((data.fields || []).map(f => [f.name, f.value]));

		// Assets field leads and the asset name is linked to the rules site.
		assert.ok(byName.Assets, 'expected an Assets field');
		assert.match(byName.Assets, /The Blademaster/);
		assert.match(byName.Assets, /https:\/\/rhune\.xyz\/assets\/paths\/the-blademaster\.html/);

		// The first field is Assets (the sheet leads with assets).
		assert.equal(data.fields[0].name, 'Assets');

		// Stats: three lines, paired by the debility that hits them. The marked
		// debility's pair is bolded.
		assert.equal(
			byName.Stats,
			'**Weakened** STR +2 · DEX +1\nDazed INT +0 · WIS +0\nMiserable CON +1 · CHA -1',
		);

		// Inline trio.
		assert.equal(byName.HP, '`12/16`');
		assert.equal(byName.XP, '`3`');
		assert.match(byName.Debilities, /weakened/);

		// Footer pointer.
		assert.match(data.footer.text, /Rules: rhune\.xyz/);
	}
	finally { restoreAll(); }
});

test('character_embed: empty assets show the placeholder, stats default to zeros', async () => {
	const { mod, restoreAll } = loadWithStubs();
	try {
		const embed = await mod.renderCharacterSheetEmbed(makeRecord({ assets: [], stats: null }));
		const byName = Object.fromEntries((embed.data.fields || []).map(f => [f.name, f.value]));

		assert.equal(byName.Assets, '_none yet_');
		assert.equal(
			byName.Stats,
			'**Weakened** STR +0 · DEX +0\nDazed INT +0 · WIS +0\nMiserable CON +0 · CHA +0',
		);
	}
	finally { restoreAll(); }
});

test('character_embed: deeds render in their own field when present', async () => {
	const { mod, restoreAll } = loadWithStubs();
	try {
		const embed = await mod.renderCharacterSheetEmbed(makeRecord({
			deed_assets: [{ type: 'deed', key: 'the-vanguard', name: 'The Vanguard', unlocked: [0] }],
		}));
		const byName = Object.fromEntries((embed.data.fields || []).map(f => [f.name, f.value]));

		assert.ok(byName.Deeds, 'expected a Deeds field');
		assert.match(byName.Deeds, /The Vanguard/);
		assert.match(byName.Deeds, /https:\/\/rhune\.xyz\/assets\/deeds\/the-vanguard\.html/);
	}
	finally { restoreAll(); }
});
