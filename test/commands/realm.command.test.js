const test = require('node:test');
const assert = require('node:assert/strict');

// Purpose: command-level tests for commands/realm.js.
// Simulates Discord interactions and stubs the lib modules, verifying:
//  - guild-only guard
//  - GM gating on every mutation
//  - create guards against a second realm
//  - debility + list add/remove behavior
//  - correct ephemeral reply style

const { makeInteraction, responseOf, assertEphemeralAck } = require('../helpers');

function makeStubs(overrides = {}) {
	const calls = {
		createRealm: [],
		getRealmForGuild: [],
		updateRealm: [],
		deleteRealm: [],
		renderRealmSheetEmbed: [],
		isGuildOwner: [],
	};

	const stubs = {
		calls,
		realms_pb: {
			createRealm: async (args) => { calls.createRealm.push(args); return overrides.createRealm?.(args) ?? { id: 'r1', guild_id: 'guild1', name: args.name, stats: { Fortunes: 1, Population: 0, Prosperity: 0, Defenses: 0 }, surplus: 1, debilities: [] }; },
			getRealmForGuild: async (args) => { calls.getRealmForGuild.push(args); return overrides.getRealmForGuild?.(args) ?? null; },
			updateRealm: async (args) => { calls.updateRealm.push(args); return overrides.updateRealm?.(args) ?? { id: args.id, guild_id: 'guild1', name: 'Realm', stats: { Fortunes: 1, Population: 0, Prosperity: 0, Defenses: 0 }, surplus: 1, debilities: [], ...args.patch }; },
			deleteRealm: async (args) => { calls.deleteRealm.push(args); return overrides.deleteRealm?.(args) ?? true; },
		},
		realm_embed: {
			renderRealmSheetEmbed: async (record) => { calls.renderRealmSheetEmbed.push(record); return { title: `realm:${record.name}` }; },
		},
		gm: {
			isGuildOwner: async (interaction, userId) => { calls.isGuildOwner.push({ guildId: interaction.guildId, userId }); return overrides.isGuildOwner?.(interaction, userId) ?? false; },
		},
	};

	return stubs;
}

function stubRequire(id, exportsObj) {
	const resolved = require.resolve(id);
	const prev = require.cache[resolved];
	require.cache[resolved] = { id: resolved, filename: resolved, loaded: true, exports: exportsObj };
	return () => {
		if (prev) require.cache[resolved] = prev;
		else delete require.cache[resolved];
	};
}

function loadRealmCommandWithStubs(stubs) {
	const restores = [];
	restores.push(stubRequire('../../lib/realms_pb', stubs.realms_pb));
	restores.push(stubRequire('../../lib/realm_embed', stubs.realm_embed));
	restores.push(stubRequire('../../lib/gm', stubs.gm));

	delete require.cache[require.resolve('../../commands/realm')];
	const mod = require('../../commands/realm');
	return { realmCmd: mod, restoreAll: () => restores.reverse().forEach(fn => fn()) };
}

test('realm: blocks outside guild', async () => {
	const stubs = makeStubs();
	const { realmCmd, restoreAll } = loadRealmCommandWithStubs(stubs);
	try {
		const { interaction, calls } = makeInteraction({ guildId: null, subcommand: 'sheet' });
		await realmCmd.execute(interaction);
		assertEphemeralAck(calls);
		assert.match(responseOf(calls).content, /only works inside a server/i);
	}
	finally { restoreAll(); }
});

test('realm create: non-GM is blocked', async () => {
	const stubs = makeStubs({ isGuildOwner: () => false });
	const { realmCmd, restoreAll } = loadRealmCommandWithStubs(stubs);
	try {
		const { interaction, calls } = makeInteraction({ subcommand: 'create', options: { name: 'Old Cinder' } });
		await realmCmd.execute(interaction);
		assertEphemeralAck(calls);
		assert.match(responseOf(calls).content, /only the guild owner/i);
		assert.equal(stubs.calls.createRealm.length, 0);
	}
	finally { restoreAll(); }
});

test('realm create: GM creates the realm', async () => {
	const stubs = makeStubs({ isGuildOwner: () => true });
	const { realmCmd, restoreAll } = loadRealmCommandWithStubs(stubs);
	try {
		const { interaction, calls } = makeInteraction({ subcommand: 'create', options: { name: 'Old Cinder' } });
		await realmCmd.execute(interaction);
		assert.equal(stubs.calls.createRealm.length, 1);
		assert.deepEqual(stubs.calls.createRealm[0], { guildId: 'guild1', name: 'Old Cinder' });
		assertEphemeralAck(calls);
	}
	finally { restoreAll(); }
});

test('realm create: refuses when a realm already exists', async () => {
	const stubs = makeStubs({ isGuildOwner: () => true, getRealmForGuild: () => ({ id: 'r1', name: 'Old Cinder' }) });
	const { realmCmd, restoreAll } = loadRealmCommandWithStubs(stubs);
	try {
		const { interaction, calls } = makeInteraction({ subcommand: 'create', options: { name: 'New' } });
		await realmCmd.execute(interaction);
		assert.equal(stubs.calls.createRealm.length, 0);
		assert.match(responseOf(calls).content, /already has a realm/i);
	}
	finally { restoreAll(); }
});

test('realm sheet: no realm yet -> friendly message', async () => {
	const stubs = makeStubs({ getRealmForGuild: () => null });
	const { realmCmd, restoreAll } = loadRealmCommandWithStubs(stubs);
	try {
		const { interaction, calls } = makeInteraction({ subcommand: 'sheet' });
		await realmCmd.execute(interaction);
		assertEphemeralAck(calls);
		assert.match(responseOf(calls).content, /no realm yet/i);
	}
	finally { restoreAll(); }
});

test('realm mod: non-GM is blocked', async () => {
	const stubs = makeStubs({ isGuildOwner: () => false, getRealmForGuild: () => ({ id: 'r1', name: 'R', stats: { Fortunes: 1, Population: 0, Prosperity: 0, Defenses: 0 }, surplus: 1 }) });
	const { realmCmd, restoreAll } = loadRealmCommandWithStubs(stubs);
	try {
		const { interaction, calls } = makeInteraction({ subcommand: 'mod', options: { fortunes: 1 } });
		await realmCmd.execute(interaction);
		assert.match(responseOf(calls).content, /only the guild owner/i);
		assert.equal(stubs.calls.updateRealm.length, 0);
	}
	finally { restoreAll(); }
});

test('realm mod: GM applies a stat delta and clamps', async () => {
	const stubs = makeStubs({
		isGuildOwner: () => true,
		getRealmForGuild: () => ({ id: 'r1', name: 'R', stats: { Fortunes: 3, Population: 0, Prosperity: 0, Defenses: 0 }, surplus: 1 }),
	});
	const { realmCmd, restoreAll } = loadRealmCommandWithStubs(stubs);
	try {
		const { interaction, calls } = makeInteraction({ subcommand: 'mod', options: { fortunes: 2 } });
		await realmCmd.execute(interaction);
		assert.equal(stubs.calls.updateRealm.length, 1);
		assert.equal(stubs.calls.updateRealm[0].patch.stats.Fortunes, 3);
		assertEphemeralAck(calls);
	}
	finally { restoreAll(); }
});

test('realm mod: surplus never goes below 0', async () => {
	const stubs = makeStubs({
		isGuildOwner: () => true,
		getRealmForGuild: () => ({ id: 'r1', name: 'R', stats: { Fortunes: 1, Population: 0, Prosperity: 0, Defenses: 0 }, surplus: 1 }),
	});
	const { realmCmd, restoreAll } = loadRealmCommandWithStubs(stubs);
	try {
		const { interaction } = makeInteraction({ subcommand: 'mod', options: { surplus: -5 } });
		await realmCmd.execute(interaction);
		assert.equal(stubs.calls.updateRealm[0].patch.surplus, 0);
	}
	finally { restoreAll(); }
});

test('realm debility add: marks it once, dedupes', async () => {
	const stubs = makeStubs({
		isGuildOwner: () => true,
		getRealmForGuild: () => ({ id: 'r1', name: 'R', stats: {}, surplus: 1, debilities: [] }),
	});
	const { realmCmd, restoreAll } = loadRealmCommandWithStubs(stubs);
	try {
		const { interaction, calls } = makeInteraction({ subcommand: 'add', subcommandGroup: 'debility', options: { name: 'diminished' } });
		await realmCmd.execute(interaction);
		assert.deepEqual(stubs.calls.updateRealm[0].patch.debilities, ['diminished']);
		assertEphemeralAck(calls);
	}
	finally { restoreAll(); }
});

test('realm debility add: already-marked is a no-op', async () => {
	const stubs = makeStubs({
		isGuildOwner: () => true,
		getRealmForGuild: () => ({ id: 'r1', name: 'R', stats: {}, surplus: 1, debilities: ['diminished'] }),
	});
	const { realmCmd, restoreAll } = loadRealmCommandWithStubs(stubs);
	try {
		const { interaction, calls } = makeInteraction({ subcommand: 'add', subcommandGroup: 'debility', options: { name: 'diminished' } });
		await realmCmd.execute(interaction);
		assert.equal(stubs.calls.updateRealm.length, 0);
		assert.match(responseOf(calls).content, /already marked/i);
	}
	finally { restoreAll(); }
});

test('realm debility remove: clears it', async () => {
	const stubs = makeStubs({
		isGuildOwner: () => true,
		getRealmForGuild: () => ({ id: 'r1', name: 'R', stats: {}, surplus: 1, debilities: ['diminished', 'lacking'] }),
	});
	const { realmCmd, restoreAll } = loadRealmCommandWithStubs(stubs);
	try {
		const { interaction } = makeInteraction({ subcommand: 'remove', subcommandGroup: 'debility', options: { name: 'diminished' } });
		await realmCmd.execute(interaction);
		assert.deepEqual(stubs.calls.updateRealm[0].patch.debilities, ['lacking']);
	}
	finally { restoreAll(); }
});

test('realm list add: appends to a list field', async () => {
	const stubs = makeStubs({
		isGuildOwner: () => true,
		getRealmForGuild: () => ({ id: 'r1', name: 'R', stats: {}, surplus: 1, resources: ['Farming'] }),
	});
	const { realmCmd, restoreAll } = loadRealmCommandWithStubs(stubs);
	try {
		const { interaction } = makeInteraction({ subcommand: 'add', subcommandGroup: 'list', options: { field: 'resources', text: 'Stone' } });
		await realmCmd.execute(interaction);
		assert.deepEqual(stubs.calls.updateRealm[0].patch.resources, ['Farming', 'Stone']);
	}
	finally { restoreAll(); }
});

test('realm list remove: missing entry is a no-op', async () => {
	const stubs = makeStubs({
		isGuildOwner: () => true,
		getRealmForGuild: () => ({ id: 'r1', name: 'R', stats: {}, surplus: 1, resources: ['Farming'] }),
	});
	const { realmCmd, restoreAll } = loadRealmCommandWithStubs(stubs);
	try {
		const { interaction, calls } = makeInteraction({ subcommand: 'remove', subcommandGroup: 'list', options: { field: 'resources', text: 'Gold' } });
		await realmCmd.execute(interaction);
		assert.equal(stubs.calls.updateRealm.length, 0);
		assert.match(responseOf(calls).content, /no entry/i);
	}
	finally { restoreAll(); }
});
