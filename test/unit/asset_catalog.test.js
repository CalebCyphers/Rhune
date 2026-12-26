const test = require('node:test');
const assert = require('node:assert/strict');

// Purpose: contract tests for the generated lib/asset_catalog.js. Guards the
// generator's output shape so a vault change that breaks parsing is caught here.

const catalog = require('../../lib/asset_catalog');

test('asset_catalog: counts match the vault (77 paths, 9 companions, 16 deeds)', () => {
	assert.equal(catalog.counts.paths, 77);
	assert.equal(catalog.counts.companions, 9);
	assert.equal(catalog.counts.deeds, 16);
});

test('asset_catalog.getAsset: returns a path with parsed abilities', () => {
	const a = catalog.getAsset('path', 'the-blademaster');
	assert.ok(a);
	assert.equal(a.name, 'The Blademaster');
	assert.equal(a.type, 'path');
	assert.equal(a.category, 'Combat');
	assert.ok(a.abilities.length >= 2);
	assert.equal(a.abilities[0].name, 'STRIKE TRUE');
});

test('asset_catalog.getAsset: returns null for an unknown key', () => {
	assert.equal(catalog.getAsset('path', 'no-such-asset'), null);
	assert.equal(catalog.getAsset('bogus', 'the-blademaster'), null);
});

test('asset_catalog.findAssetByName: resolves with or without "The"', () => {
	assert.equal(catalog.findAssetByName('The Blademaster')?.key, 'the-blademaster');
	assert.equal(catalog.findAssetByName('blademaster')?.key, 'the-blademaster');
	assert.equal(catalog.findAssetByName('  The Beast  ')?.key, 'the-beast');
});

test('asset_catalog.findAssetByName: returns null for junk', () => {
	assert.equal(catalog.findAssetByName('not a real asset'), null);
	assert.equal(catalog.findAssetByName(''), null);
});

test('asset_catalog.listAssets: returns arrays per type', () => {
	assert.equal(catalog.listAssets('path').length, 77);
	assert.equal(catalog.listAssets('companion').length, 9);
	assert.equal(catalog.listAssets('deed').length, 16);
	assert.deepEqual(catalog.listAssets('bogus'), []);
});
