const test = require('node:test');
const assert = require('node:assert/strict');

// Purpose: unit tests for lib/asset_views.js — the Assets list, the per-asset
// ability detail view, and the add-asset flow (type picker, category picker,
// and item lists).

const {
	buildAssetsView,
	buildAssetDetailView,
	buildAssetAddTypeView,
	buildAssetAddPickView,
	buildAssetRemoveView,
	buildAssetRemoveConfirmView,
} = require('../../lib/asset_views');

function makeRecord(overrides = {}) {
	return {
		id: 'c1',
		name: 'Ashen Vale',
		assets: [
			{ type: 'path', key: 'the-blademaster', name: 'The Blademaster', unlocked: [0, 2] },
			{ type: 'path', key: 'the-relentless', name: 'The Relentless', unlocked: [0] },
		],
		deed_assets: [],
		...overrides,
	};
}

test('buildAssetsView: one button per asset, plus the Back button', () => {
	const { embeds, components } = buildAssetsView(makeRecord());
	const buttons = components.flatMap(r => r.components);
	// 2 assets + Back.
	assert.equal(buttons.length, 3);
	assert.equal(buttons[0].data.custom_id, 'rhune:asset:c1:0');
	assert.equal(buttons[1].data.custom_id, 'rhune:asset:c1:1');
	assert.equal(buttons[2].data.custom_id, 'rhune:editdone:c1');

	// The list links each asset name out to the rules site.
	assert.match(embeds[0].data.description, /the-blademaster\.html/);
	assert.match(embeds[0].data.description, /The Relentless/);
});

test('buildAssetsView: empty sheet shows a placeholder and only Back', () => {
	const { embeds, components } = buildAssetsView(makeRecord({ assets: [], deed_assets: [] }));
	assert.equal(embeds[0].data.description, '_No assets yet._');
	const buttons = components.flatMap(r => r.components);
	assert.equal(buttons.length, 1);
	assert.equal(buttons[0].data.custom_id, 'rhune:editdone:c1');
});

test('buildAssetsView: deeds are listed after assets and get buttons', () => {
	const { components, embeds } = buildAssetsView(makeRecord({
		deed_assets: [{ type: 'deed', key: 'the-vanguard', name: 'The Vanguard', unlocked: [0] }],
	}));
	const buttons = components.flatMap(r => r.components);
	// 2 assets + 1 deed + Back.
	assert.equal(buttons.length, 4);
	assert.equal(buttons[2].data.custom_id, 'rhune:asset:c1:2');
	assert.equal(buttons[3].data.custom_id, 'rhune:editdone:c1');
	assert.match(embeds[0].data.description, /deeds\/the-vanguard\.html/);
});

test('buildAssetDetailView: shows all three abilities with the full text', () => {
	const { embeds, components } = buildAssetDetailView(makeRecord(), 0);
	const desc = embeds[0].data.description;
	const title = embeds[0].data.title;

	assert.match(title, /Blademaster/);
	// All three ability names appear.
	assert.match(desc, /STRIKE TRUE/);
	assert.match(desc, /CLOSE THE DISTANCE/);
	assert.match(desc, /OATHBOUND BLADE/);
	// Full text of at least one ability is present (not just the name).
	assert.match(desc, /unstoppable/);
	// Back-to-assets button only (removal lives under Edit now).
	assert.equal(components[0].components.length, 1);
	assert.equal(components[0].components[0].data.custom_id, 'rhune:assets:c1');
});

test('buildAssetDetailView: marks unlocked abilities, plain for locked', () => {
	const { embeds } = buildAssetDetailView(makeRecord(), 0);
	const desc = embeds[0].data.description;
	// unlocked [0,2]: first and third marked, second plain.
	assert.match(desc, /☑ STRIKE TRUE/);
	assert.match(desc, /☐ CLOSE THE DISTANCE/);
	assert.match(desc, /☑ OATHBOUND BLADE/);
});

test('buildAssetDetailView: unknown index degrades gracefully', () => {
	const { embeds, components } = buildAssetDetailView(makeRecord(), 99);
	assert.match(embeds[0].data.description, /no longer on this sheet/i);
	assert.equal(components[0].components[0].data.custom_id, 'rhune:assets:c1');
});

test('buildAssetDetailView: unknown catalog key still renders a view', () => {
	const rec = makeRecord({ assets: [{ type: 'path', key: 'not-a-real-key', name: 'Homebrew Thing', unlocked: [0] }] });
	const { embeds, components } = buildAssetDetailView(rec, 0);
	assert.match(embeds[0].data.title, /Homebrew Thing/);
	assert.match(embeds[0].data.description, /No ability text found/i);
	assert.equal(components[0].components[0].data.custom_id, 'rhune:assets:c1');
});

test('buildAssetAddTypeView: Paths, Companions, Deeds, and Back to sheet', () => {
	const { embeds, components } = buildAssetAddTypeView(makeRecord());
	assert.equal(embeds[0].data.title, 'Add an asset');
	const buttons = components.flatMap(r => r.components);
	assert.deepEqual(buttons.map(b => b.data.custom_id), [
		'rhune:assetadd:t:c1:path',
		'rhune:assetadd:t:c1:companion',
		'rhune:assetadd:t:c1:deed',
		'rhune:editassets:c1',
	]);
	assert.deepEqual(buttons.map(b => b.data.label), ['Paths', 'Companions', 'Deeds', 'Back to sheet']);
});

test('buildAssetAddPickView: path with no category shows the category picker', () => {
	const { embeds, components } = buildAssetAddPickView(makeRecord(), 'path');
	assert.equal(embeds[0].data.title, 'Paths');
	const buttons = components.flatMap(r => r.components);
	// One button per category + Back.
	const ids = buttons.map(b => b.data.custom_id);
	assert.equal(ids[ids.length - 1], 'rhune:assetadd:c1');
	assert.equal(buttons[buttons.length - 1].data.label, 'Back');
	// 'Social & Leadership' slugifies to 'social-and-leadership'.
	assert.ok(ids.includes('rhune:assetadd:c:c1:social-and-leadership'));
	assert.ok(ids.includes('rhune:assetadd:c:c1:combat'));
	// The description lists each category with its count.
	assert.match(embeds[0].data.description, /Combat \(15 paths\)/);
});

test('buildAssetAddPickView: a category lists its paths as site links', () => {
	const { embeds, components } = buildAssetAddPickView(makeRecord(), 'path', 'combat');
	assert.equal(embeds[0].data.title, 'Combat');
	const buttons = components.flatMap(r => r.components);
	assert.ok(buttons.some(b => b.data.custom_id === 'rhune:assetadd:do:c1:path:the-blademaster'));
	assert.ok(buttons.some(b => b.data.custom_id === 'rhune:assetadd:do:c1:path:the-brawler'));
	assert.equal(buttons[buttons.length - 1].data.custom_id, 'rhune:assetadd:t:c1:path');
	// Names link out to the rules site.
	assert.match(embeds[0].data.description, /assets\/paths\/the-blademaster\.html/);
});

test('buildAssetAddPickView: companion list', () => {
	const { embeds, components } = buildAssetAddPickView(makeRecord(), 'companion');
	assert.equal(embeds[0].data.title, 'Companions');
	const buttons = components.flatMap(r => r.components);
	// 9 companions + Back.
	assert.equal(buttons.length, 10);
	assert.ok(buttons.some(b => b.data.custom_id === 'rhune:assetadd:do:c1:companion:the-wisp'));
	assert.equal(buttons[buttons.length - 1].data.custom_id, 'rhune:assetadd:c1');
	assert.match(embeds[0].data.description, /assets\/companions\/the-wisp\.html/);
});

test('buildAssetAddPickView: deed list (16 deeds fit in 5 rows)', () => {
	const { embeds, components } = buildAssetAddPickView(makeRecord(), 'deed');
	assert.equal(embeds[0].data.title, 'Deeds');
	const buttons = components.flatMap(r => r.components);
	// 16 deeds + Back.
	assert.equal(buttons.length, 17);
	// Every row is within Discord's 5-button limit.
	for (const row of components) assert.ok(row.components.length <= 5);
	assert.ok(buttons.some(b => b.data.custom_id === 'rhune:assetadd:do:c1:deed:the-vanguard'));
	assert.equal(buttons[buttons.length - 1].data.custom_id, 'rhune:assetadd:c1');
	assert.match(embeds[0].data.description, /assets\/deeds\/the-vanguard\.html/);
});

test('buildAssetRemoveView: one button per asset, plus Back to the edit-assets menu', () => {
	const { embeds, components } = buildAssetRemoveView(makeRecord({
		deed_assets: [{ type: 'deed', key: 'the-vanguard', name: 'The Vanguard', unlocked: [0] }],
	}));
	assert.match(embeds[0].data.title, /Remove an asset/);
	const buttons = components.flatMap(r => r.components);
	// 2 assets + 1 deed + Back.
	assert.equal(buttons.length, 4);
	assert.equal(buttons[0].data.custom_id, 'rhune:assetrm:c1:0');
	assert.equal(buttons[2].data.custom_id, 'rhune:assetrm:c1:2');
	assert.equal(buttons[3].data.custom_id, 'rhune:editassets:c1');
	for (const b of buttons.slice(0, 3)) assert.equal(b.data.style, 4);
});

test('buildAssetRemoveConfirmView: Remove and Cancel, wired to the index', () => {
	const { embeds, components } = buildAssetRemoveConfirmView(makeRecord(), 1);
	assert.match(embeds[0].data.title, /Remove The Relentless\?/);
	const buttons = components[0].components;
	assert.equal(buttons[0].data.custom_id, 'rhune:assetrmdo:c1:1');
	assert.equal(buttons[0].data.label, 'Remove');
	assert.equal(buttons[1].data.custom_id, 'rhune:editassetrm:c1');
	assert.equal(buttons[1].data.label, 'Cancel');
});

test('buildAssetRemoveConfirmView: unknown index degrades to a Back button', () => {
	const { embeds, components } = buildAssetRemoveConfirmView(makeRecord(), 99);
	assert.match(embeds[0].data.description, /no longer on this sheet/i);
	assert.equal(components[0].components[0].data.custom_id, 'rhune:editassets:c1');
});
