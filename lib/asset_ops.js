// Asset add/remove operations (pure). These turn a catalog lookup into a
// PocketBase patch and map a combined-list index back to the right bucket.
//
// The Assets view lists a hero's held assets (bucket `assets`) and then the
// earned deeds (bucket `deed_assets`) as one combined list (see combinedAssets
// in asset_views.js). Keeping that bookkeeping here lets the index.js handlers
// stay thin. No Discord, no PocketBase: plain data in, plain data out.

const { getAsset } = require('./asset_catalog');

// The PocketBase field that stores each asset type. Paths and companions share
// the `assets` bucket; deeds live in `deed_assets`.
const BUCKET_BY_TYPE = { path: 'assets', companion: 'assets', deed: 'deed_assets' };

/** The PocketBase bucket for an asset type, or null when the type is unknown. */
function bucketFor(type) {
	return BUCKET_BY_TYPE[type] || null;
}

/** A record's list in a bucket, or [] when the field is missing/malformed. */
function bucketList(record, bucket) {
	return Array.isArray(record && record[bucket]) ? record[bucket] : [];
}

/**
 * Build a fresh record entry for an asset from the catalog. Ability 0 is live
 * the moment the asset is taken, so `unlocked` starts as [0]. Returns null when
 * the catalog has no such asset.
 */
function assetEntryFromCatalog(type, key) {
	const cat = getAsset(type, key);
	if (!cat) return null;
	return { type: cat.type, key: cat.key, name: cat.name, unlocked: [0] };
}

/**
 * Plan adding an asset to a character. Returns one of:
 *   { status: 'unknown' }   — no such asset in the catalog
 *   { status: 'duplicate' } — the hero already holds this type + key
 *   { status: 'ok', patch } — a patch appending the entry to its bucket
 */
function planAddAsset(record, type, key) {
	const entry = assetEntryFromCatalog(type, key);
	if (!entry) return { status: 'unknown' };
	const bucket = bucketFor(entry.type);
	const existing = bucketList(record, bucket);
	const dup = existing.some(a => a && a.type === entry.type && a.key === entry.key);
	if (dup) return { status: 'duplicate' };
	return { status: 'ok', patch: { [bucket]: [...existing, entry] } };
}

/**
 * Plan removing the asset at a combined-list index (assets first, then deeds;
 * see combinedAssets in asset_views.js). Returns one of:
 *   { status: 'ok', patch } — a patch with that entry dropped
 *   { status: 'unknown' }   — the index is out of range
 */
function planRemoveAsset(record, combinedIndex) {
	const idx = Number(combinedIndex);
	if (!Number.isInteger(idx) || idx < 0) return { status: 'unknown' };

	const assets = bucketList(record, 'assets');
	if (idx < assets.length) {
		const next = assets.slice();
		next.splice(idx, 1);
		return { status: 'ok', patch: { assets: next } };
	}

	const deeds = bucketList(record, 'deed_assets');
	const deedIndex = idx - assets.length;
	if (deedIndex < deeds.length) {
		const next = deeds.slice();
		next.splice(deedIndex, 1);
		return { status: 'ok', patch: { deed_assets: next } };
	}

	return { status: 'unknown' };
}

module.exports = { assetEntryFromCatalog, planAddAsset, planRemoveAsset };
