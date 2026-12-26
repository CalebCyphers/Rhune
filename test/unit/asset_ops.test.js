const test = require('node:test');
const assert = require('node:assert/strict');

// Purpose: unit tests for lib/asset_ops.js — the pure add/remove planners that
// turn a catalog lookup into a PocketBase patch and map a combined-list index
// (assets first, then deeds) back to the right bucket.

const { assetEntryFromCatalog, planAddAsset, planRemoveAsset } = require('../../lib/asset_ops');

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

test('assetEntryFromCatalog: known key yields an entry with unlocked [0]', () => {
	const entry = assetEntryFromCatalog('path', 'the-blademaster');
	assert.deepEqual(entry, {
		type: 'path',
		key: 'the-blademaster',
		name: 'The Blademaster',
		unlocked: [0],
	});
});

test('assetEntryFromCatalog: known deed key yields a deed entry', () => {
	const entry = assetEntryFromCatalog('deed', 'the-vanguard');
	assert.equal(entry.type, 'deed');
	assert.equal(entry.key, 'the-vanguard');
	assert.equal(entry.name, 'The Vanguard');
	assert.deepEqual(entry.unlocked, [0]);
});

test('assetEntryFromCatalog: unknown key yields null', () => {
	assert.equal(assetEntryFromCatalog('path', 'not-a-real-key'), null);
	assert.equal(assetEntryFromCatalog('bogus', 'the-blademaster'), null);
});

test('planAddAsset: a path appends to assets with unlocked [0]', () => {
	const plan = planAddAsset(makeRecord(), 'path', 'the-fox');
	assert.equal(plan.status, 'ok');
	assert.deepEqual(Object.keys(plan.patch), ['assets']);
	assert.equal(plan.patch.assets.length, 3);
	assert.deepEqual(plan.patch.assets[2], {
		type: 'path',
		key: 'the-fox',
		name: 'The Fox',
		unlocked: [0],
	});
	// The originals are preserved.
	assert.equal(plan.patch.assets[0].key, 'the-blademaster');
});

test('planAddAsset: a deed goes to deed_assets', () => {
	const plan = planAddAsset(makeRecord(), 'deed', 'the-vanguard');
	assert.equal(plan.status, 'ok');
	assert.deepEqual(Object.keys(plan.patch), ['deed_assets']);
	assert.equal(plan.patch.deed_assets.length, 1);
	assert.equal(plan.patch.deed_assets[0].type, 'deed');
	assert.equal(plan.patch.deed_assets[0].key, 'the-vanguard');
	assert.deepEqual(plan.patch.deed_assets[0].unlocked, [0]);
});

test('planAddAsset: a companion also goes to assets', () => {
	const plan = planAddAsset(makeRecord(), 'companion', 'the-wisp');
	assert.equal(plan.status, 'ok');
	assert.deepEqual(Object.keys(plan.patch), ['assets']);
	assert.equal(plan.patch.assets[2].type, 'companion');
});

test('planAddAsset: duplicate type + key is detected', () => {
	const plan = planAddAsset(makeRecord(), 'path', 'the-blademaster');
	assert.equal(plan.status, 'duplicate');
	assert.equal(plan.patch, undefined);
});

test('planAddAsset: duplicate check is scoped to the target bucket', () => {
	// A deed with the same key as a path we want to add does not block the path:
	// the two live in different buckets and the check is type-aware.
	const rec = makeRecord({
		assets: [],
		deed_assets: [{ type: 'deed', key: 'the-blademaster', name: 'The Blademaster', unlocked: [0] }],
	});
	const plan = planAddAsset(rec, 'path', 'the-blademaster');
	assert.equal(plan.status, 'ok');
	assert.deepEqual(Object.keys(plan.patch), ['assets']);
	assert.equal(plan.patch.assets.length, 1);
});

test('planAddAsset: unknown key reports unknown', () => {
	const plan = planAddAsset(makeRecord(), 'path', 'not-a-real-key');
	assert.equal(plan.status, 'unknown');
});

test('planAddAsset: handles a missing bucket as empty', () => {
	const plan = planAddAsset({ id: 'c1', name: 'Blank' }, 'path', 'the-fox');
	assert.equal(plan.status, 'ok');
	assert.equal(plan.patch.assets.length, 1);
});

test('planRemoveAsset: removes the right asset from assets by combined index', () => {
	const plan = planRemoveAsset(makeRecord(), 0);
	assert.equal(plan.status, 'ok');
	assert.deepEqual(Object.keys(plan.patch), ['assets']);
	assert.equal(plan.patch.assets.length, 1);
	assert.equal(plan.patch.assets[0].key, 'the-relentless');
});

test('planRemoveAsset: an index past the assets lands on the deeds', () => {
	// assets: 2 entries (indices 0,1); deeds start at index 2.
	const rec = makeRecord({
		deed_assets: [
			{ type: 'deed', key: 'the-vanguard', name: 'The Vanguard', unlocked: [0] },
			{ type: 'deed', key: 'the-returned', name: 'The Returned', unlocked: [0] },
		],
	});
	const plan = planRemoveAsset(rec, 3);
	assert.equal(plan.status, 'ok');
	assert.deepEqual(Object.keys(plan.patch), ['deed_assets']);
	assert.equal(plan.patch.deed_assets.length, 1);
	assert.equal(plan.patch.deed_assets[0].key, 'the-vanguard');
});

test('planRemoveAsset: out-of-range index reports unknown', () => {
	assert.equal(planRemoveAsset(makeRecord(), 99).status, 'unknown');
	assert.equal(planRemoveAsset(makeRecord(), -1).status, 'unknown');
	assert.equal(planRemoveAsset(makeRecord({ assets: [], deed_assets: [] }), 0).status, 'unknown');
});
