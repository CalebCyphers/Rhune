const test = require('node:test');
const assert = require('node:assert/strict');

// Purpose: unit tests for lib/edit_views.js after the B1f rework. The main edit
// view handles HP/XP/debilities and links to three secondaries (Stats, Assets,
// Max HP); Stats groups the six stats into the three debility pairs.

const {
	buildEditView,
	buildStatsEditView,
	buildMaxHpEditView,
	buildEditAssetsView,
} = require('../../lib/edit_views');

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

test('buildEditView: HP/XP/debility rows plus the Stats/Assets/Max HP/Done nav', () => {
	const { editEmbed, editComponents } = buildEditView(makeRecord());
	assert.match(editEmbed.data.title, /Editing: Ashen Vale/);
	assert.match(editEmbed.data.description, /HP:/);
	assert.match(editEmbed.data.description, /XP:/);
	// Weakened is marked, the other two are not.
	assert.match(editEmbed.data.description, /☑ Weakened/);
	assert.match(editEmbed.data.description, /☐ Dazed/);

	// Max HP no longer lives on the main view.
	const allIds = editComponents.flatMap(r => r.components.map(b => b.data.custom_id));
	assert.ok(!allIds.some(id => id.startsWith('rhune:editmaxhp:')));

	// The nav row carries the three secondaries plus Done.
	const nav = editComponents[editComponents.length - 1].components.map(b => b.data.custom_id);
	assert.deepEqual(nav, [
		'rhune:editstats:c1',
		'rhune:editassets:c1',
		'rhune:editmaxhpview:c1',
		'rhune:editdone:c1',
	]);
});

test('buildStatsEditView: three debility-paired rows, each stat with - and +', () => {
	const { embeds, components } = buildStatsEditView(makeRecord());
	const desc = embeds[0].data.description;
	// The marked debility's pair is bolded.
	assert.match(desc, /\*\*Weakened\*\* STR \+2 · DEX \+1/);
	assert.match(desc, /Dazed INT \+0 · WIS \+0/);
	assert.match(desc, /Miserable CON \+1 · CHA -1/);

	const ids = components.flatMap(r => r.components.map(b => b.data.custom_id));
	assert.deepEqual(ids, [
		'rhune:editstat:c1:STR:-', 'rhune:editstat:c1:STR:+',
		'rhune:editstat:c1:DEX:-', 'rhune:editstat:c1:DEX:+',
		'rhune:editstat:c1:INT:-', 'rhune:editstat:c1:INT:+',
		'rhune:editstat:c1:WIS:-', 'rhune:editstat:c1:WIS:+',
		'rhune:editstat:c1:CON:-', 'rhune:editstat:c1:CON:+',
		'rhune:editstat:c1:CHA:-', 'rhune:editstat:c1:CHA:+',
		'rhune:editback:c1',
	]);
});

test('buildMaxHpEditView: shows max HP and its own +/- with Back', () => {
	const { embeds, components } = buildMaxHpEditView(makeRecord());
	assert.match(embeds[0].data.title, /Max HP: Ashen Vale/);
	assert.match(embeds[0].data.description, /16/);
	const ids = components[0].components.map(b => b.data.custom_id);
	assert.deepEqual(ids, [
		'rhune:editmaxhp:c1:-',
		'rhune:editmaxhp:c1:+',
		'rhune:editback:c1',
	]);
});

test('buildEditAssetsView: lists assets as site links with Add/Remove/Back', () => {
	const { embeds, components } = buildEditAssetsView(makeRecord({
		deed_assets: [{ type: 'deed', key: 'the-vanguard', name: 'The Vanguard', unlocked: [0] }],
	}));
	const desc = embeds[0].data.description;
	assert.match(desc, /the-blademaster\.html/);
	assert.match(desc, /deeds\/the-vanguard\.html/);
	const ids = components[0].components.map(b => b.data.custom_id);
	assert.deepEqual(ids, [
		'rhune:assetadd:c1',
		'rhune:editassetrm:c1',
		'rhune:editback:c1',
	]);
});

test('buildEditAssetsView: empty sheet shows the placeholder', () => {
	const { embeds } = buildEditAssetsView(makeRecord({ assets: [], deed_assets: [] }));
	assert.equal(embeds[0].data.description, '_No assets yet._');
});
