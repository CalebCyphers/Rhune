const { chance } = require('./id');

/**
 * Roll a single die with N sides.
 * @param {number} sides
 */
function rollDie(sides) {
	if (!Number.isInteger(sides) || sides < 1) {
		throw new Error(`Invalid die sides: ${sides}`);
	}
	return chance.integer({ min: 1, max: sides });
}

// ---------------------------------------------------------------------------
// Generic dice expressions (d20, 2d6+1, 4d8-2, …)
// ---------------------------------------------------------------------------

/**
 * Parse a small dice expression.
 * Supports:
 * - NdM / dM
 * - optional +K / -K modifier
 * - optional trailing mode token: adv|dis
 *
 * Examples:
 * - d20
 * - 2d6+1
 * - 4d8-2 adv
 *
 * Notes:
 * - We intentionally do NOT support multiple die types (e.g. 2d6+1d4).
 */
function parseDiceExpr(expr) {
	const raw = String(expr || '').trim().toLowerCase();
	const normalized = raw.replace(/\s+/g, ' ').trim();

	const parts = normalized.split(' ');
	let mode = null;
	let core = normalized;
	if (parts.length > 1) {
		const last = parts[parts.length - 1];
		if (last === 'adv' || last === 'dis') {
			mode = last;
			core = parts.slice(0, -1).join(' ');
		}
		else {
			throw new Error(`Invalid dice expression: ${expr}`);
		}
	}

	const cleaned = core.replace(/\s+/g, '');
	const match = cleaned.match(/^(?<count>\d+)?d(?<sides>\d+)(?<mod>[+-]\d+)?$/);
	if (!match || !match.groups) {
		throw new Error('Invalid dice expression. Only a single die type is supported (e.g. 2d6+1).');
	}

	const count = match.groups.count ? Number.parseInt(match.groups.count, 10) : 1;
	const sides = Number.parseInt(match.groups.sides, 10);
	const modifier = match.groups.mod ? Number.parseInt(match.groups.mod, 10) : 0;

	if (!Number.isInteger(count) || count < 1 || count > 100) {
		throw new Error(`Invalid dice count: ${count}`);
	}

	return { raw: normalized, cleaned, count, sides, modifier, mode };
}

/**
 * Apply advantage/disadvantage to a set of rolls: roll an extra die and drop
 * the lowest (adv) or highest (dis). Returns the kept dice + dropped index.
 */
function applyAdvDis(rolls, mode) {
	if (!mode || mode === 'normal') {
		return { kept: rolls.slice(), droppedIndex: null };
	}
	if (mode !== 'adv' && mode !== 'dis') {
		throw new Error(`Invalid mode: ${mode}`);
	}

	const kept = rolls.slice();
	const dropValue = mode === 'adv' ? Math.min(...kept) : Math.max(...kept);
	const droppedIndex = kept.indexOf(dropValue);
	kept.splice(droppedIndex, 1);

	return { kept, droppedIndex };
}

function rollExpr(expr, modeOverride = null) {
	const parsed = parseDiceExpr(expr);
	const mode = modeOverride || parsed.mode || 'normal';

	const diceCount = mode !== 'normal' ? parsed.count + 1 : parsed.count;
	const rolls = Array.from({ length: diceCount }, () => rollDie(parsed.sides));

	const { kept, droppedIndex } = applyAdvDis(rolls, mode);

	const subtotal = kept.reduce((a, b) => a + b, 0);
	const total = subtotal + parsed.modifier;

	return {
		type: 'expr',
		expr: parsed.cleaned,
		raw: parsed.raw,
		mode,
		count: parsed.count,
		sides: parsed.sides,
		rolls,
		kept,
		droppedIndex,
		modifier: parsed.modifier,
		subtotal,
		total,
	};
}

module.exports = {
	rollDie,
	parseDiceExpr,
	rollExpr,
	applyAdvDis,
};
