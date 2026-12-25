// Character record shape — the single source of truth for field names,
// defaults, and validation. Mirrors RULES/character-creation.md.
//
// The asset model replaced playbooks + traits. A hero is:
//   stats (fixed for life) + assets (the identity layer) + HP/XP + a little flavor.

const STAT_KEYS = ['STR', 'DEX', 'CON', 'INT', 'WIS', 'CHA'];

// The creation array, assigned across the six stats.
const STAT_ARRAY = [2, 1, 1, 0, 0, -1];
const STAT_MIN = -1;
const STAT_MAX = 3;

const HP_MAX_DEFAULT = 16;
const DAMAGE_DIE = 'd6';
const XP_DEFAULT = 0;

const INSTINCTS = [
	'Ambition', 'Compassion', 'Curiosity', 'Duty', 'Freedom', 'Glory',
	'Greed', 'Honor', 'Pride', 'Revenge', 'Tradition', 'Wanderlust',
];

const DEBILITIES = ['weakened', 'dazed', 'miserable'];

const ASSET_TYPES = ['path', 'companion', 'deed'];

const APPEARANCE_FIELDS = ['age', 'voice', 'build', 'bearing'];

// A playable hero starts with 2 Paths; the third asset (Path or Companion) is
// picked when the hero is finished. Deeds are earned in play, never picked.
const STARTING_PATHS = 2;

function isPlainObject(v) {
	return v !== null && typeof v === 'object' && !Array.isArray(v);
}

/** Normalize a stats object: keep known keys, coerce to ints. Returns null if not an object. */
function normalizeStats(raw) {
	if (!isPlainObject(raw)) return null;
	const out = {};
	for (const k of STAT_KEYS) {
		if (raw[k] === undefined || raw[k] === null) continue;
		const n = Number(raw[k]);
		if (Number.isFinite(n)) out[k] = Math.trunc(n);
	}
	return out;
}

/** True if the stats object uses exactly the six stat keys and every value is in range. */
function validateStats(raw) {
	const s = normalizeStats(raw);
	if (!s) return { ok: false, reason: 'stats must be an object' };
	const keys = Object.keys(s);
	if (keys.length !== STAT_KEYS.length) {
		return { ok: false, reason: `stats must set all six (${STAT_KEYS.join(', ')})` };
	}
	for (const k of STAT_KEYS) {
		if (!(k in s)) return { ok: false, reason: `missing stat ${k}` };
		if (s[k] < STAT_MIN || s[k] > STAT_MAX) {
			return { ok: false, reason: `${k} must be ${STAT_MIN}..${STAT_MAX}` };
		}
	}
	return { ok: true, value: s };
}

/** Normalize one asset reference. Keeps only known fields. */
function normalizeAsset(raw) {
	if (!isPlainObject(raw)) return null;
	const type = String(raw.type || '').toLowerCase();
	if (!ASSET_TYPES.includes(type)) return null;
	const key = raw.key ? String(raw.key) : null;
	if (!key) return null;
	const out = { type, key };
	if (raw.name) out.name = String(raw.name);
	return out;
}

/** Normalize an asset list; drops anything malformed. */
function normalizeAssets(raw) {
	if (!Array.isArray(raw)) return null;
	return raw.map(normalizeAsset).filter(Boolean);
}

/** Build the PB payload for a new character from the asset model. */
function buildCharacterPayload({
	guildId,
	ownerUserId,
	name,
	stats = null,
	hp = null,
	hpMax = HP_MAX_DEFAULT,
	xp = XP_DEFAULT,
	assets = null,
	deedAssets = null,
	instinct = null,
	appearance = null,
	bond = null,
	background = null,
	specialPossessions = null,
}) {
	const payload = {
		guild_id: guildId,
		owner_user_id: ownerUserId,
		name,
		xp: xp ?? XP_DEFAULT,
		hp_max: hpMax ?? HP_MAX_DEFAULT,
	};

	if (hp !== null && hp !== undefined) payload.hp = hp;
	const s = normalizeStats(stats);
	if (s) payload.stats = s;
	const a = normalizeAssets(assets);
	if (a) payload.assets = a;
	const d = normalizeAssets(deedAssets);
	if (d) payload.deed_assets = d;
	if (instinct !== null) payload.instinct = instinct;
	if (isPlainObject(appearance)) payload.appearance = appearance;
	if (bond !== null) payload.bond = bond;
	if (background !== null) payload.background = background;
	if (Array.isArray(specialPossessions)) payload.special_possessions = specialPossessions;

	return payload;
}

module.exports = {
	STAT_KEYS,
	STAT_ARRAY,
	STAT_MIN,
	STAT_MAX,
	HP_MAX_DEFAULT,
	DAMAGE_DIE,
	XP_DEFAULT,
	INSTINCTS,
	DEBILITIES,
	ASSET_TYPES,
	APPEARANCE_FIELDS,
	STARTING_PATHS,
	isPlainObject,
	normalizeStats,
	validateStats,
	normalizeAsset,
	normalizeAssets,
	buildCharacterPayload,
};
