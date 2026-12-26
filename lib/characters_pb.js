const { runPb } = require('./pb');
const { escapeFilterValue } = require('./format');
const { buildCharacterPayload } = require('./character_schema');

const COLLECTION = process.env.PB_CHARACTERS_COLLECTION || 'rhune_characters';
const ACTIVE_COLLECTION = process.env.PB_ACTIVE_COLLECTION || 'rhune_user_active_character';

// Characters are scoped to a Discord server (guild). Every list/get path that
// resolves a shared record by id is guild-scoped so a stray id can never leak
// across servers (Option 1: single shared PocketBase, strict scoping).

// The character model is asset-shaped (playbooks + traits are gone). See
// lib/character_schema.js for the field contract.
async function createCharacter({ guildId, ownerUserId, name, stats = null, hp = null, hpMax = null, xp = 0, assets = null, deedAssets = null, instinct = null, appearance = null, bond = null, background = null, specialPossessions = null }) {
	return runPb(async pb => {
		const payload = buildCharacterPayload({
			guildId, ownerUserId, name, stats, hp, hpMax, xp,
			assets, deedAssets, instinct, appearance, bond, background, specialPossessions,
		});
		return pb.collection(COLLECTION).create(payload);
	});
}

async function listCharacters({ guildId, ownerUserId = null }) {
	return runPb(async pb => {
		const parts = [`guild_id = "${escapeFilterValue(guildId)}"`];
		if (ownerUserId) parts.push(`owner_user_id = "${escapeFilterValue(ownerUserId)}"`);
		const filter = parts.join(' && ');
		return pb.collection(COLLECTION).getFullList({
			sort: 'name',
			filter,
		});
	});
}

/**
 * Fetch a character by id, optionally enforced to a single guild (fail-closed).
 * Callers should pass the interaction's `guildId` so an id from another server
 * resolves to `null` rather than leaking the record.
 */
async function getCharacterById({ id, guildId = null }) {
	const record = await runPb(pb => pb.collection(COLLECTION).getOne(id));
	if (guildId && record.guild_id !== guildId) return null;
	return record;
}

async function findCharactersByName({ guildId, name }) {
	return runPb(async pb => {
		// Case-insensitive contains match. (PocketBase uses SQLite LIKE; this is usually case-insensitive for ASCII.)
		const filter = `guild_id = "${escapeFilterValue(guildId)}" && name ~ "${escapeFilterValue(name)}"`;
		return pb.collection(COLLECTION).getFullList({ sort: 'name', filter });
	});
}

async function deleteCharacter({ id, guildId = null }) {
	if (guildId) {
		const record = await getCharacterById({ id, guildId });
		if (!record) return null;
	}
	return runPb(pb => pb.collection(COLLECTION).delete(id));
}

async function renameCharacter({ id, newName, guildId = null }) {
	if (guildId) {
		const record = await getCharacterById({ id, guildId });
		if (!record) return null;
	}
	return runPb(pb => pb.collection(COLLECTION).update(id, { name: newName }));
}

// The mod-able numeric fields. load_current/load_max are gone: Preparation is a
// party-wide pool, not a per-character number.
const MOD_FIELDS = ['hp', 'hp_max', 'xp'];

async function updateCharacter({ id, patch, guildId = null }) {
	if (guildId) {
		const record = await getCharacterById({ id, guildId });
		if (!record) return null;
	}
	return runPb(pb => pb.collection(COLLECTION).update(id, patch));
}

async function setActiveCharacter({ guildId, userId, characterId }) {
	return runPb(async pb => {
		// Upsert behavior: try find existing mapping, else create.
		const filter = `guild_id = "${escapeFilterValue(guildId)}" && user_id = "${escapeFilterValue(userId)}"`;
		const list = await pb.collection(ACTIVE_COLLECTION).getList(1, 1, { filter });

		// Clearing active character: delete the mapping if it exists.
		if (!characterId) {
			if (list.items.length) {
				await pb.collection(ACTIVE_COLLECTION).delete(list.items[0].id);
			}
			return { cleared: true };
		}

		if (list.items.length) {
			return pb.collection(ACTIVE_COLLECTION).update(list.items[0].id, { character_id: characterId });
		}
		return pb.collection(ACTIVE_COLLECTION).create({ guild_id: guildId, user_id: userId, character_id: characterId });
	});
}

async function getActiveCharacterId({ guildId, userId }) {
	return runPb(async pb => {
		const filter = `guild_id = "${escapeFilterValue(guildId)}" && user_id = "${escapeFilterValue(userId)}"`;
		const list = await pb.collection(ACTIVE_COLLECTION).getList(1, 1, { filter });
		if (!list.items.length) return null;
		return list.items[0].character_id;
	});
}

module.exports = {
	COLLECTION,
	ACTIVE_COLLECTION,
	MOD_FIELDS,
	createCharacter,
	listCharacters,
	getCharacterById,
	findCharactersByName,
	deleteCharacter,
	renameCharacter,
	updateCharacter,
	setActiveCharacter,
	getActiveCharacterId,
};
