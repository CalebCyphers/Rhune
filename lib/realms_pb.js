const { runPb } = require('./pb');
const { escapeFilterValue } = require('./format');
const { buildRealmPayload } = require('./realm_schema');

const COLLECTION = process.env.PB_REALMS_COLLECTION || 'rhune_realms';

// One realm per guild. Every path is guild-scoped so a stray id can never leak
// across servers (the same single-shared-PocketBase discipline as characters).

async function createRealm({ guildId, name, stats = null, surplus = null, debilities = null, resources = null, fortifications = null, holdings = null, improvements = null, residents = null }) {
	return runPb(async pb => {
		const payload = buildRealmPayload({
			guildId, name, stats, surplus, debilities,
			resources, fortifications, holdings, improvements, residents,
		});
		return pb.collection(COLLECTION).create(payload);
	});
}

/** The realm for a guild, or null if none has been created yet. */
async function getRealmForGuild({ guildId }) {
	return runPb(async pb => {
		const filter = `guild_id = "${escapeFilterValue(guildId)}"`;
		const list = await pb.collection(COLLECTION).getList(1, 1, { sort: '-created', filter });
		return list.items.length ? list.items[0] : null;
	});
}

/** Fetch a realm by id, optionally enforced to a single guild (fail-closed). */
async function getRealmById({ id, guildId = null }) {
	const record = await runPb(pb => pb.collection(COLLECTION).getOne(id));
	if (guildId && record.guild_id !== guildId) return null;
	return record;
}

async function updateRealm({ id, patch, guildId = null }) {
	if (guildId) {
		const record = await getRealmById({ id, guildId });
		if (!record) return null;
	}
	return runPb(pb => pb.collection(COLLECTION).update(id, patch));
}

async function deleteRealm({ id, guildId = null }) {
	if (guildId) {
		const record = await getRealmById({ id, guildId });
		if (!record) return null;
	}
	return runPb(pb => pb.collection(COLLECTION).delete(id));
}

module.exports = {
	COLLECTION,
	createRealm,
	getRealmForGuild,
	getRealmById,
	updateRealm,
	deleteRealm,
};
