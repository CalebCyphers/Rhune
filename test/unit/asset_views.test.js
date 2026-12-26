const test = require('node:test');
const assert = require('node:assert/strict');

// Purpose: unit tests for lib/asset_views.js — the Assets list and the
// per-asset ability detail view (opened by an asset's button on the sheet).

const { buildAssetsView, buildAssetDetailView } = require('../../lib/asset_views');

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
	// 2 assets + 1 Back.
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
	// Back-to-assets button.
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
