// Edit operations for the sheet's Edit view.
//
// Pure record -> patch helpers (no Discord, no PocketBase) so they stay
// unit-testable. Each returns { patch, message } on success or { error } on a
// validation failure. The handler layer owns fetching, ownership checks, and
// persistence.

const MIN_MAX_HP = 1;
const MAX_MAX_HP = 30;

function clamp(value, lo, hi) {
	return Math.max(lo, Math.min(hi, value));
}

// Adjust max HP by +/-1. Current HP is capped down if it exceeds the new max.
function adjustMaxHp(record, delta) {
	const currentMax = typeof record.hp_max === 'number' ? record.hp_max : 0;
	const newMax = clamp(currentMax + delta, MIN_MAX_HP, MAX_MAX_HP);
	if (newMax === currentMax) {
		return { error: `Max HP is already ${delta > 0 ? 'at the ceiling' : 'at the floor'} (${currentMax}).` };
	}
	const patch = { hp_max: newMax };
	if (typeof record.hp === 'number' && record.hp > newMax) {
		patch.hp = newMax;
	}
	return { patch, message: `Max HP: ${currentMax} -> ${newMax}` };
}

module.exports = {
	adjustMaxHp,
	MIN_MAX_HP,
	MAX_MAX_HP,
};
