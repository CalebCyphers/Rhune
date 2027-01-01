// Realm record shape — the single source of truth for field names, defaults,
// and validation. Mirrors RULES/03-homefront-keep/realm-sheet.md + realm-stats.md.
//
// One realm per guild: the whole network of holdings the players protect. The
// realm has four stats, a Surplus resource, three debilities, and a set of
// list-y sections (resources, fortifications, holdings, improvements,
// residents) that are fiction, not numbers.

const STAT_KEYS = ['Fortunes', 'Population', 'Prosperity', 'Defenses'];

const STAT_MIN = -1;
const STAT_MAX = 3;

// Fortunes starts at +1 (it resets there each season); the others start at +0.
const DEFAULT_STATS = { Fortunes: 1, Population: 0, Prosperity: 0, Defenses: 0 };

// Surplus is a resource, not a stat. Starts at 1; no upper limit.
const SURPLUS_DEFAULT = 1;

// The three realm debilities (one step up in scale from a PC's).
const DEBILITIES = ['diminished', 'lacking', 'malcontent'];

// The list-y sections. Each is an array of strings (or small objects for
// holdings/improvements), rendered on the sheet and edited in play.
const LIST_FIELDS = ['resources', 'fortifications', 'holdings', 'improvements', 'residents'];

// Which move rolls which stat — shown on the sheet and in /realm sheet.
const STAT_MOVES = {
	Fortunes: 'Seasons Change',
	Population: 'Muster · Pull Together',
	Prosperity: 'Trade & Barter',
	Defenses: 'Deploy',
};

function isPlainObject(v) {
	return v !== null && typeof v === 'object' && !Array.isArray(v);
}

/** Normalize a stats object: keep known keys, coerce to ints, clamp to range. */
function normalizeStats(raw) {
	if (!isPlainObject(raw)) return null;
	const out = {};
	for (const k of STAT_KEYS) {
		if (raw[k] === undefined || raw[k] === null) continue;
		const n = Number(raw[k]);
		if (Number.isFinite(n)) out[k] = clampStat(Math.trunc(n));
	}
	return out;
}

function clampStat(n) {
	const num = Number(n);
	if (!Number.isFinite(num)) return 0;
	return Math.max(STAT_MIN, Math.min(STAT_MAX, Math.trunc(num)));
}

/** True if the stats object uses exactly the four realm keys and every value is in range. */
function validateStats(raw) {
	if (!isPlainObject(raw)) return { ok: false, reason: 'stats must be an object' };
	const out = {};
	for (const k of STAT_KEYS) {
		if (!(k in raw) || raw[k] === null) return { ok: false, reason: `missing stat ${k}` };
		const n = Number(raw[k]);
		if (!Number.isFinite(n)) return { ok: false, reason: `${k} must be a number` };
		const t = Math.trunc(n);
		if (t < STAT_MIN || t > STAT_MAX) {
			return { ok: false, reason: `${k} must be ${STAT_MIN}..${STAT_MAX}` };
		}
		out[k] = t;
	}
	return { ok: true, value: out };
}

/** Surplus is a non-negative integer (no upper limit). */
function normalizeSurplus(raw) {
	const n = Number(raw);
	if (!Number.isFinite(n)) return SURPLUS_DEFAULT;
	return Math.max(0, Math.trunc(n));
}

/** Normalize a debility list: known names only, lowercase, deduped. */
function normalizeDebilities(raw) {
	if (!Array.isArray(raw)) return [];
	const out = [];
	for (const v of raw) {
		const d = String(v || '').toLowerCase();
		if (DEBILITIES.includes(d) && !out.includes(d)) out.push(d);
	}
	return out;
}

/** Normalize a list field: array of trimmed, non-empty strings, deduped. */
function normalizeList(raw) {
	if (!Array.isArray(raw)) return [];
	const out = [];
	for (const v of raw) {
		const s = String(v ?? '').trim();
		if (s && !out.includes(s)) out.push(s);
	}
	return out;
}

/** Build the PB payload for a new realm. */
function buildRealmPayload({
	guildId,
	name,
	stats = null,
	surplus = SURPLUS_DEFAULT,
	debilities = null,
	resources = null,
	fortifications = null,
	holdings = null,
	improvements = null,
	residents = null,
}) {
	const s = normalizeStats(stats);
	const payload = {
		guild_id: guildId,
		name,
		// A realm always has all four stats; fall back to a copy of the defaults.
		stats: s && Object.keys(s).length === STAT_KEYS.length ? s : { ...DEFAULT_STATS },
		surplus: normalizeSurplus(surplus),
		debilities: normalizeDebilities(debilities),
	};
	for (const f of LIST_FIELDS) {
		const src = { resources, fortifications, holdings, improvements, residents }[f];
		if (src !== null) payload[f] = normalizeList(src);
	}
	return payload;
}

module.exports = {
	STAT_KEYS,
	STAT_MIN,
	STAT_MAX,
	DEFAULT_STATS,
	SURPLUS_DEFAULT,
	DEBILITIES,
	LIST_FIELDS,
	STAT_MOVES,
	isPlainObject,
	clampStat,
	normalizeStats,
	validateStats,
	normalizeSurplus,
	normalizeDebilities,
	normalizeList,
	buildRealmPayload,
};
